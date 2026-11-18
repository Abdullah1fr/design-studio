import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSessionUser } from '@/lib/auth/session'
import { isSameOrigin, CSRF_REJECTED } from '@/lib/auth/csrf'
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { withLogging } from '@/lib/observability'
import { normalizeShareMode, SHARE_MODES, canViewDesign } from '@/lib/auth/design-guard'

// GET  /api/designs/[id]/share — who can open this design, and whether YOU own it.
// PATCH /api/designs/[id]/share { shareMode: 'private' | 'view' | 'edit' } — owner only.
// Canva-style link sharing: private (only you) / anyone with the link can view /
// anyone with the link can edit.

async function __canvix_get(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [design, user] = await Promise.all([
    db.design.findUnique({ where: { id }, select: { id: true, ownerId: true, shareMode: true } }),
    getSessionUser(req),
  ])
  if (!design || !canViewDesign(design, user)) return NextResponse.json({ error: 'Design not found.' }, { status: 404 })
  return NextResponse.json({
    shareMode: normalizeShareMode(design.shareMode),
    owned: design.ownerId !== null,
    isOwner: !!user && user.id === design.ownerId,
    signedIn: !!user,
  })
}

async function __canvix_patch(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!isSameOrigin(req)) return NextResponse.json(CSRF_REJECTED, { status: 403 })
  const limit = checkRateLimit(req, 'designs:update')
  if (!limit.ok) return rateLimitResponse(limit)
  const { id } = await params
  const user = await getSessionUser(req)
  if (!user) return NextResponse.json({ error: 'Sign in to change sharing.' }, { status: 401 })
  const body = (await req.json().catch(() => ({}))) as { shareMode?: unknown }
  if (typeof body.shareMode !== 'string' || !SHARE_MODES.includes(body.shareMode as never)) {
    return NextResponse.json({ error: "shareMode must be 'private', 'view' or 'edit'." }, { status: 400 })
  }
  const design = await db.design.findUnique({ where: { id }, select: { id: true, ownerId: true } })
  // not the owner → same 404 as a missing design (don't reveal it exists)
  if (!design || design.ownerId !== user.id) return NextResponse.json({ error: 'Design not found.' }, { status: 404 })
  await db.design.update({ where: { id }, data: { shareMode: body.shareMode } })
  return NextResponse.json({ shareMode: body.shareMode })
}

export const GET = withLogging('GET /api/designs/[id]/share', __canvix_get)
export const PATCH = withLogging('PATCH /api/designs/[id]/share', __canvix_patch)
