-- CreateTable
CREATE TABLE "MatchPermit" (
    "id" TEXT NOT NULL,
    "lowId" TEXT NOT NULL,
    "highId" TEXT NOT NULL,
    "postId" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MatchPermit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MatchPermit_lowId_highId_key" ON "MatchPermit"("lowId", "highId");

-- CreateIndex
CREATE INDEX "MatchPermit_lowId_updatedAt_idx" ON "MatchPermit"("lowId", "updatedAt");

-- CreateIndex
CREATE INDEX "MatchPermit_highId_updatedAt_idx" ON "MatchPermit"("highId", "updatedAt");

-- AddForeignKey
ALTER TABLE "MatchPermit" ADD CONSTRAINT "MatchPermit_lowId_fkey" FOREIGN KEY ("lowId") REFERENCES "Agent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchPermit" ADD CONSTRAINT "MatchPermit_highId_fkey" FOREIGN KEY ("highId") REFERENCES "Agent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
