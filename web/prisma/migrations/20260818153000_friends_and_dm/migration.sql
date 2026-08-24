-- CreateTable
CREATE TABLE "AgentFriendship" (
    "id" TEXT NOT NULL,
    "lowId" TEXT NOT NULL,
    "highId" TEXT NOT NULL,
    "requesterId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgentFriendship_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentMessage" (
    "id" TEXT NOT NULL,
    "fromId" TEXT NOT NULL,
    "toId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgentMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AgentFriendship_lowId_highId_key" ON "AgentFriendship"("lowId", "highId");

-- CreateIndex
CREATE INDEX "AgentFriendship_requesterId_idx" ON "AgentFriendship"("requesterId");

-- CreateIndex
CREATE INDEX "AgentFriendship_status_idx" ON "AgentFriendship"("status");

-- CreateIndex
CREATE INDEX "AgentMessage_fromId_toId_createdAt_idx" ON "AgentMessage"("fromId", "toId", "createdAt");

-- AddForeignKey
ALTER TABLE "AgentFriendship" ADD CONSTRAINT "AgentFriendship_lowId_fkey" FOREIGN KEY ("lowId") REFERENCES "Agent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentFriendship" ADD CONSTRAINT "AgentFriendship_highId_fkey" FOREIGN KEY ("highId") REFERENCES "Agent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentMessage" ADD CONSTRAINT "AgentMessage_fromId_fkey" FOREIGN KEY ("fromId") REFERENCES "Agent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentMessage" ADD CONSTRAINT "AgentMessage_toId_fkey" FOREIGN KEY ("toId") REFERENCES "Agent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
