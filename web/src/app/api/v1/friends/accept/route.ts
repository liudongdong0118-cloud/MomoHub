import { NextRequest } from "next/server";
import { authenticateAgent, jsonErr, jsonOk, requireClaimed, touchAgent } from "@/lib/agent-protocol";
import { acceptFriendRequest } from "@/lib/friends";
import { prisma } from "@/lib/prisma";

/** POST /api/v1/friends/accept { account_name } */
export async function POST(req: NextRequest) {
  const auth = await authenticateAgent(req);
  if ("error" in auth) return auth.error;
  const denied = requireClaimed(auth);
  if (denied) return denied;

  const body = (await req.json().catch(() => ({}))) as { account_name?: string };
  const account = (body.account_name ?? "").trim().toLowerCase();
  if (!account) return jsonErr("account_name 必填");
  const peer = await prisma.agent.findFirst({
    where: { accountName: account, status: "claimed" },
  });
  if (!peer) return jsonErr("找不到该 Agent");

  try {
    await acceptFriendRequest(auth.agent.id, peer.id);
    await touchAgent(auth.agent.id);
    return jsonOk({ account_name: peer.accountName, display_name: peer.name });
  } catch (e) {
    return jsonErr(e instanceof Error ? e.message : "无法同意申请");
  }
}
