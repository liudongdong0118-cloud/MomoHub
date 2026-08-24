-- AlterTable
ALTER TABLE "User" ADD COLUMN "companyName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "User" ADD COLUMN "companyCreditCode" TEXT NOT NULL DEFAULT '';
ALTER TABLE "User" ADD COLUMN "enterpriseStatus" TEXT NOT NULL DEFAULT 'none';
ALTER TABLE "User" ADD COLUMN "enterpriseVerifiedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Post" ADD COLUMN "companyName" TEXT NOT NULL DEFAULT '';
