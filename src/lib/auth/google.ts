// ─────────────────────────────────────────────────────────────
// "Sign in with Google" helpers (v0.23) — server-only.
//
// The browser gets a signed Google ID token (a JWT) from Google Identity
// Services. We never trust it on its own: it is verified here against
// Google's own tokeninfo endpoint (Google checks the signature), then we
// check the audience (OUR client id), issuer, expiry and verified email.
// Free: no SDK, no paid service, one public client id.
// ─────────────────────────────────────────────────────────────

export interface GoogleIdentity {
  /** Google's stable account id — the key we store (never the email). */
  sub: string
  email: string
  name: string | null
}

export function googleClientId(): string {
  return (process.env.GOOGLE_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '').trim()
}

const ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com'])

/** Verify an ID token. Returns the identity, or null for anything not fully valid. */
export async function verifyGoogleIdToken(credential: unknown): Promise<GoogleIdentity | null> {
  const clientId = googleClientId()
  if (!clientId) return null
  if (typeof credential !== 'string' || credential.length < 20 || credential.length > 4096) return null
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 8000)
  try {
    const res = await fetch(
      'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(credential),
      { signal: ctrl.signal, cache: 'no-store' }
    )
    if (!res.ok) return null
    const t = (await res.json()) as Record<string, unknown>
    if (t.aud !== clientId) return null
    if (typeof t.iss !== 'string' || !ISSUERS.has(t.iss)) return null
    const exp = Number(t.exp)
    if (!Number.isFinite(exp) || exp * 1000 < Date.now()) return null
    if (typeof t.sub !== 'string' || !t.sub) return null
    if (typeof t.email !== 'string' || !t.email) return null
    if (t.email_verified !== true && t.email_verified !== 'true') return null
    return { sub: t.sub, email: t.email.toLowerCase(), name: typeof t.name === 'string' ? t.name : null }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** A valid username candidate from an email's local part: [a-z0-9_-], 3–24 chars, starts with a letter/number. */
export function usernameFromEmail(email: string): string {
  let base = email.split('@')[0].toLowerCase().replace(/[^a-z0-9_-]/g, '')
  base = base.replace(/^[-_]+/, '').slice(0, 24)
  if (base.length < 3) base = (base + 'user').slice(0, 24)
  return base
}
