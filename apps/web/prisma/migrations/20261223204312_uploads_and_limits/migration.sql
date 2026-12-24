-- AlterTable
ALTER TABLE "Asset" ADD COLUMN     "state" TEXT NOT NULL DEFAULT 'READY';

-- AlterTable
ALTER TABLE "Workspace" ADD COLUMN     "dailyBudgetMicrosUsd" BIGINT;
