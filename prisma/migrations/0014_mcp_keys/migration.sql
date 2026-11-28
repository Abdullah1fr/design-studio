-- v0.24: per-user MCP keys + shared rate counters. Additive. The app also
-- creates these tables on first use (CREATE TABLE IF NOT EXISTS), so running
-- this migration is optional.

CREATE TABLE IF NOT EXISTS "McpKey" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
    "name" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3)
);
CREATE UNIQUE INDEX IF NOT EXISTS "McpKey_hash_key" ON "McpKey"("hash");
CREATE INDEX IF NOT EXISTS "McpKey_userId_idx" ON "McpKey"("userId");

CREATE TABLE IF NOT EXISTS "McpKeyUsage" (
    "keyId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "minute" INTEGER NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY ("keyId", "kind", "minute")
);
