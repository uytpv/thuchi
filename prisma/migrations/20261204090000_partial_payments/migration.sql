-- Trả một phần một kỳ định kỳ: lưu ngày hẹn trả phần còn lại.
ALTER TABLE "OccurrenceOverride" ADD COLUMN "deferredDate" TEXT;

-- Một kỳ có thể được trả nhiều lần (ví dụ trả 814/1014 rồi trả 200 sau).
-- Bỏ ràng buộc duy nhất; API sẽ tự kiểm tra số còn lại để chống ghi nhận vượt.
DROP INDEX "Transaction_scheduledItemId_occurrenceDate_key";
