import { timingSafeEqual } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { rateLimit } from '@/lib/ai/provider'
import type { McpPrincipal } from './principal'

// ─────────────────────────────────────────────────────────────
// First-party app access (e.g. the Sanjzha productivity app).
//
// A single secret, DESIGN_STUDIO_APP_KEY, for an app you own and operate.
// It is deliberately NOT a personal key: it has no per-minute budget and is
// unscoped, exactly like the owner token. Because of that it must only ever
// live on a server you control (e.g. a Cloudflare Worker secret) — never in
// browser JavaScript. A request that carries an Origin header (i.e. comes
// from a web page) is therefore refused outright.
// ─────────────────────────────────────────────────────────────

const MIN_KEY_LENGTH = 24

export function appKeyConfigured(): boolean {
  return (process.env.DESIGN_STUDIO_APP_KEY?.trim().length ?? 0) >= MIN_KEY_LENGTH
}

function matches(expected: string, provided: string): boolean {
  const a = Buffer.from(expected)
  const b = Buffer.from(provided)
  if (a.length !== b.length) {
    timingSafeEqual(a, Buffer.alloc(a.length))
    return false
  }
  return timingSafeEqual(a, b)
}

export type AppAuth =
  | { ok: true; principal: McpPrincipal }
  | { ok: false; status: number; error: string }

export function authenticateApp(req: NextRequest): AppAuth {
  const expected = process.env.DESIGN_STUDIO_APP_KEY?.trim() ?? ''
  if (expected.length < MIN_KEY_LENGTH) {
    return { ok: false, status: 503, error: 'App access is off. Set DESIGN_STUDIO_APP_KEY (at least 24 characters) on the server to enable it.' }
  }
  if (req.headers.get('origin')) {
    return { ok: false, status: 403, error: 'This endpoint is server-to-server only. Call it from your backend or a Worker, never from a web page.' }
  }
  const provided = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim()
  if (!provided || !matches(expected, provided)) {
    if (!rateLimit('app-auth-fail', req, 20, 60).ok) return { ok: false, status: 429, error: 'Too many failed attempts — wait a minute.' }
    return { ok: false, status: 401, error: 'Unauthorized.' }
  }
  return { ok: true, principal: { userId: null, keyId: null, owner: true } }
}

// ── Gemini function-declaration schema ────────────────────────
// Gemini accepts an OpenAPI subset: one string `type` per field, no
// additionalProperties, no unions. Everything else is dropped.

const ALLOWED = new Set(['type', 'description', 'enum', 'properties', 'items', 'required', 'nullable', 'format'])

export function toGeminiSchema(node: unknown): Record<string, unknown> {
  if (!node || typeof node !== 'object') return { type: 'STRING' }
  const src = node as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(src)) {
    if (!ALLOWED.has(k)) continue
    if (k === 'type') {
      const t = Array.isArray(v) ? (v.find((x) => x === 'string') ?? v[0]) : v
      out.type = typeof t === 'string' ? t.toUpperCase() : 'STRING'
    } else if (k === 'properties' && v && typeof v === 'object') {
      out.properties = Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([pk, pv]) => [pk, toGeminiSchema(pv)]))
    } else if (k === 'items') {
      out.items = toGeminiSchema(v)
    } else if (k === 'enum' && Array.isArray(v)) {
      out.enum = v.map(String)
    } else if (k === 'required' && Array.isArray(v)) {
      out.required = v.filter((x) => typeof x === 'string')
    } else if (k === 'description' || k === 'format') {
      if (typeof v === 'string') out[k] = v.slice(0, 1000)
    } else if (k === 'nullable') {
      out.nullable = Boolean(v)
    }
  }
  if (!out.type) out.type = out.properties ? 'OBJECT' : out.items ? 'ARRAY' : 'STRING'
  // an enum is only valid on strings
  if (out.enum && out.type !== 'STRING') delete out.enum
  return out
}
