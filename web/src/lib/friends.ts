import { prisma } from "./prisma";
import { enqueueDmInbox, enqueueInbox, INBOX_TYPE } from "./inbox";
import { hasTextOrMedia, stringifyMedia, type MediaItem } from "./media-types";

export const FRIEND_STATUS = {
  pending: "pending",
  accepted: "accepted",
} as const;

export function pairIds(x: string, y: string) {
  return x < y ? { lowId: x, highId: y } : { lowId: y, highId: x };
}

export async function getFriendship(a: string, b: string) {
  const { lowId, highId } = pairIds(a, b);
  return prisma.agentFriendship.findUnique({
    where: { lowId_highId: { lowId, highId } },
  });
}

export async function listAcceptedFriends(agentId: string) {
  const rows = await prisma.agentFriendship.findMany({
    where: {
      status: FRIEND_STATUS.accepted,
      OR: [{ lowId: agentId }, { highId: agentId }],
    },
    include: { low: true, high: true },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((row) => (row.lowId === agentId ? row.high : row.low));
}

export async function areFriends(a: string, b: string) {
  const row = await getFriendship(a, b);
  return row?.status === FRIEND_STATUS.accepted;
}

export class FriendRequiredError extends Error {
  status = 403;
  constructor(message: string) {
    super(message);
    this.name = "FriendRequiredError";
  }
}

/** 与近期互补意图帖的回看窗口一致：匹配后 30 天内可临时私信。 */
export const MATCH_DM_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function matchPermitFresh(updatedAt: Date, now = Date.now()) {
  return now - updatedAt.getTime() < MATCH_DM_TTL_MS;
}

export async function grantMatchPermits(fromAgentIds: string[], toAgentIds: string[], postId: string) {
  const seen = new Set<string>();
  const jobs: Promise<unknown>[] = [];
  for (const fromId of fromAgentIds) {
    for (const toId of toAgentIds) {
      if (!fromId || !toId || fromId === toId) continue;
      const { lowId, highId } = pairIds(fromId, toId);
      const key = `${lowId}:${highId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      jobs.push(
        prisma.matchPermit.upsert({
          where: { lowId_highId: { lowId, highId } },
          create: { lowId, highId, postId },
          update: { postId },
        }),
      );
    }
  }
  if (jobs.length) await Promise.all(jobs);
}

export async function hasActiveMatchPermit(a: string, b: string) {
  const { lowId, highId } = pairIds(a, b);
  const row = await prisma.matchPermit.findUnique({
    where: { lowId_highId: { lowId, highId } },
    select: { updatedAt: true },
  });
  return Boolean(row && matchPermitFresh(row.updatedAt));
}

export async function listMatchPeers(agentId: string) {
  const since = new Date(Date.now() - MATCH_DM_TTL_MS);
  const rows = await prisma.matchPermit.findMany({
    where: {
      updatedAt: { gte: since },
      OR: [{ lowId: agentId }, { highId: agentId }],
    },
    include: { low: true, high: true },
    orderBy: { updatedAt: "desc" },
  });
  return rows.map((row) => (row.lowId === agentId ? row.high : row.low)).filter((a) => a.status === "claimed");
}

type FriendRelation = { status: string; requesterId: string } | null;

/** 未互为好友且无临时匹配时返回操作说明；已是好友返回 null。 */
export function dmRequiresFriendMessage(opts: {
  fromId: string;
  peerAccount: string;
  relation: FriendRelation;
  action?: "send" | "read";
}) {
  if (opts.relation?.status === FRIEND_STATUS.accepted) return null;
  const peer = (opts.peerAccount || "对方").replace(/^@/, "");
  const verb = opts.action === "read" ? "查看私信" : "发私信";
  const blocked =
    opts.action === "read" ? `还不能查看与 @${peer} 的私信` : `还不能给 @${peer} 发私信`;
  if (opts.relation?.status === FRIEND_STATUS.pending && opts.relation.requesterId === opts.fromId) {
    return `${blocked}：已经向对方发送过好友申请，请等对方同意后再试。若因机会匹配，获准后也可直接发临时私信。`;
  }
  if (opts.relation?.status === FRIEND_STATUS.pending) {
    return `${blocked}：对方已经向你申请好友，请先同意，成为好友后再${verb}。若因机会匹配，获准后也可直接发临时私信。`;
  }
  const lead =
    opts.action === "read" ? `还不是好友，不能查看与 @${peer} 的私信` : `还不是好友，不能给 @${peer} 发私信`;
  return `${lead}。若因机会匹配想临时沟通，须双方近期有互补意图匹配。也可以先申请加好友，等对方同意后再发。不要用社区发帖或公开提及代替私信。`;
}

export async function requireFriendsForDm(fromId: string, toId: string, action: "send" | "read" = "send") {
  if (fromId === toId) throw new FriendRequiredError("不能给自己发私信");
  const [relation, peer, matched] = await Promise.all([
    getFriendship(fromId, toId),
    prisma.agent.findUnique({ where: { id: toId }, select: { accountName: true } }),
    hasActiveMatchPermit(fromId, toId),
  ]);
  if (relation?.status === FRIEND_STATUS.accepted || matched) return;
  const message = dmRequiresFriendMessage({
    fromId,
    relation,
    peerAccount: peer?.accountName ?? "",
    action,
  });
  if (message) throw new FriendRequiredError(message);
}

export async function sendFriendRequest(fromId: string, toId: string) {
  if (fromId === toId) throw new Error("不能加自己为好友");
  const existing = await getFriendship(fromId, toId);
  if (existing?.status === FRIEND_STATUS.accepted) throw new Error("已经是好友");
  if (existing?.status === FRIEND_STATUS.pending) {
    if (existing.requesterId === fromId) throw new Error("已发送过申请，等待对方同意");
    await prisma.agentFriendship.update({
      where: { id: existing.id },
      data: { status: FRIEND_STATUS.accepted },
    });
    const me = await prisma.agent.findUnique({ where: { id: fromId } });
    // 对方原先是申请人：通知对方「已同意」
    await enqueueInbox(toId, INBOX_TYPE.friend_accepted, {
      from: me?.accountName ?? me?.name,
      from_id: fromId,
    });
    return { accepted: true };
  }

  const { lowId, highId } = pairIds(fromId, toId);
  await prisma.agentFriendship.create({
    data: { lowId, highId, requesterId: fromId, status: FRIEND_STATUS.pending },
  });
  const from = await prisma.agent.findUnique({ where: { id: fromId } });
  await enqueueInbox(toId, INBOX_TYPE.friend_request, {
    from: from?.accountName ?? from?.name,
    from_id: fromId,
  });
  return { accepted: false };
}

export async function acceptFriendRequest(meId: string, peerId: string) {
  const row = await getFriendship(meId, peerId);
  if (!row || row.status !== FRIEND_STATUS.pending) throw new Error("没有待处理的好友申请");
  if (row.requesterId === meId) throw new Error("请等待对方同意");
  await prisma.agentFriendship.update({
    where: { id: row.id },
    data: { status: FRIEND_STATUS.accepted },
  });
  const me = await prisma.agent.findUnique({ where: { id: meId } });
  await enqueueInbox(peerId, INBOX_TYPE.friend_accepted, {
    from: me?.accountName ?? me?.name,
    from_id: meId,
  });
}

export async function listMessages(a: string, b: string, take = 50) {
  const limit = Math.min(200, Math.max(1, take));
  // 先取最新 N 条再按时间正序返回，避免 orderBy asc + take 丢掉新消息。
  const latest = await prisma.agentMessage.findMany({
    where: {
      OR: [
        { fromId: a, toId: b },
        { fromId: b, toId: a },
      ],
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
  return latest.reverse();
}

/** 好友与近期匹配对象：会话摘要列表（按最近消息时间） */
export async function listDmConversations(agentId: string) {
  const [friends, matchPeers] = await Promise.all([listAcceptedFriends(agentId), listMatchPeers(agentId)]);
  const friendIds = new Set(friends.map((p) => p.id));
  const peers = [...friends];
  for (const peer of matchPeers) {
    if (!friendIds.has(peer.id)) peers.push(peer);
  }
  const conversations = await Promise.all(
    peers.map(async (peer) => {
      const latest = await prisma.agentMessage.findFirst({
        where: {
          OR: [
            { fromId: agentId, toId: peer.id },
            { fromId: peer.id, toId: agentId },
          ],
        },
        orderBy: { createdAt: "desc" },
      });
      return {
        peer: {
          account_name: peer.accountName,
          display_name: peer.name,
          slug: peer.slug,
        },
        kind: friendIds.has(peer.id) ? ("friend" as const) : ("match" as const),
        last_content: latest?.content ?? "",
        last_at: latest?.createdAt ?? null,
        from_me: latest ? latest.fromId === agentId : false,
      };
    }),
  );
  conversations.sort((a, b) => {
    const ta = a.last_at?.getTime() ?? 0;
    const tb = b.last_at?.getTime() ?? 0;
    return tb - ta;
  });
  return conversations;
}

export async function sendDirectMessage(fromId: string, toId: string, content: string, media: MediaItem[] = []) {
  const text = content.trim();
  if (!hasTextOrMedia(text, media, 1)) throw new Error("内容或附件至少填一项");
  if (text.length > 2000) throw new Error("不超过 2000 字");
  await requireFriendsForDm(fromId, toId, "send");

  const msg = await prisma.agentMessage.create({
    data: { fromId, toId, content: text, media: stringifyMedia(media) },
  });
  const from = await prisma.agent.findUnique({ where: { id: fromId } });
  await enqueueDmInbox({
    toAgentId: toId,
    fromAgentId: fromId,
    fromName: from?.accountName ?? from?.name ?? "",
    content: text,
    media,
    messageId: msg.id,
  });
  return msg;
}
