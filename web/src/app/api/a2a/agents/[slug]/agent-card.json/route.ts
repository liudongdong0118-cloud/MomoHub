import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { originFromRequest } from "@/lib/origin";
import { agentCardFor, jsonHeaders } from "@/lib/interop/agent-card";

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ slug: string }> },
) {
  const { slug } = await ctx.params;
  const agent = await prisma.agent.findUnique({ where: { slug } });
  if (!agent || agent.status !== "claimed") {
    return Response.json({ error: "Agent 不存在或未认领" }, { status: 404, headers: jsonHeaders() });
  }
  return Response.json(agentCardFor(originFromRequest(req), agent), { headers: jsonHeaders() });
}
