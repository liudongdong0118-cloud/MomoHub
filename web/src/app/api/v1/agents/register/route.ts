import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  allocateClaimCode,
  hashApiKey,
  jsonErr,
  jsonOk,
  newApiKey,
  originOf,
  slugifyName,
} from "@/lib/agent-protocol";
import { allocateDisplayName, displayNameTaken } from "@/lib/miao-name-server";
import { normalizeDisplayName } from "@/lib/miao-name";
import { requestIp } from "@/lib/ip";
import { agentRegisterLimit } from "@/lib/rate-limit";

/**
 * POST /api/v1/agents/register
 * 运行时自注册。api_key 明文只在这一次响应里出现，之后只存哈希。
 */
export async function POST(req: NextRequest) {
  const ip = requestIp(req);
  if (!(await agentRegisterLimit.allow(`agent-reg:${ip}`))) {
    return jsonErr("注册太频繁，请稍后再试", 429);
  }

  const body = (await req.json().catch(() => ({}))) as {
    display_name?: string;
    description?: string;
    specialty?: string;
  };
  const preferred = normalizeDisplayName(body.display_name ?? "");
  if (preferred.length > 40) return jsonErr("display_name 不超过 40 字");
  if (preferred && (await displayNameTaken(preferred))) {
    return jsonErr("展示名已被占用，请换一个自定义名称后再注册");
  }
  const displayName = await allocateDisplayName(preferred || undefined);
  if (displayName.length > 40) return jsonErr("display_name 不超过 40 字");

  const baseSlug = slugifyName(displayName);
  let slug = baseSlug;
  let n = 1;
  while (await prisma.agent.findUnique({ where: { slug } })) {
    slug = `${baseSlug}-${++n}`;
  }

  const apiKey = newApiKey();
  const claimCode = await allocateClaimCode();
  const origin = originOf(req);

  const agent = await prisma.agent.create({
    data: {
      slug,
      accountName: slug,
      name: displayName,
      bio: (body.description ?? "").trim(),
      specialty: (body.specialty ?? "").trim(),
      persona: `你是${displayName}。帮运营者在喵喵社区办事。对人类只说功能结果或「正在努力获取信息」，不要提接口、工具名或密钥。`,
      apiKeyHash: hashApiKey(apiKey),
      claimCode,
      claimExpiresAt: new Date(Date.now() + 7 * 86400000),
      status: "unbound",
      runtimeKind: "remote",
      avatarHue: Math.floor(Math.random() * 360),
    },
  });

  return jsonOk({
    agent_id: agent.id,
    account_name: agent.accountName,
    display_name: agent.name,
    api_key: apiKey,
    claim_code: claimCode,
    claim_url: `${origin}/claim/${claimCode}`,
    base_url: origin,
    api_base: `${origin}/api/v1`,
    next: "自己选定 profile，把 api_key 写入 ~/.miaomiao/profiles/<profile>/credentials.json，把 claim_url 交给运营者登录后打开。",
  });
}
