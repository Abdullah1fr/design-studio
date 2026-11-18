// ─────────────────────────────────────────────────────────────
// Design access rules (v0.22, Canva-style) — one place.
//
//   owner (signed in)            → view + edit
//   ownerless ("unclaimed")      → view by link; edit only while the admin
//                                  switch "anonymous editing" is ON. Sign in
//                                  and use "Save to my account" to claim it.
//   someone else's design        → decided by its shareMode:
//        private → no access (404, so the design's existence isn't leaked)
//        view    → anyone with the link, read-only
//        edit    → anyone with the link can edit (signed-in only unless
//                  anonymous editing is ON)
//
// Every route that takes a design id goes through here — document, versions,
// comments, collab events / presence / stream — so a link's reach can never
// differ from one route to the next.
// SERVER-ONLY helper shared by the design routes.
// ─────────────────────────────────────────────────────────────

import { NextResponse, type NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { getSessionUser, type SessionUser } from '@/lib/auth/session'
import { getSettings } from '@/lib/admin/config'

export type ShareMode = 'private' | 'view' | 'edit'
export const SHARE_MODES: readonly ShareMode[] = ['private', 'view', 'edit']

export function normalizeShareMode(v: unknown): ShareMode {
  return v === 'view' || v === 'edit' ? v : 'private'
}

type GuardDesign = { ownerId: string | null; shareMode?: string | null }

/** Pure: can this caller open the design at all? */
export function canViewDesign(design: GuardDesign, user: { id: string } | null): boolean {
  if (design.ownerId === null) return true // unclaimed: link-viewable (legacy)
  if (user && design.ownerId === user.id) return true
  return normalizeShareMode(design.shareMode) !== 'private'
}

/**
 * Pure: can this caller change the design? `anonymousEditing` is the admin
 * console switch (default OFF). Extracted so the document rail and the collab
 * rail can never drift.
 */
export function canEditDesign(
  design: GuardDesign,
  user: { id: string } | null,
  anonymousEditing: boolean
): boolean {
  if (user && design.ownerId === user.id) return true
  if (design.ownerId === null) return anonymousEditing
  if (normalizeShareMode(design.shareMode) === 'edit') return user !== null || anonymousEditing
  return false
}

export interface DesignAccess {
  design: { id: string; ownerId: string | null; shareMode: string } & Record<string, unknown>
  user: SessionUser | null
  canView: boolean
  canEdit: boolean
}

/**
 * Load a design (full row) + resolve the caller's access. Returns null when
 * the design does not exist OR the caller may not even view it (the same 404,
 * so private designs are indistinguishable from missing ones).
 */
export async function resolveDesignAccess(
  req: NextRequest,
  id: string
): Promise<DesignAccess | null> {
  const [design, user, settings] = await Promise.all([
    db.design.findUnique({ where: { id } }),
    getSessionUser(req),
    getSettings(),
  ])
  if (!design) return null
  const canView = canViewDesign(design, user)
  if (!canView) return null
  return {
    design: design as DesignAccess['design'],
    user,
    canView,
    canEdit: canEditDesign(design, user, settings.anonymousEditing),
  }
}

/**
 * Lean variant for hot / read routes (collab stream, presence, events,
 * versions, comments): selects only the columns the rules need.
 */
export async function guardDesign(
  req: NextRequest,
  id: string
): Promise<
  | { ok: true; design: { id: string; ownerId: string | null; shareMode: string; deletedAt: Date | null }; user: SessionUser | null; canEdit: boolean }
  | { ok: false; response: NextResponse }
> {
  const [design, user, settings] = await Promise.all([
    db.design.findUnique({ where: { id }, select: { id: true, ownerId: true, shareMode: true, deletedAt: true } }),
    getSessionUser(req),
    getSettings(),
  ])
  if (!design || design.deletedAt || !canViewDesign(design, user)) {
    return { ok: false, response: NextResponse.json({ error: 'Design not found.' }, { status: 404 }) }
  }
  return { ok: true, design, user, canEdit: canEditDesign(design, user, settings.anonymousEditing) }
}

/** Standard 403 body for mutating routes. */
export const NOT_YOUR_DESIGN = {
  error: 'You have view-only access to this design. Ask the owner for an edit link, or sign in.',
  code: 'READ_ONLY_DESIGN',
} as const
