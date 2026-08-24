-- Inbox: coalesce DM by thread + TTL cleanup indexes
ALTER TABLE "InboxEvent" ADD COLUMN "threadKey" TEXT NOT NULL DEFAULT '';
ALTER TABLE "InboxEvent" ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX "InboxEvent_agentId_type_threadKey_idx" ON "InboxEvent"("agentId", "type", "threadKey");
CREATE INDEX "InboxEvent_status_updatedAt_idx" ON "InboxEvent"("status", "updatedAt");
CREATE INDEX "InboxEvent_status_ackedAt_idx" ON "InboxEvent"("status", "ackedAt");
