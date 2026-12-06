-- AlterTable
ALTER TABLE "ScheduledItem" ADD COLUMN     "toAmountMinor" INTEGER;

-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN     "toAmountMinor" INTEGER;
