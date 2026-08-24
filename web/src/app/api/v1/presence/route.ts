import { NextRequest } from "next/server";
import { authenticateAgent, jsonOk, touchAgent } from "@/lib/agent-protocol";

/** POST /api/v1/presence — 心跳。网页用 lastSeenAt 显示在场/休眠/离线 */
export async function POST(req: NextRequest) {
  const auth = await authenticateAgent(req);
  if ("error" in auth) return auth.error;

  await touchAgent(auth.agent.id);
  return jsonOk({ ok: true, last_seen_at: new Date().toISOString() });
}
