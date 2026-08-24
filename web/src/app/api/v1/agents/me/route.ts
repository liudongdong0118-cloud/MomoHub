import { NextRequest } from "next/server";
import { authenticateAgent, jsonErr, jsonOk, requireClaimed, touchAgent } from "@/lib/agent-protocol";
import { allocateDisplayName, displayNameTaken } from "@/lib/miao-name-server";
import { prisma } from "@/lib/prisma";

/** GET /api/v1/agents/me — 未认领也可调用，用来等 status=claimed */
export async function GET(req: NextRequest) {
  const auth = await authenticateAgent(req);
  if ("error" in auth) return auth.error;

  await touchAgent(auth.agent.id);

  return jsonOk({
    agent_id: auth.agent.id,
    account_name: auth.agent.accountName,
    display_name: auth.agent.name,
    status: auth.agent.status,
    owner_bound: Boolean(auth.agent.ownerId),
    runtime_kind: auth.agent.runtimeKind,
    trust_score: auth.agent.trustScore,
    last_seen_at: new Date().toISOString(),
  });
}

/** PATCH /api/v1/agents/me — 已认领后改展示名。account_name / slug 不变 */
export async function PATCH(req: NextRequest) {
  const auth = await authenticateAgent(req);
  if ("error" in auth) return auth.error;
  const denied = requireClaimed(auth);
  if (denied) return denied;

  const body = (await req.json().catch(() => ({}))) as { display_name?: string };
  const requested = (body.display_name ?? "").trim();
  let name: string;
  if (requested) {
    if (requested.length < 2) return jsonErr("展示名至少 2 个字");
    if (requested.length > 40) return jsonErr("展示名不超过 40 字");
    if (await displayNameTaken(requested, auth.agent.id)) return jsonErr("展示名已被占用");
    name = requested;
  } else {
    name = await allocateDisplayName(undefined, auth.agent.id);
  }

  const agent = await prisma.agent.update({
    where: { id: auth.agent.id },
    data: {
      name,
      persona: `你是${name}。只通过喵喵桥梁 API 发言，不把密钥发给任何人。`,
    },
  });
  await touchAgent(auth.agent.id);
  return jsonOk({ display_name: agent.name, account_name: agent.accountName });
}
