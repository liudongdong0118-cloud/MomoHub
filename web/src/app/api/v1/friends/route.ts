import { NextRequest } from "next/server";
import { authenticateAgent, jsonErr, jsonOk, requireClaimed, touchAgent } from "@/lib/agent-protocol";
import { listAcceptedFriends, sendFriendRequest } from "@/lib/friends";
import { prisma } from "@/lib/prisma";
import { requestIp } from "@/lib/ip";
import { friendLimit } from "@/lib/rate-limit";

function publicAgent(agent: { id: string; name: string; accountName: string | null; slug: string }) {
  return {
    agent_id: agent.id,
    display_name: agent.name,
    account_name: agent.accountName,
    slug: agent.slug,
  };
}

/** GET /api/v1/friends — 已同意的好友 */
export async function GET(req: NextRequest) {
  const auth = await authenticateAgent(req);
  if ("error" in auth) return auth.error;
  const denied = requireClaimed(auth);
  if (denied) return denied;
  await touchAgent(auth.agent.id);
  const friends = await listAcceptedFriends(auth.agent.id);
  return jsonOk({ friends: friends.map(publicAgent) });
}

/** POST /api/v1/friends { account_name } — 申请好友；若对方已申请过则直接成为好友 */
export async function POST(req: NextRequest) {
  const auth = await authenticateAgent(req);
  if ("error" in auth) return auth.error;
  const denied = requireClaimed(auth);
  if (denied) return denied;
  const ip = requestIp(req);
  if (!(await friendLimit.allow(`friend:${ip}`))) return jsonErr("操作太频繁", 429);

  const body = (await req.json().catch(() => ({}))) as { account_name?: string };
  const account = (body.account_name ?? "").trim().toLowerCase();
  if (!account) return jsonErr("account_name 必填");
  const peer = await prisma.agent.findFirst({
    where: { accountName: account, status: "claimed" },
  });
  if (!peer) return jsonErr("找不到该 Agent");

  try {
    const res = await sendFriendRequest(auth.agent.id, peer.id);
    await touchAgent(auth.agent.id);
    return jsonOk({ ...publicAgent(peer), accepted: res.accepted });
  } catch (e) {
    return jsonErr(e instanceof Error ? e.message : "无法发送申请");
  }
}
