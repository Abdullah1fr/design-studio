import { NextRequest, NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/auth/session'
import { isSameOrigin, CSRF_REJECTED } from '@/lib/auth/csrf'
import { rateLimit } from '@/lib/ai/provider'
import { createKey, listKeys } from '@/lib/mcp/keys'

export const runtime = 'nodejs'
export const maxDuration = 30

// Personal MCP keys for the signed-in account.
//   GET  /api/mcp/keys          → { keys: [{ id, name, prefix, createdAt, lastUsedAt }] }
//   POST /api/mcp/keys {name}   → { key: "dsk_…" (shown ONCE), row }
// Only a hash of the key is stored, so a lost key can't be shown again — revoke and create a new one.

const noStore = { 'Cache-Control': 'no-store' }

export async function GET(req: NextRequest) {
  const user = await getSessionUser(req)
  if (!user) return NextResponse.json({ error: 'Sign in to manage MCP keys.' }, { status: 401, headers: noStore })
  try {
    return NextResponse.json({ keys: await listKeys(user.id) }, { headers: noStore })
  } catch {
    return NextResponse.json({ error: 'Could not load your keys. Please try again.' }, { status: 500, headers: noStore })
  }
}

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json(CSRF_REJECTED, { status: 403 })
  const user = await getSessionUser(req)
  if (!user) return NextResponse.json({ error: 'Sign in to create an MCP key.' }, { status: 401, headers: noStore })
  if (!rateLimit('mcp-key-create', req, 10, 3600).ok) {
    return NextResponse.json({ error: 'Too many keys created — try again later.' }, { status: 429, headers: noStore })
  }
  let name = ''
  try {
    const body = (await req.json()) as { name?: unknown }
    if (typeof body.name === 'string') name = body.name
  } catch { /* empty body → default name */ }
  try {
    const out = await createKey(user.id, name)
    if ('error' in out) return NextResponse.json({ error: out.error }, { status: 400, headers: noStore })
    return NextResponse.json({ key: out.key, row: out.row }, { status: 201, headers: noStore })
  } catch {
    return NextResponse.json({ error: 'Could not create the key. Please try again.' }, { status: 500, headers: noStore })
  }
}
