import type { NextRequest } from 'next/server'
import { rateLimit } from '@/lib/ai/provider'
import { checkAuth, mcpRateLimit, mcpRateLimitPerMinute, type JsonRpcResponse } from './server'
import { KEY_PREFIX, hitKey, mcpLimits, verifyKey } from './keys'
import type { McpPrincipal } from './principal'

// ─────────────────────────────────────────────────────────────
// MCP authentication. Two kinds of credential, both sent as
// `Authorization: Bearer <secret>` or as the last URL segment
// (`/api/mcp/<secret>`, for connectors that only accept a URL):
//
//   dsk_…   personal key → tools see only that account's designs;
//           limited PER KEY (shared across serverless instances)
//   other   the owner token (DESIGN_STUDIO_MCP_TOKEN) → the server
//           operator, unscoped; limited per IP
//
// Bad credentials are throttled per IP so keys can't be guessed.
// ─────────────────────────────────────────────────────────────

export type AuthResult =
  | { ok: true; principal: McpPrincipal }
  | { ok: false; status: number; body: JsonRpcResponse }

function fail(status: number, code: number, message: string): AuthResult {
  return { ok: false, status, body: { jsonrpc: '2.0', id: null, error: { code, message } } }
}

function allowedOrigins(): string[] {
  return (process.env.DESIGN_STUDIO_ALLOWED_ORIGINS || '').split(',').map((o) => o.trim().replace(/\/+$/, '')).filter(Boolean)
}

/** DNS-rebinding guard: a browser Origin must be this site or an explicitly allowed app. */
function originAllowed(req: NextRequest): boolean {
  const origin = req.headers.get('origin')
  if (!origin) return true
  try {
    const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? ''
    return new URL(origin).host === host || allowedOrigins().includes(origin.replace(/\/+$/, ''))
  } catch {
    return false
  }
}

function badCredential(req: NextRequest): AuthResult {
  const { failedAuthPerMinute } = mcpLimits()
  if (!rateLimit('mcp-auth-fail', req, failedAuthPerMinute, 60).ok) {
    return fail(429, -32000, 'Too many failed attempts — wait a minute.')
  }
  return fail(401, -32001, 'Unauthorized — send "Authorization: Bearer <your key>" (create a key in Settings → AI agents).')
}

export async function authenticateMcp(req: NextRequest, pathToken?: string): Promise<AuthResult> {
  const header = req.headers.get('authorization') ?? ''
  const raw = (pathToken !== undefined ? pathToken : header.replace(/^Bearer\s+/i, '')).trim()

  if (raw.startsWith(KEY_PREFIX)) {
    let verified: { keyId: string; userId: string } | null
    try {
      verified = await verifyKey(raw)
    } catch {
      return fail(503, -32000, 'The key service is temporarily unavailable. Try again shortly.')
    }
    if (!verified) return badCredential(req)
    if (!originAllowed(req)) return fail(403, -32600, 'Cross-origin requests are not accepted by the MCP endpoint.')
    const limits = mcpLimits()
    if (!(await hitKey(verified.keyId, 'req', limits.perKeyPerMinute))) {
      return fail(429, -32000, `Rate limit reached — max ${limits.perKeyPerMinute} requests per minute per key. Wait a moment and retry.`)
    }
    return { ok: true, principal: { userId: verified.userId, keyId: verified.keyId, owner: false } }
  }

  // owner token (unchanged behaviour)
  const err = checkAuth(req, pathToken)
  if (err) {
    const code = err.error?.code
    if (code === -32001) return badCredential(req)
    return { ok: false, status: code === -32600 ? 403 : 503, body: err }
  }
  if (!mcpRateLimit(req)) return fail(429, -32000, `Rate limit reached — max ${mcpRateLimitPerMinute()} requests/minute.`)
  return { ok: true, principal: { userId: null, keyId: null, owner: true } }
}
