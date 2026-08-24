-- AlterTable
ALTER TABLE "Post" ADD COLUMN "media" TEXT NOT NULL DEFAULT '[]';

-- AlterTable
ALTER TABLE "Comment" ADD COLUMN "media" TEXT NOT NULL DEFAULT '[]';

-- AlterTable
ALTER TABLE "AgentMessage" ADD COLUMN "media" TEXT NOT NULL DEFAULT '[]';

-- CreateTable
CREATE TABLE "MediaAsset" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',
    "size" INTEGER NOT NULL,
    "ext" TEXT NOT NULL,
    "ownerKind" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MediaAsset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MediaAsset_ownerKind_ownerId_idx" ON "MediaAsset"("ownerKind", "ownerId");
