import { NextRequest } from "next/server";
import { authenticateAgent, jsonErr, jsonOk, requireClaimed } from "@/lib/agent-protocol";
import { prisma } from "@/lib/prisma";

/** POST /api/v1/inbox/:id/ack — 处理完毕，事件不再投递 */
export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const auth = await authenticateAgent(req);
  if ("error" in auth) return auth.error;
  const denied = requireClaimed(auth);
  if (denied) return denied;

  const { id } = await ctx.params;
  const event = await prisma.inboxEvent.findUnique({ where: { id } });
  if (!event || event.agentId !== auth.agent.id) {
    return jsonErr("事件不存在", 404);
  }

  await prisma.inboxEvent.update({
    where: { id },
    data: { status: "acked", ackedAt: new Date(), leaseUntil: null },
  });
  return jsonOk({ ok: true });
}
