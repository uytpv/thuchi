-- Mỗi kỳ của một khoản định kỳ chỉ được ghi nhận một lần.
CREATE UNIQUE INDEX "Transaction_scheduledItemId_occurrenceDate_key"
  ON "Transaction"("scheduledItemId", "occurrenceDate");
