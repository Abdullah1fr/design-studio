import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { db } from '@/lib/db'

// ─────────────────────────────────────────────────────────────
// Per-user MCP keys + shared rate counters.
//
// A key looks like `dsk_<43 chars>`. Only its sha256 is stored — a database
// leak never yields a usable key, and the full key is shown exactly once, at
// creation. Counters live in Postgres (not process memory) so limits hold
// across every serverless instance.
//
// The tables are created on first use (CREATE TABLE IF NOT EXISTS), so no
// manual migration step is needed; prisma/migrations/0014_mcp_keys holds the
// same DDL for people who prefer `prisma migrate deploy`.
// ─────────────────────────────────────────────────────────────

export const KEY_PREFIX = 'dsk_'

function envInt(name: string, def: number): number {
  const raw = process.env[name]?.trim()
  if (!raw) return def
  const n = Number(raw)
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : def
}

/** Limits are deliberately modest for a normal person and tunable by the operator (0 = unlimited). */
export function mcpLimits() {
  return {
    /** requests / minute for one key */
    perKeyPerMinute: envInt('DESIGN_STUDIO_MCP_KEY_RATE', 120),
    /** generate / export / vision calls / minute for one key */
    heavyPerMinute: envInt('DESIGN_STUDIO_MCP_HEAVY_RATE', 15),
    maxKeysPerUser: envInt('DESIGN_STUDIO_MCP_MAX_KEYS', 10),
    /** bad-credential attempts / minute / IP before 429 */
    failedAuthPerMinute: 30,
  }
}

export const HEAVY_TOOLS = new Set(['generate_design', 'generate_image', 'vision_ground', 'export_design'])

const DDL = [
  `CREATE TABLE IF NOT EXISTS "McpKey" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
    "name" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3)
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "McpKey_hash_key" ON "McpKey"("hash")`,
  `CREATE INDEX IF NOT EXISTS "McpKey_userId_idx" ON "McpKey"("userId")`,
  `CREATE TABLE IF NOT EXISTS "McpKeyUsage" (
    "keyId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "minute" INTEGER NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY ("keyId", "kind", "minute")
  )`,
]

let ensured: Promise<void> | null = null
function ensureTables(): Promise<void> {
  if (!ensured) {
    ensured = (async () => {
      for (const sql of DDL) await db.$executeRawUnsafe(sql)
    })().catch((e) => { ensured = null; throw e })
  }
  return ensured
}

function isMissingTable(e: unknown): boolean {
  const m = String((e as { message?: string })?.message ?? '') + String((e as { code?: string })?.code ?? '')
  return /42P01|does not exist|P2021/i.test(m)
}

/** Run a DB operation; if the key tables are missing, create them once and retry. */
async function withTables<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (e) {
    if (!isMissingTable(e)) throw e
    await ensureTables()
    return await fn()
  }
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex')

export interface KeyRow { id: string; name: string; prefix: string; createdAt: string; lastUsedAt: string | null }

export async function listKeys(userId: string): Promise<KeyRow[]> {
  const rows = await withTables(() => db.$queryRaw<{ id: string; name: string; prefix: string; createdAt: Date; lastUsedAt: Date | null }[]>`
    SELECT "id", "name", "prefix", "createdAt", "lastUsedAt" FROM "McpKey"
    WHERE "userId" = ${userId} AND "revokedAt" IS NULL ORDER BY "createdAt" DESC`)
  return rows.map((r) => ({ id: r.id, name: r.name, prefix: r.prefix, createdAt: r.createdAt.toISOString(), lastUsedAt: r.lastUsedAt ? r.lastUsedAt.toISOString() : null }))
}

export async function createKey(userId: string, name: string): Promise<{ key: string; row: KeyRow } | { error: string }> {
  const max = mcpLimits().maxKeysPerUser
  const existing = await listKeys(userId)
  if (max > 0 && existing.length >= max) return { error: `You can have up to ${max} active keys. Revoke one first.` }
  const key = KEY_PREFIX + randomBytes(32).toString('base64url')
  const id = randomUUID()
  const clean = name.trim().slice(0, 60) || 'My AI app'
  const prefix = key.slice(0, 10)
  await withTables(() => db.$executeRaw`
    INSERT INTO "McpKey" ("id", "userId", "name", "prefix", "hash")
    VALUES (${id}, ${userId}, ${clean}, ${prefix}, ${sha(key)})`)
  return { key, row: { id, name: clean, prefix, createdAt: new Date().toISOString(), lastUsedAt: null } }
}

export async function revokeKey(userId: string, id: string): Promise<boolean> {
  const n = await withTables(() => db.$executeRaw`
    UPDATE "McpKey" SET "revokedAt" = CURRENT_TIMESTAMP
    WHERE "id" = ${id} AND "userId" = ${userId} AND "revokedAt" IS NULL`)
  verified.clear() // a revoked key must stop working right away on this instance
  return Number(n) > 0
}

// short in-memory cache so a burst of agent calls costs one lookup, not one per call
const verified = new Map<string, { keyId: string; userId: string; exp: number }>()
const lastTouch = new Map<string, number>()

export async function verifyKey(raw: string): Promise<{ keyId: string; userId: string } | null> {
  if (!raw.startsWith(KEY_PREFIX) || raw.length < 20 || raw.length > 100) return null
  const hash = sha(raw)
  const now = Date.now()
  const hit = verified.get(hash)
  if (hit && hit.exp > now) return { keyId: hit.keyId, userId: hit.userId }
  const rows = await withTables(() => db.$queryRaw<{ id: string; userId: string }[]>`
    SELECT "id", "userId" FROM "McpKey" WHERE "hash" = ${hash} AND "revokedAt" IS NULL LIMIT 1`)
  const row = rows[0]
  if (!row) { verified.delete(hash); return null }
  verified.set(hash, { keyId: row.id, userId: row.userId, exp: now + 15_000 })
  if (verified.size > 2000) verified.clear()
  if (now - (lastTouch.get(row.id) ?? 0) > 60_000) {
    lastTouch.set(row.id, now)
    void db.$executeRaw`UPDATE "McpKey" SET "lastUsedAt" = CURRENT_TIMESTAMP WHERE "id" = ${row.id}`.catch(() => undefined)
  }
  return { keyId: row.id, userId: row.userId }
}

/**
 * Count one request against a key's per-minute budget (atomic upsert in
 * Postgres, shared by all instances). Returns false when over the limit.
 * Fails OPEN if the database hiccups — a counter outage must not take the
 * product down. limit 0 = unlimited.
 */
export async function hitKey(keyId: string, kind: 'req' | 'heavy', limit: number): Promise<boolean> {
  if (limit === 0) return true
  const minute = Math.floor(Date.now() / 60_000)
  try {
    const rows = await withTables(() => db.$queryRaw<{ count: number }[]>`
      INSERT INTO "McpKeyUsage" ("keyId", "kind", "minute", "count") VALUES (${keyId}, ${kind}, ${minute}, 1)
      ON CONFLICT ("keyId", "kind", "minute") DO UPDATE SET "count" = "McpKeyUsage"."count" + 1
      RETURNING "count"`)
    if (Math.random() < 0.01) {
      void db.$executeRaw`DELETE FROM "McpKeyUsage" WHERE "minute" < ${minute - 10}`.catch(() => undefined)
    }
    return Number(rows[0]?.count ?? 1) <= limit
  } catch {
    return true
  }
}
