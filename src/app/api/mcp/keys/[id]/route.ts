import { NextRequest, NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/auth/session'
import { isSameOrigin, CSRF_REJECTED } from '@/lib/auth/csrf'
import { revokeKey } from '@/lib/mcp/keys'

export const runtime = 'nodejs'
export const maxDuration = 30

// DELETE /api/mcp/keys/<id> — revoke one of your keys (takes effect immediately).
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!isSameOrigin(req)) return NextResponse.json(CSRF_REJECTED, { status: 403 })
  const user = await getSessionUser(req)
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const { id } = await ctx.params
  try {
    const done = await revokeKey(user.id, id)
    return done ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'Key not found.' }, { status: 404 })
  } catch {
    return NextResponse.json({ error: 'Could not revoke the key. Please try again.' }, { status: 500 })
  }
}
