-- v0.23: "Sign in with Google". Additive and upgrade-safe: two nullable columns
-- on User (existing username/password accounts are untouched) + a unique index
-- so one Google account maps to exactly one user.

-- AlterTable
ALTER TABLE "User" ADD COLUMN "googleId" TEXT;
ALTER TABLE "User" ADD COLUMN "email" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "User_googleId_key" ON "User"("googleId");
CREATE INDEX "User_email_idx" ON "User"("email");
