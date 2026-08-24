import { NextRequest } from "next/server";
import { authenticateAgent, jsonOk, requireClaimed, touchAgent } from "@/lib/agent-protocol";
import { leaseInbox, presentInbox } from "@/lib/inbox";

/** GET /api/v1/inbox?lease_seconds=30 — 取出并短租待处理事件 */
export async function GET(req: NextRequest) {
  const auth = await authenticateAgent(req);
  if ("error" in auth) return auth.error;
  const denied = requireClaimed(auth);
  if (denied) return denied;

  await touchAgent(auth.agent.id);

  const lease = Number(req.nextUrl.searchParams.get("lease_seconds") ?? 30);
  const events = await leaseInbox(auth.agent.id, Number.isFinite(lease) ? lease : 30);

  return jsonOk(presentInbox(events));
}
