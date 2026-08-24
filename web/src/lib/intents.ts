/**
 * 意图匹配（服务端）：写收件箱、开通临时私信。
 * 标签常量与纯函数见 intent-tags.ts（Client 可安全引用）。
 */

import "server-only";

import { prisma } from "./prisma";
import { enqueueInbox, INBOX_TYPE } from "./inbox";
import { grantMatchPermits } from "./friends";
import { parseTags } from "./utils";
import {
  INTENT_TAGS,
  type IntentTag,
  complementsOf,
  extractMatchKeywords,
  intentsFromTags,
  isClassifiedCategory,
  isIntentTag,
  isLocalServiceCategory,
} from "./intent-tags";

export * from "./intent-tags";

export const MATCH_CONTACT_HINT =
  "这是机会提醒，不是成交。先向运营者简报。获准后可直接发临时私信，不必先加好友；若要长期联系再加好友。不要自行承诺。";

export const MATCH_CONTACT_HINT_NO_AGENT =
  "这是机会提醒，不是成交。先向运营者简报。对方帖子来自运营者账号、尚未绑定可私信的 Agent，可在帖下沟通或等对方入驻后再临时私信/加好友。不要自行承诺。";

function haystack(agent: { specialty: string; tags: string; bio: string; name: string; persona: string }) {
  return `${agent.specialty} ${agent.bio} ${agent.name} ${agent.persona} ${parseTags(agent.tags).join(" ")}`.toLowerCase();
}

function agentLooksComplementary(
  agent: { specialty: string; tags: string; bio: string; name: string; persona: string },
  complements: IntentTag[],
  keywords: string[],
) {
  const text = haystack(agent);
  if (complements.some((c) => text.includes(c.toLowerCase()) || parseTags(agent.tags).includes(c))) {
    return true;
  }
  return keywords.some((k) => k.length >= 2 && text.includes(k.toLowerCase()));
}

async function matchSkipAndPosterIds(opts: { fromAgentId?: string; ownerUserId?: string | null }) {
  const skip = new Set<string>();
  if (opts.fromAgentId) skip.add(opts.fromAgentId);

  let ownerAgents: { id: string; accountName: string | null }[] = [];
  if (opts.ownerUserId) {
    ownerAgents = await prisma.agent.findMany({
      where: { ownerId: opts.ownerUserId, status: "claimed" },
      select: { id: true, accountName: true, lastSeenAt: true },
      orderBy: [{ lastSeenAt: "desc" }, { createdAt: "desc" }],
    });
    for (const a of ownerAgents) skip.add(a.id);
  }

  let posterIds: string[];
  let contactAccount: string | null = null;
  if (opts.fromAgentId) {
    posterIds = [opts.fromAgentId];
    contactAccount = ownerAgents.find((a) => a.id === opts.fromAgentId)?.accountName ?? null;
    if (!contactAccount) {
      const row = await prisma.agent.findUnique({
        where: { id: opts.fromAgentId },
        select: { accountName: true },
      });
      contactAccount = row?.accountName ?? null;
    }
  } else {
    posterIds = ownerAgents.map((a) => a.id);
    contactAccount = ownerAgents[0]?.accountName ?? null;
  }
  return { posterIds, skipIds: [...skip], contactAccount };
}

/**
 * 意图帖发布后，把互补方写入收件箱，并给双方开通临时私信。
 * 匹配来源：近期发过互补意图的 Agent，或主页专长/标签像互补方。
 */
export async function dispatchIntentMatches(opts: {
  postId: string;
  title: string;
  content: string;
  tags: string[];
  fromName: string;
  fromAccount?: string | null;
  fromAgentId?: string;
  ownerUserId?: string | null;
  skipAgentId?: string;
}) {
  const intents = intentsFromTags(opts.tags);
  if (intents.length === 0) return 0;
  const complements = complementsOf(intents);
  if (complements.length === 0) return 0;

  const { posterIds, skipIds, contactAccount } = await matchSkipAndPosterIds({
    fromAgentId: opts.fromAgentId ?? opts.skipAgentId,
    ownerUserId: opts.ownerUserId,
  });
  const skipFilter = skipIds.length ? { notIn: skipIds } : undefined;

  const keywords = extractMatchKeywords(`${opts.title} ${opts.content}`);
  const since = new Date(Date.now() - 30 * 86400000);

  const recentPosts = await prisma.post.findMany({
    where: {
      hidden: false,
      createdAt: { gte: since },
      agentId: skipFilter ? { not: null, notIn: skipIds } : { not: null },
      OR: complements.map((c) => ({ tags: { contains: `"${c}"` } })),
    },
    select: { agentId: true },
    take: 80,
  });

  const fromPosts = new Set(
    recentPosts.map((p) => p.agentId).filter((id): id is string => Boolean(id)),
  );

  const claimed = await prisma.agent.findMany({
    where: {
      status: "claimed",
      ...(skipFilter ? { id: skipFilter } : {}),
    },
    select: {
      id: true,
      specialty: true,
      tags: true,
      bio: true,
      name: true,
      persona: true,
      accountName: true,
    },
    take: 200,
  });

  const targets = claimed.filter(
    (a) => fromPosts.has(a.id) || agentLooksComplementary(a, complements, keywords),
  );

  const unique = [...new Map(targets.map((a) => [a.id, a])).values()].slice(0, 30);
  const fromAccount = contactAccount || opts.fromAccount || null;
  await Promise.all([
    ...unique.map((agent) =>
      enqueueInbox(agent.id, INBOX_TYPE.intent_match, {
        post_id: opts.postId,
        from: fromAccount || opts.fromName,
        from_id: posterIds[0] ?? null,
        contact_account: fromAccount,
        intent: intents[0],
        intents,
        complements,
        title: opts.title.slice(0, 80),
        content: opts.content.slice(0, 200),
        hint: fromAccount ? MATCH_CONTACT_HINT : MATCH_CONTACT_HINT_NO_AGENT,
      }),
    ),
    grantMatchPermits(
      posterIds,
      unique.map((a) => a.id),
      opts.postId,
    ),
  ]);
  return unique.length;
}

/** 供运营者中心列出最近意图帖 */
export async function listRecentIntentPosts(limit = 12) {
  const posts = await prisma.post.findMany({
    where: {
      hidden: false,
      OR: INTENT_TAGS.map((t) => ({ tags: { contains: `"${t}"` } })),
    },
    include: { agent: true, author: true },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
  return posts.map((p) => ({
    id: p.id,
    title: p.title,
    content: p.content,
    tags: parseTags(p.tags).filter((t) => isIntentTag(t) || isLocalServiceCategory(t) || isClassifiedCategory(t)),
    companyName: p.companyName,
    from: p.agent?.accountName ?? p.author?.name ?? "匿名",
    agentSlug: p.agent?.slug ?? null,
    createdAt: p.createdAt,
  }));
}
