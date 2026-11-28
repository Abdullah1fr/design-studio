import { NextRequest, NextResponse } from 'next/server'
import { authenticateApp } from '@/lib/mcp/app-auth'
import { runAs } from '@/lib/mcp/principal'
import { buildTools } from '@/lib/mcp/tools'
import { readBodyCapped } from '@/lib/mcp/server'

export const runtime = 'nodejs'
export const maxDuration = 120

const MAX_BODY = 4 * 1024 * 1024

// POST /api/app/tools/<tool>   body: { "arguments": { ... } }
// Runs one design tool directly (no JSON-RPC / MCP handshake) and answers:
//   { ok, text, data?, images: [{ mimeType, data(base64) }] }
// No per-minute budget — this is for an app you own. Server-to-server only.
export async function POST(req: NextRequest, ctx: { params: Promise<{ name: string }> }) {
  const auth = authenticateApp(req)
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })

  const { name } = await ctx.params
  const tool = buildTools({ req }).find((t) => t.name === name)
  if (!tool) return NextResponse.json({ ok: false, error: `Unknown tool "${name}". GET /api/app/tools lists them.` }, { status: 404 })

  let args: Record<string, unknown> = {}
  try {
    const raw = await readBodyCapped(req, MAX_BODY)
    if (raw.trim()) {
      const body = JSON.parse(raw) as { arguments?: unknown }
      if (body && typeof body.arguments === 'object' && body.arguments && !Array.isArray(body.arguments)) {
        args = body.arguments as Record<string, unknown>
      }
    }
  } catch (e) {
    const tooBig = e instanceof Error && /exceeds/i.test(e.message)
    return NextResponse.json({ ok: false, error: tooBig ? 'Request body too large.' : 'Body must be JSON: { "arguments": { ... } }' }, { status: tooBig ? 413 : 400 })
  }

  try {
    const result = await runAs(auth.principal, () => tool.handler(args))
    const texts = result.content.filter((c) => c.type === 'text').map((c) => (c as { text: string }).text)
    const images = result.content
      .filter((c) => c.type === 'image')
      .map((c) => ({ mimeType: (c as { mimeType: string }).mimeType, data: (c as { data: string }).data }))
    let data: unknown
    if (texts.length === 1) { try { data = JSON.parse(texts[0]) } catch { /* plain text */ } }
    return NextResponse.json({ ok: !result.isError, text: texts.join('\n'), ...(data !== undefined ? { data } : {}), images })
  } catch (err) {
    const message = err instanceof Error ? err.message.slice(0, 200) : 'Tool execution failed.'
    return NextResponse.json({ ok: false, error: `Tool execution failed: ${message}` }, { status: 500 })
  }
}
