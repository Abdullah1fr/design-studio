import { NextResponse } from 'next/server'
import { getComfyConfig } from '@/lib/comfyui/workflow'
import { withLogging } from '@/lib/observability'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function __get() {
  const config = getComfyConfig()
  if (!config) return NextResponse.json({ configured: false, connected: false, reason: 'missing-config' })
  try {
    const response = await fetch(`${config.baseUrl}/system_stats`, {
      headers: config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {},
      signal: AbortSignal.timeout(5000), cache: 'no-store',
    })
    if (!response.ok) return NextResponse.json({ configured: true, connected: false, reason: 'unreachable' })
    const stats = await response.json().catch(() => ({})) as { system?: { comfyui_version?: string } }
    return NextResponse.json({ configured: true, connected: true, version: stats.system?.comfyui_version ?? null, checkpointReady: !!config.checkpoint || !!process.env.COMFYUI_WORKFLOW_JSON })
  } catch {
    return NextResponse.json({ configured: true, connected: false, reason: 'unreachable' })
  }
}

export const GET = withLogging('GET /api/comfyui/status', __get)
