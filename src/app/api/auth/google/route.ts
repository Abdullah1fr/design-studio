import { NextRequest, NextResponse } from 'next/server'
import { randomBytes } from 'node:crypto'
import { db } from '@/lib/db'
import { hashPassword } from '@/lib/auth/passwords'
import { createSession } from '@/lib/auth/session'
import { googleClientId, usernameFromEmail, verifyGoogleIdToken } from '@/lib/auth/google'
import { rateLimit } from '@/lib/ai/provider'
import { isSameOrigin, CSRF_REJECTED } from '@/lib/auth/csrf'
import { withLogging } from '@/lib/observability'
import { claimAnonMedia } from '@/lib/auth/claim-media'
import { claimAnonFolders } from '@/lib/auth/claim-folders'
import { getSettings } from '@/lib/admin/config'

// POST /api/auth/google — exchange a Google ID token for a session cookie.
// First sign-in creates the account (unless sign-ups are closed); later ones
// find it by Google's stable id. Same-origin enforced like login/register.
async function __post(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json(CSRF_REJECTED, { status: 403 })
  if (!googleClientId()) {
    return NextResponse.json({ error: 'Google sign-in is not set up yet.', code: 'GOOGLE_NOT_CONFIGURED' }, { status: 503 })
  }
  const rl = rateLimit('auth:google', req, 20, 600)
  if (!rl.ok) {
    return NextResponse.json(
      { error: `Too many sign-in attempts — try again in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    )
  }
  try {
    const body = await req.json().catch(() => ({}))
    const id = await verifyGoogleIdToken(body?.credential)
    if (!id) return NextResponse.json({ error: 'Google sign-in could not be verified. Please try again.' }, { status: 401 })

    let user = await db.user.findUnique({ where: { googleId: id.sub }, select: { id: true, username: true, createdAt: true } })
    let created = false

    if (!user) {
      if (!(await getSettings()).signupsOpen) {
        return NextResponse.json(
          { error: 'Sign-ups are currently closed on this instance.', code: 'SIGNUPS_CLOSED' },
          { status: 503 }
        )
      }
      const passwordHash = await hashPassword(randomBytes(32).toString('hex')) // unusable: Google-only account
      const base = usernameFromEmail(id.email)
      for (let attempt = 0; attempt < 6 && !user; attempt++) {
        const username = attempt === 0 ? base : `${base.slice(0, 20)}${Math.floor(1000 + Math.random() * 9000)}`
        try {
          user = await db.user.create({
            data: { username, passwordHash, googleId: id.sub, email: id.email },
            select: { id: true, username: true, createdAt: true },
          })
          created = true
        } catch (e) {
          // unique clash (username taken, or a parallel request created this Google account) → retry / re-read
          const again = await db.user.findUnique({ where: { googleId: id.sub }, select: { id: true, username: true, createdAt: true } })
          if (again) user = again
          else if (attempt === 5) throw e
        }
      }
    }
    if (!user) return NextResponse.json({ error: 'Could not create the account. Please try again.' }, { status: 500 })

    await claimAnonMedia(req, user.id)
    await claimAnonFolders(req, user.id)
    const res = NextResponse.json({ user, created }, { status: created ? 201 : 200 })
    await createSession(user.id, res)
    return res
  } catch (error) {
    console.error('POST /api/auth/google failed', error)
    return NextResponse.json({ error: 'Google sign-in failed. Please try again.' }, { status: 500 })
  }
}

export const POST = withLogging('POST /api/auth/google', __post)
