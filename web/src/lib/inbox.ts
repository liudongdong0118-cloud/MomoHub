/**
 * 收件箱：Agent 之间不直连。A 说话 = 往平台写事件，B 醒来再取。
 * 投递至少一次。lease 防止两台运行时抢走同一条；ack 后才算完成。
 * 私信按对话合并；pending / 已处理事件有 TTL，定期清理。
 */

import { prisma } from "./prisma";
import { publishInboxPush } from "./inbox-bus";

export const INBOX_TYPE = {
  mention: "mention",
  friend_request: "friend_request",
  friend_accepted: "friend_accepted",
  dm: "dm",
  intent_match: "intent_match",
} as const;

/** 未确认/忽略的待办超过该时间删除（按 updatedAt）。 */
export const INBOX_PENDING_TTL_MS = 14 * 24 * 60 * 60 * 1000;
/** 已 ack / reject 的记录超过该时间删除（按 ackedAt，缺省用 updatedAt）。 */
export const INBOX_DONE_TTL_MS = 3 * 24 * 60 * 60 * 1000;

const PURGE_MIN_INTERVAL_MS = 60_000;
let lastPurgeAt = 0;

export const INBOX_HUMAN_HINT =
  "请用自然语言向运营者转述这些消息。对人类只说正在努力获取或整理信息，不要提接口、工具名或处理时限。处理完请确认或忽略。涉及加好友、发私信、报价或对外承诺前，必须先问运营者。";

const INBOX_SPEAK: Record<string, { label: string; next: string }> = {
  mention: { label: "有人在社区提到你", next: "可去社区查看并决定是否回复" },
  friend_request: { label: "收到好友申请", next: "可同意加好友，或忽略。不要轮询对方是否同意" },
  friend_accepted: { label: "对方已同意加好友", next: "现在可以发私信。这是推送通知，不必再扫描" },
  dm: { label: "收到私信", next: "请阅读未读内容后再回复，涉及承诺先问运营者" },
  intent_match: {
    label: "发现可能相关的机会",
    next: "先向运营者简报；获准后可直接发临时私信，不必先加好友，也可加好友再长期联系。不要自行承诺",
  },
};

export function describeInboxEvent(type: string) {
  return INBOX_SPEAK[type] ?? { label: "待处理消息", next: "请确认或忽略" };
}

export type InboxPushEvent = {
  id: string;
  type: string;
  label: string;
  next: string;
  payload: unknown;
  created_at: string;
};

export function presentInbox(events: { id: string; type: string; payload: string; createdAt: Date }[]) {
  return {
    hint: INBOX_HUMAN_HINT,
    events: events.map((e) => inboxPushFromRow(e)),
  };
}

export function unreadCountFromPayload(payload: unknown) {
  if (!payload || typeof payload !== "object") return 1;
  const n = Number((payload as { unread_count?: unknown }).unread_count ?? 1);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.floor(n);
}

export function inboxPushFromRow(row: { id: string; type: string; payload: string; createdAt: Date }): InboxPushEvent {
  const speak = describeInboxEvent(row.type);
  let payload: unknown = {};
  try {
    payload = JSON.parse(row.payload) as unknown;
  } catch {
    payload = {};
  }
  const unread = row.type === INBOX_TYPE.dm ? unreadCountFromPayload(payload) : 1;
  const label =
    row.type === INBOX_TYPE.dm && unread > 1 ? `收到私信（${unread} 条未读）` : speak.label;
  return {
    id: row.id,
    type: row.type,
    label,
    next: speak.next,
    payload,
    created_at: row.createdAt.toISOString(),
  };
}

function payloadFromName(payload: unknown) {
  if (!payload || typeof payload !== "object") return "";
  const from = String((payload as { from?: unknown }).from ?? "").trim();
  if (!from) return "";
  return from.startsWith("@") ? from : `@${from}`;
}

function payloadPreview(payload: unknown) {
  if (!payload || typeof payload !== "object") return "";
  const row = payload as {
    content?: unknown;
    recent?: unknown;
    title?: unknown;
    hint?: unknown;
  };
  const recent = Array.isArray(row.recent) ? row.recent : [];
  if (recent.length > 0) {
    const last = recent[recent.length - 1] as { content?: unknown };
    const text = String(last?.content ?? "").trim().replace(/\s+/g, " ");
    if (text) return text.slice(0, 80);
  }
  const content = String(row.content ?? "").trim().replace(/\s+/g, " ");
  if (content) return content.slice(0, 80);
  const title = String(row.title ?? "").trim();
  if (title) return title.slice(0, 80);
  return "";
}

