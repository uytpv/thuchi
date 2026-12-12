-- Nhật ký thao tác nhạy cảm + giới hạn tần suất bền vững + mục đích link mời.

ALTER TABLE "InviteToken" ADD COLUMN "purpose" TEXT NOT NULL DEFAULT 'INVITE';

CREATE TABLE "FamilyAudit" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "targetType" TEXT,
    "targetId" TEXT,
    "detail" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FamilyAudit_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "FamilyAudit_familyId_createdAt_idx" ON "FamilyAudit"("familyId", "createdAt");
CREATE INDEX "FamilyAudit_actorId_createdAt_idx" ON "FamilyAudit"("actorId", "createdAt");

ALTER TABLE "FamilyAudit"
    ADD CONSTRAINT "FamilyAudit_familyId_fkey"
    FOREIGN KEY ("familyId") REFERENCES "Family"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "FamilyAudit"
    ADD CONSTRAINT "FamilyAudit_actorId_fkey"
    FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "RateLimit" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "windowStart" TIMESTAMP(3) NOT NULL,
    "blockedUntil" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateLimit_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "RateLimit_updatedAt_idx" ON "RateLimit"("updatedAt");
