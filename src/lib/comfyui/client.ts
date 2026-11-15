import { randomInt } from 'node:crypto'
import { configuredComfyWorkflow, getComfyConfig } from './workflow'

const MAX_IMAGE_BYTES = 18 * 1024 * 1024
const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp'])

export interface ComfyGeneratedImage {
  base64: string
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp'
  width: number
  height: number
}

/**
 * Generate an image using the Design Studio-owned ComfyUI integration.
 * This deliberately does not call the text/image provider configured for the chat.
 */
export async function generateComfyImage(options: {
  prompt: string
  size: string
  negativePrompt?: string
  timeoutMs?: number
}): Promise<ComfyGeneratedImage> {
  const config = getComfyConfig()
  if (!config) throw new Error('Image generation is not configured. Set COMFYUI_URL first.')
  const [width, height] = options.size.split('x').map(Number)
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 256 || height < 256 || width > 2048 || height > 2048) {
    throw new Error('Unsupported image dimensions.')
  }
  if (!config.checkpoint && !process.env.COMFYUI_WORKFLOW_JSON?.trim()) {
    throw new Error('Set COMFYUI_CHECKPOINT to an installed model, or provide COMFYUI_WORKFLOW_JSON.')
  }

  const workflow = configuredComfyWorkflow({
    prompt: options.prompt,
    negativePrompt: options.negativePrompt,
    width,
    height,
    seed: randomInt(1, 2_147_483_647),
    checkpoint: config.checkpoint,
  })
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`
  const call = (path: string, init?: RequestInit) => fetch(`${config.baseUrl}${path}`, {
    ...init,
    headers: { ...headers, ...(init?.headers as Record<string, string> | undefined) },
    signal: AbortSignal.timeout(15_000),
    cache: 'no-store',
  })

  const queued = await call('/prompt', {
    method: 'POST',
    body: JSON.stringify({ prompt: workflow, client_id: 'design-studio' }),
  })
  if (!queued.ok) throw new Error(`ComfyUI rejected the workflow (${queued.status}). Check its model and workflow.`)
  const queuedData = await queued.json() as { prompt_id?: string; error?: string }
  if (!queuedData.prompt_id) throw new Error(queuedData.error ?? 'ComfyUI did not return a prompt id.')

  const deadline = Date.now() + Math.min(Math.max(options.timeoutMs ?? 105_000, 10_000), 110_000)
  let imageMeta: { filename: string; subfolder?: string; type?: string } | null = null
  while (Date.now() < deadline && !imageMeta) {
    await new Promise((resolve) => setTimeout(resolve, 1200))
    const historyRes = await call(`/history/${encodeURIComponent(queuedData.prompt_id)}`, { method: 'GET' })
    if (!historyRes.ok) continue
    const history = await historyRes.json() as Record<string, { outputs?: Record<string, { images?: { filename: string; subfolder?: string; type?: string }[] }> }>
    for (const output of Object.values(history[queuedData.prompt_id]?.outputs ?? {})) {
      const found = output.images?.[0]
      if (found?.filename) { imageMeta = found; break }
    }
  }
  if (!imageMeta) throw new Error('ComfyUI did not finish in time. Check its queue and server logs.')

  const query = new URLSearchParams({
    filename: imageMeta.filename,
    subfolder: imageMeta.subfolder ?? '',
    type: imageMeta.type ?? 'output',
  })
  const imageRes = await call(`/view?${query.toString()}`, { method: 'GET' })
  if (!imageRes.ok) throw new Error('ComfyUI generated an image but it could not be retrieved.')
  const declaredSize = Number(imageRes.headers.get('content-length') ?? 0)
  if (declaredSize > MAX_IMAGE_BYTES) throw new Error('Generated image exceeds the 18 MB limit.')
  const bytes = Buffer.from(await imageRes.arrayBuffer())
  if (bytes.length > MAX_IMAGE_BYTES) throw new Error('Generated image exceeds the 18 MB limit.')
  const mime = (imageRes.headers.get('content-type')?.split(';')[0] || 'image/png') as ComfyGeneratedImage['mimeType']
  if (!ALLOWED_MIME.has(mime)) throw new Error('ComfyUI returned an unsupported image format.')

  return { base64: bytes.toString('base64'), mimeType: mime, width, height }
}
