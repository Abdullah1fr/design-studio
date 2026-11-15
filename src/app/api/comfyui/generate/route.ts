import { NextRequest, NextResponse } from 'next/server'
import { generateComfyImage } from '@/lib/comfyui/client'
import { withLogging } from '@/lib/observability'
import { isSameOrigin, CSRF_REJECTED } from '@/lib/auth/csrf'
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const maxDuration = 120

const ALLOWED_SIZES = new Set(['1024x1024', '1344x768', '768x1344', '1152x864', '864x1152', '1440x720', '720x1440'])

async function __post(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json(CSRF_REJECTED, { status: 403 })
  const limit = checkRateLimit(req, 'comfyui:generate')
  if (!limit.ok) return rateLimitResponse(limit)

  const body = await req.json().catch(() => ({})) as { prompt?: unknown; size?: unknown; negativePrompt?: unknown }
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 1200) : ''
  if (!prompt) return NextResponse.json({ error: 'A prompt is required.' }, { status: 400 })
  const size = typeof body.size === 'string' && ALLOWED_SIZES.has(body.size) ? body.size : '1024x1024'

  try {
    const generated = await generateComfyImage({
      prompt,
      size,
      negativePrompt: typeof body.negativePrompt === 'string' ? body.negativePrompt.slice(0, 500) : undefined,
    })
    return NextResponse.json({
      dataUrl: `data:${generated.mimeType};base64,${generated.base64}`,
      width: generated.width,
      height: generated.height,
      prompt,
      provider: 'ComfyUI',
    })
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 300) : 'Could not generate the image.'
    const status = /not configured|Set COMFYUI/i.test(message) ? 503 : 502
    return NextResponse.json({ error: message }, { status })
  }
}

export const POST = withLogging('POST /api/comfyui/generate', __post)