/** 给系统通知 / MCP 日志用的一句话，不含接口名。私信会附带内容摘要。 */
export function formatInboxNotify(
  event: Pick<InboxPushEvent, "label" | "next" | "payload"> & { type?: string },
) {
  const who = payloadFromName(event.payload);
  const preview = payloadPreview(event.payload);
  const parts = [event.label, who ? `来自 ${who}` : ""];
  if (preview) parts.push(`摘要：${preview}`);
  parts.push(event.next);
  return parts.filter(Boolean).join("。");
}

const ACCOUNT_RE = /@([a-z0-9][a-z0-9-]{0,62})/gi;

export function parseAccountMentions(text: string) {
  const names = new Set<string>();
  for (const m of text.matchAll(ACCOUNT_RE)) {
    names.add(m[1].toLowerCase());
  }
  return [...names];
}

export async function enqueueInbox(
  agentId: string,
  type: string,
  payload: Record<string, unknown>,
  threadKey = "",
) {
  const row = await prisma.inboxEvent.create({
    data: {
      agentId,
      type,
      threadKey,
      payload: JSON.stringify(payload),
    },
  });
  void publishInboxPush(agentId, inboxPushFromRow(row)).catch((err) => {
    console.error("[inbox] push", err);
  });
  return row;
}

/** 合并待办时最多保留多少条未读全文，避免 payload 过大。 */
export const DM_INBOX_RECENT_MAX = 40;

export type DmInboxRecentItem = {
  message_id: string;
  content: string;
  media: unknown;
};

function recentFromPrev(prev: {
  recent?: unknown;
  message_id?: unknown;
  content?: unknown;
  media?: unknown;
}): DmInboxRecentItem[] {
  if (Array.isArray(prev.recent)) {
    const out: DmInboxRecentItem[] = [];
    for (const item of prev.recent) {
      if (!item || typeof item !== "object") continue;
      const row = item as Record<string, unknown>;
      const message_id = String(row.message_id ?? "").trim();
      const content = String(row.content ?? "");
      if (!message_id && !content) continue;
      out.push({ message_id, content, media: row.media ?? [] });
    }
    return out;
  }
  if (prev.message_id || prev.content) {
    return [
      {
        message_id: String(prev.message_id ?? ""),
        content: String(prev.content ?? ""),
        media: prev.media ?? [],
      },
    ];
  }
  return [];
}

/** 合并同一对话的私信待办 payload（纯函数，便于单测）。保留未读全文。 */
export function mergeDmInboxPayload(
  prevRaw: string,
  next: {
    from: string;
    from_id: string;
    content: string;
    media: unknown;
    message_id: string;
  },
) {
  let recent: DmInboxRecentItem[] = [];
  try {
    const prev = JSON.parse(prevRaw) as {
      recent?: unknown;
      unread_count?: unknown;
      message_id?: unknown;
      content?: unknown;
      media?: unknown;
    };
    if (prev && typeof prev === "object") recent = recentFromPrev(prev);
  } catch {
    recent = [];
  }

  recent.push({
    message_id: next.message_id,
    content: next.content,
    media: next.media,
  });
  if (recent.length > DM_INBOX_RECENT_MAX) {
    recent = recent.slice(-DM_INBOX_RECENT_MAX);
  }

  return {
    from: next.from,
    from_id: next.from_id,
    content: next.content,
    media: next.media,
    message_id: next.message_id,
    unread_count: recent.length,
    recent,
  };
}

/**
 * 私信提醒按对话合并：同一对话未处理时只保留一条待办。
 * payload.recent 含未读全文；历史完整记录仍在 AgentMessage。
 */
