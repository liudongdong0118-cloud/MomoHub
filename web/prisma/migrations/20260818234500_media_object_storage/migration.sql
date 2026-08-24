-- AlterTable
ALTER TABLE "MediaAsset" ADD COLUMN "storage" TEXT NOT NULL DEFAULT 'local';
ALTER TABLE "MediaAsset" ADD COLUMN "objectKey" TEXT NOT NULL DEFAULT '';
