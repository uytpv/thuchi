-- Nhật ký kiểm toán giao dịch: lưu ai sửa, khi nào, trước/sau.
CREATE TABLE "TransactionAudit" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actorId" TEXT,
    "before" JSONB,
    "after" JSONB,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TransactionAudit_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TransactionAudit_familyId_createdAt_idx" ON "TransactionAudit"("familyId", "createdAt");
CREATE INDEX "TransactionAudit_transactionId_createdAt_idx" ON "TransactionAudit"("transactionId", "createdAt");

ALTER TABLE "TransactionAudit"
    ADD CONSTRAINT "TransactionAudit_familyId_fkey"
    FOREIGN KEY ("familyId") REFERENCES "Family"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TransactionAudit"
    ADD CONSTRAINT "TransactionAudit_transactionId_fkey"
    FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TransactionAudit"
    ADD CONSTRAINT "TransactionAudit_actorId_fkey"
    FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