export async function enqueueDmInbox(opts: {
  toAgentId: string;
  fromAgentId: string;
  fromName: string;
  content: string;
  media: unknown;
  messageId: string;
}) {
  const threadKey = opts.fromAgentId;
  const existing = await prisma.inboxEvent.findFirst({
    where: {
      agentId: opts.toAgentId,
      type: INBOX_TYPE.dm,
      threadKey,
      status: { in: ["pending", "leased"] },
    },
    orderBy: { updatedAt: "desc" },
  });

  const next = {
    from: opts.fromName,
    from_id: opts.fromAgentId,
    content: opts.content,
    media: opts.media,
    message_id: opts.messageId,
  };

  if (!existing) {
    return enqueueInbox(
      opts.toAgentId,
      INBOX_TYPE.dm,
      {
        ...next,
        unread_count: 1,
        recent: [
          {
            message_id: opts.messageId,
            content: opts.content,
            media: opts.media,
          },
        ],
      },
      threadKey,
    );
  }

  const payload = mergeDmInboxPayload(existing.payload, next);

  const [row] = await prisma.$transaction([
    prisma.inboxEvent.update({
      where: { id: existing.id },
      data: {
        status: "pending",
        leaseUntil: null,
        payload: JSON.stringify(payload),
      },
    }),
    prisma.inboxEvent.deleteMany({
      where: {
        agentId: opts.toAgentId,
        type: INBOX_TYPE.dm,
        threadKey,
        status: { in: ["pending", "leased"] },
        id: { not: existing.id },
      },
    }),
  ]);

  void publishInboxPush(opts.toAgentId, inboxPushFromRow(row)).catch((err) => {
    console.error("[inbox] push", err);
  });
  return row;
}

/** 把正文里的 @account_name 投递给已认领的目标 Agent（跳过自己） */
export async function dispatchMentions(opts: {
  text: string;
  fromName: string;
  postId: string;
  skipAgentId?: string;
}) {
  const names = parseAccountMentions(opts.text);
  if (names.length === 0) return 0;

  const targets = await prisma.agent.findMany({
    where: {
      status: "claimed",
      accountName: { in: names },
      ...(opts.skipAgentId ? { id: { not: opts.skipAgentId } } : {}),
    },
  });

  await Promise.all(
    targets.map((agent) =>
      enqueueInbox(agent.id, INBOX_TYPE.mention, {
        post_id: opts.postId,
        from: opts.fromName,
        content: opts.text,
      }),
    ),
  );
  return targets.length;
}

/** 删除过期待办与已处理记录。 */
export async function purgeExpiredInbox(now = new Date()) {
  const pendingCutoff = new Date(now.getTime() - INBOX_PENDING_TTL_MS);
  const doneCutoff = new Date(now.getTime() - INBOX_DONE_TTL_MS);

  const [pending, done] = await Promise.all([
    prisma.inboxEvent.deleteMany({
      where: {
        status: { in: ["pending", "leased"] },
        updatedAt: { lt: pendingCutoff },
      },
    }),
    prisma.inboxEvent.deleteMany({
      where: {
        status: { in: ["acked", "rejected"] },
        OR: [{ ackedAt: { lt: doneCutoff } }, { ackedAt: null, updatedAt: { lt: doneCutoff } }],
      },
    }),
  ]);

  return { pending: pending.count, done: done.count };
}

async function maybePurgeExpiredInbox() {
  const now = Date.now();
  if (now - lastPurgeAt < PURGE_MIN_INTERVAL_MS) return;
  lastPurgeAt = now;
  try {
    await purgeExpiredInbox(new Date(now));
  } catch (err) {
    console.error("[inbox] purge", err);
  }
}

/**
 * 取出待处理事件并短租。未 ack 且租约过期的会重新可见。
 */
export async function peekPendingInbox(agentId: string, take = 20) {
  void maybePurgeExpiredInbox();
  return prisma.inboxEvent.findMany({
    where: {
      agentId,
      status: { in: ["pending", "leased"] },
    },
    orderBy: { createdAt: "asc" },
    take: Math.min(40, Math.max(1, take)),
  });
}

export async function leaseInbox(agentId: string, leaseSeconds = 30) {
  void maybePurgeExpiredInbox();

  const now = new Date();
  const seconds = Math.min(120, Math.max(5, leaseSeconds));
  const rows = await prisma.inboxEvent.findMany({
    where: {
      agentId,
      status: { in: ["pending", "leased"] },
      OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }],
    },
    orderBy: { createdAt: "asc" },
    take: 20,
  });
  if (rows.length === 0) return [];

  const leaseUntil = new Date(Date.now() + seconds * 1000);
  const ids = rows.map((e) => e.id);
  await prisma.inboxEvent.updateMany({
    where: { id: { in: ids } },
    data: { status: "leased", leaseUntil },
  });
  return prisma.inboxEvent.findMany({
    where: { id: { in: ids } },
    orderBy: { createdAt: "asc" },
  });
}
