/** ComfyUI workflow helpers. Server-only callers supply a server-configured URL. */
export interface ComfyWorkflowOptions {
  prompt: string
  negativePrompt?: string
  width: number
  height: number
  seed: number
  checkpoint: string
}

export function defaultComfyWorkflow(o: ComfyWorkflowOptions): Record<string, { class_type: string; inputs: Record<string, unknown> }> {
  return {
    '1': { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: o.checkpoint } },
    '2': { class_type: 'CLIPTextEncode', inputs: { text: o.prompt, clip: ['1', 1] } },
    '3': { class_type: 'CLIPTextEncode', inputs: { text: o.negativePrompt ?? 'low quality, blurry, distorted, watermark, text artifacts', clip: ['1', 1] } },
    '4': { class_type: 'EmptyLatentImage', inputs: { width: o.width, height: o.height, batch_size: 1 } },
    '5': { class_type: 'KSampler', inputs: { seed: o.seed, steps: 24, cfg: 7, sampler_name: 'euler', scheduler: 'normal', denoise: 1, model: ['1', 0], positive: ['2', 0], negative: ['3', 0], latent_image: ['4', 0] } },
    '6': { class_type: 'VAEDecode', inputs: { samples: ['5', 0], vae: ['1', 2] } },
    '7': { class_type: 'SaveImage', inputs: { filename_prefix: 'design-studio', images: ['6', 0] } },
  }
}

function replaceTokens(value: unknown, values: Record<string, string | number>): unknown {
  if (typeof value === 'string') {
    const exact = value.match(/^\{\{(width|height|seed)\}\}$/)
    if (exact) return values[exact[1]]
    return value.replace(/\{\{(prompt|negative_prompt|width|height|seed|checkpoint)\}\}/g, (_m, key: string) => String(values[key] ?? ''))
  }
  if (Array.isArray(value)) return value.map((v) => replaceTokens(v, values))
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, replaceTokens(v, values)]))
  return value
}

export function configuredComfyWorkflow(options: ComfyWorkflowOptions): Record<string, unknown> {
  const raw = process.env.COMFYUI_WORKFLOW_JSON?.trim()
  if (!raw) return defaultComfyWorkflow(options)
  const parsed = JSON.parse(raw) as Record<string, unknown>
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || Object.keys(parsed).length > 200) {
    throw new Error('COMFYUI_WORKFLOW_JSON must be a ComfyUI API-format workflow object (max 200 nodes).')
  }
  return replaceTokens(parsed, {
    prompt: options.prompt,
    negative_prompt: options.negativePrompt ?? '',
    width: options.width,
    height: options.height,
    seed: options.seed,
    checkpoint: options.checkpoint,
  }) as Record<string, unknown>
}

export function getComfyConfig() {
  const raw = process.env.COMFYUI_URL?.trim()
  if (!raw) return null
  let url: URL
  try { url = new URL(raw) } catch { return null }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null
  return { baseUrl: url.toString().replace(/\/$/, ''), apiKey: process.env.COMFYUI_API_KEY?.trim() ?? '', checkpoint: process.env.COMFYUI_CHECKPOINT?.trim() ?? '' }
}
