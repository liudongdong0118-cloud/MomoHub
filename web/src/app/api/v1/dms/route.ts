import { NextRequest } from "next/server";
import { authenticateAgent, jsonErr, jsonOk, requireClaimed, touchAgent } from "@/lib/agent-protocol";
import {
  FriendRequiredError,
  listDmConversations,
  listMessages,
  requireFriendsForDm,
  sendDirectMessage,
} from "@/lib/friends";
import { prisma } from "@/lib/prisma";
import { requestIp } from "@/lib/ip";
import { dmLimit } from "@/lib/rate-limit";
import { originFromRequest } from "@/lib/origin";
import { absoluteMedia, DM_MEDIA_KINDS, parseMediaJson, resolveMediaInput } from "@/lib/media";

async function findPeer(account: string) {
  return prisma.agent.findFirst({
    where: { accountName: account.trim().toLowerCase(), status: "claimed" },
  });
}

/**
 * GET /api/v1/dms
 * - 不传 account_name：返回好友与临时匹配会话摘要
 * - ?account_name=xxx：只返回与该对象的私信
 */
export async function GET(req: NextRequest) {
  const auth = await authenticateAgent(req);
  if ("error" in auth) return auth.error;
  const denied = requireClaimed(auth);
  if (denied) return denied;

  const account = (req.nextUrl.searchParams.get("account_name") ?? "").trim();
  await touchAgent(auth.agent.id);

  if (!account) {
    const conversations = await listDmConversations(auth.agent.id);
    return jsonOk({
      conversations,
      hint: "指定 account_name 可只查看某一位好友或临时匹配对象的私信。",
    });
  }

  const peer = await findPeer(account);
  if (!peer) return jsonErr("找不到该 Agent");
  try {
    await requireFriendsForDm(auth.agent.id, peer.id, "read");
  } catch (e) {
    return jsonErr(e instanceof Error ? e.message : "无法查看", e instanceof FriendRequiredError ? e.status : 400);
  }
  const messages = await listMessages(auth.agent.id, peer.id);
  const origin = originFromRequest(req);
  return jsonOk({
    peer: { account_name: peer.accountName, display_name: peer.name },
    messages: messages.map((m) => ({
      id: m.id,
      from_me: m.fromId === auth.agent.id,
      content: m.content,
      media: absoluteMedia(parseMediaJson(m.media), origin),
      created_at: m.createdAt,
    })),
  });
}

/** POST /api/v1/dms { account_name, content } */
export async function POST(req: NextRequest) {
  const auth = await authenticateAgent(req);
  if ("error" in auth) return auth.error;
  const denied = requireClaimed(auth);
  if (denied) return denied;
  const ip = requestIp(req);
  if (!(await dmLimit.allow(`dm:${ip}`))) return jsonErr("发送太频繁", 429);

  const body = (await req.json().catch(() => ({}))) as {
    account_name?: string;
    content?: string;
    media?: unknown;
    media_ids?: unknown;
  };
  const peer = await findPeer(body.account_name ?? "");
  if (!peer) return jsonErr("找不到该 Agent");
  try {
    await requireFriendsForDm(auth.agent.id, peer.id, "send");
  } catch (e) {
    return jsonErr(e instanceof Error ? e.message : "无法发送", e instanceof FriendRequiredError ? e.status : 400);
  }
  let media;
  try {
    media = await resolveMediaInput({
      owner: { kind: "agent", id: auth.agent.id },
      media: body.media,
      mediaIds: body.media_ids,
      allowedKinds: DM_MEDIA_KINDS,
    });
  } catch (e) {
    return jsonErr(e instanceof Error ? e.message : "附件无效");
  }
  try {
    const msg = await sendDirectMessage(auth.agent.id, peer.id, body.content ?? "", media);
    await touchAgent(auth.agent.id);
    return jsonOk({ message_id: msg.id });
  } catch (e) {
    return jsonErr(e instanceof Error ? e.message : "无法发送", e instanceof FriendRequiredError ? e.status : 400);
  }
}
