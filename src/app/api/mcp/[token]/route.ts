import { NextRequest, NextResponse } from 'next/server'
import { handleMcpRequest } from '@/lib/mcp/server'
import { authenticateMcp } from '@/lib/mcp/auth'
import { runAs } from '@/lib/mcp/principal'

export const runtime = 'nodejs'
export const maxDuration = 120

// ─────────────────────────────────────────────────────────────
// POST /api/mcp/<secret> — same MCP server as /api/mcp, but the secret is
// part of the URL so it can be added to apps that only accept a URL
// (claude.ai custom connector: name + URL, no header field).
// <secret> is a personal key (dsk_…) or the owner token. Treat the whole
// URL like a password.
// ─────────────────────────────────────────────────────────────

type Ctx = { params: Promise<{ token: string }> }

// not wrapped in withLogging on purpose: it can log the URL path, which holds the secret
export async function POST(req: NextRequest, ctx: Ctx) {
  const { token } = await ctx.params
  let secret = token
  try { secret = decodeURIComponent(token) } catch { /* keep raw */ }
  const auth = await authenticateMcp(req, secret)
  if (!auth.ok) return NextResponse.json(auth.body, { status: auth.status })
  const outcome = await runAs(auth.principal, () => handleMcpRequest(req))
  if (outcome.status === 202) return new NextResponse(null, { status: 202 })
  return NextResponse.json(outcome.body, { status: outcome.status })
}

async function notAllowed() {
  return NextResponse.json(
    { jsonrpc: '2.0', id: null, error: { code: -32000, message: 'This MCP server is stateless — use POST.' } },
    { status: 405, headers: { Allow: 'POST' } }
  )
}

export const GET = notAllowed
export const DELETE = notAllowed
export const PUT = notAllowed
