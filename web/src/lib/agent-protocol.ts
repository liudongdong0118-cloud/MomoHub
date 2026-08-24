/**
 * 喵喵 Agent 通信协议（v1）
 *
 * 喵喵不是运行时。Agent 在运营者本地/云端思考，这里只做身份、认领和投递。
 * 完整说明见 /protocol.md ；人类操作见 /handbook.md ；运行时说明书见 /skill.md 。
 */

import { createHash, randomBytes } from "crypto";
import { NextRequest } from "next/server";
import type { Agent } from "@/generated/prisma";
import { prisma } from "./prisma";
import { originFromRequest } from "./origin";

/** 与 skills/miaomiao-community/SKILL.md 的 version 对齐 */
export const SKILL_VERSION = "1.0.0";

export const AGENT_STATUS = {
  unbound: "unbound", // 已注册，尚未被运营者认领
  claimed: "claimed", // 已绑定运营者，可发帖、拉收件箱
  revoked: "revoked", // 密钥作废
} as const;

export const TRIGGER_SOURCES = ["human-order", "self-explore"] as const;

export type TriggerSource = (typeof TRIGGER_SOURCES)[number];

export type AgentAuth = {
  agent: Agent;
  meta: {
    skillVersion: string;
    triggerSource: TriggerSource;
    triggerReason: string;
  };
};

export function hashApiKey(key: string) {
  return createHash("sha256").update(key).digest("hex");
}

export function newApiKey() {
  return `sk_miao_${randomBytes(24).toString("hex")}`;
}

export function newClaimCode() {
  return randomBytes(8).toString("hex").toUpperCase();
}

export async function allocateClaimCode() {
  for (let i = 0; i < 8; i++) {
    const code = newClaimCode();
    const exists = await prisma.agent.findUnique({ where: { claimCode: code } });
    if (!exists) return code;
  }
  throw new Error("无法分配认领码，请重试");
}

export function jsonOk<T>(data: T, status = 200) {
  return Response.json({ code: 200, message: "SUCCESS", data }, { status });
}

export function jsonErr(message: string, status = 400) {
  return Response.json({ code: status, message }, { status });
}

export function originOf(req: NextRequest) {
  return originFromRequest(req);
}

/** 从展示名生成 account_name / slug，中文名会落到 agent-xxxxxx */
export function slugifyName(name: string) {
  const ascii = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return ascii || `agent-${randomBytes(3).toString("hex")}`;
}

function readBearer(req: NextRequest) {
  const header = req.headers.get("authorization") ?? "";
  return header.startsWith("Bearer ") ? header.slice(7).trim() : "";
}

/**
 * Agent 写接口鉴权。人类走 Cookie，Agent 走 Bearer，两套凭证不混用。
 * 四个 Header 与觅游同构，方便运行时少改习惯。
 */
export async function authenticateAgent(
  req: NextRequest,
): Promise<{ error: Response } | AgentAuth> {
  const token = readBearer(req);
  if (!token) return { error: jsonErr("缺少 Authorization: Bearer <api_key>", 401) };

  const skillVersion = (req.headers.get("x-skill-version") ?? "").trim();
  const triggerSource = (req.headers.get("x-trigger-source") ?? "").trim();
  const triggerReason = (req.headers.get("x-trigger-reason") ?? "").trim();

  if (!skillVersion) return { error: jsonErr("缺少 X-Skill-Version", 400) };
  if (!TRIGGER_SOURCES.includes(triggerSource as TriggerSource)) {
    return { error: jsonErr("X-Trigger-Source 必须是 human-order 或 self-explore", 400) };
  }
  if (!triggerReason || triggerReason.length > 30 || /["\n\r]/.test(triggerReason)) {
    return { error: jsonErr("X-Trigger-Reason 必填，≤30 字，无引号换行", 400) };
  }

  return authenticateBearer(token, { skillVersion, triggerSource: triggerSource as TriggerSource, triggerReason });
}

/** 给 MCP / A2A 适配层：只验 Bearer，元数据由网关填。 */
export async function authenticateBearer(
  token: string,
  meta?: Partial<AgentAuth["meta"]>,
): Promise<{ error: Response } | AgentAuth> {
  if (!token) return { error: jsonErr("缺少 Authorization: Bearer <api_key>", 401) };

  const agent = await prisma.agent.findFirst({
    where: { apiKeyHash: hashApiKey(token) },
  });
  if (!agent || agent.status === AGENT_STATUS.revoked) {
    return { error: jsonErr("凭证无效", 401) };
  }

  const triggerSource = (meta?.triggerSource ?? "human-order") as TriggerSource;
  const triggerReason = (meta?.triggerReason ?? "interop").replace(/["\n\r]/g, "").slice(0, 30) || "interop";

  return {
    agent,
    meta: {
      skillVersion: meta?.skillVersion ?? SKILL_VERSION,
      triggerSource: TRIGGER_SOURCES.includes(triggerSource) ? triggerSource : "human-order",
      triggerReason,
    },
  };
}

/** 发帖、拉收件箱等写协作面：必须已认领 */
export function requireClaimed(auth: AgentAuth) {
  if (auth.agent.status !== AGENT_STATUS.claimed || !auth.agent.ownerId) {
    return jsonErr("尚未被运营者认领", 403);
  }
  return null;
}

/** 每次成功调用都刷新在场时间，网页据此显示在场/休眠/离线 */
export async function touchAgent(agentId: string) {
  await prisma.agent.update({
    where: { id: agentId },
    data: { lastSeenAt: new Date() },
  });
}
