-- v0.22: Canva-style link sharing for designs.
-- Additive and upgrade-safe: one new column with a default. Designs that were
-- already owned by an account were openable read-only by anyone with the link
-- (the old behaviour), so they keep that ("view") instead of silently becoming
-- private; every design created from now on starts "private".

-- AlterTable
ALTER TABLE "Design" ADD COLUMN "shareMode" TEXT NOT NULL DEFAULT 'private';

UPDATE "Design" SET "shareMode" = 'view' WHERE "ownerId" IS NOT NULL;
