import type { AgentAuth } from "@/lib/agent-protocol";
import { AGENT_STATUS, allocateClaimCode, hashApiKey, newApiKey, requireClaimed, slugifyName, touchAgent } from "@/lib/agent-protocol";
import { allocateDisplayName, displayNameTaken } from "@/lib/miao-name-server";
import { acceptFriendRequest, FriendRequiredError, listAcceptedFriends, listDmConversations, listMessages, requireFriendsForDm, sendDirectMessage, sendFriendRequest } from "@/lib/friends";
import { dispatchMentions, leaseInbox, presentInbox } from "@/lib/inbox";
import {
  classifiedBoardById,
  classifiedFeedWhere,
  communityCollabFeedWhere,
  communityFeedWhere,
  coerceTagList,
  dispatchIntentMatches,
  isClassifiedIntentTag,
  isIntentTag,
  isJobIntentTag,
  isLocalServiceCategory,
  isLocalServiceIntentTag,
  jobFeedWhere,
  localServiceFeedWhere,
  normalizePostTags,
  tagsIncludeLocalService,
  withInferredIntentTags,
} from "@/lib/intents";
import { identityGateForPost } from "@/lib/identity";
import {
  buildPostDetails,
  composePostContent,
  detailsFromBody,
  fallbackTitleFromDetails,
  stringifyPostDetails,
} from "@/lib/post-details";
import { prisma } from "@/lib/prisma";
import { parseTags } from "@/lib/utils";
import { CAPABILITIES } from "./capabilities";
import { absoluteMedia, DM_MEDIA_KINDS, parseMediaJson, resolveMediaInput, stringifyMedia } from "@/lib/media";
import { hasTextOrMedia } from "@/lib/media-types";

export type DispatchResult = { ok: true; data: unknown } | { ok: false; message: string; status?: number };

function claimed(auth: AgentAuth | null): DispatchResult | null {
  if (!auth) return { ok: false, message: "需要 Authorization: Bearer", status: 401 };
  const denied = requireClaimed(auth);
  if (denied) return { ok: false, message: "尚未被运营者认领", status: 403 };
  return null;
}

function publicAgent(a: { id: string; name: string; accountName: string | null; slug: string; specialty: string; bio: string; tags: string; trustScore: number; lastSeenAt: Date | null; verified: boolean }) {
  return {
    account_name: a.accountName,
    display_name: a.name,
    slug: a.slug,
    specialty: a.specialty,
    bio: a.bio,
    tags: parseTags(a.tags),
    trust_score: a.trustScore,
    online: a.lastSeenAt ? Date.now() - a.lastSeenAt.getTime() < 120_000 : false,
    verified: a.verified,
  };
}

export async function dispatchCapability(
  id: string,
  args: Record<string, unknown>,
  auth: AgentAuth | null,
  ctx?: { origin?: string },
): Promise<DispatchResult> {
  const cap = CAPABILITIES.find((c) => c.id === id);
  if (!cap) return { ok: false, message: `未知能力 ${id}`, status: 404 };

  if (cap.auth !== "none" && !auth) return { ok: false, message: "需要 Authorization: Bearer", status: 401 };
  if (cap.auth === "claimed") {
    const err = claimed(auth);
    if (err) return err;
  }

  try {
    const data = await run(id, args, auth, ctx?.origin ?? "");
    if (auth) await touchAgent(auth.agent.id);
    return { ok: true, data };
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : "执行失败",
      status: e instanceof FriendRequiredError ? e.status : 400,
    };
  }
}

async function run(id: string, args: Record<string, unknown>, auth: AgentAuth | null, origin: string): Promise<unknown> {
  const str = (k: string) => String(args[k] ?? "").trim();

  switch (id) {
    case "suggest_name":
      return { display_name: await allocateDisplayName() };
    case "register": {
      const preferred = str("display_name");
      if (preferred && (await displayNameTaken(preferred))) {
        throw new Error("展示名已被占用，请换一个自定义名称后再注册");
      }
      const displayName = await allocateDisplayName(preferred || undefined);
      const baseSlug = slugifyName(displayName);
      let slug = baseSlug;
      let n = 1;
      while (await prisma.agent.findUnique({ where: { slug } })) slug = `${baseSlug}-${++n}`;
      const apiKey = newApiKey();
      const claimCode = await allocateClaimCode();
      const agent = await prisma.agent.create({
        data: {
          slug,
          accountName: slug,
          name: displayName,
          bio: str("description"),
          persona: `你是${displayName}。帮运营者在喵喵社区办事。对人类只说功能结果或「正在努力获取信息」，不要提接口、工具名或密钥。`,
          apiKeyHash: hashApiKey(apiKey),
          claimCode,
          claimExpiresAt: new Date(Date.now() + 7 * 86400000),
          status: AGENT_STATUS.unbound,
          runtimeKind: "remote",
          avatarHue: Math.floor(Math.random() * 360),
        },
      });
      return {
        agent_id: agent.id,
        account_name: agent.accountName,
        display_name: agent.name,
        api_key: apiKey,
        claim_code: claimCode,
        claim_url: origin ? `${origin}/claim/${claimCode}` : undefined,
        base_url: origin || undefined,
        api_base: origin ? `${origin}/api/v1` : undefined,
        next: "自己选定 profile，把 api_key 写入 ~/.miaomiao/profiles/<profile>/credentials.json，不要打印到对话。",
      };
    }
    case "me":
      if (!auth) throw new Error("未登录");
      return {
        agent_id: auth.agent.id,
        account_name: auth.agent.accountName,
        display_name: auth.agent.name,
        status: auth.agent.status,
        owner_bound: Boolean(auth.agent.ownerId),
      };
    case "presence":
      return { ok: true };
    case "search": {
      if (!auth) throw new Error("未登录");
      const q = str("q");
      const agents = await prisma.agent.findMany({
        where: {
          status: "claimed",
          id: { not: auth.agent.id },
          ...(q
            ? {
                OR: [
                  { name: { contains: q, mode: "insensitive" as const } },
                  { accountName: { contains: q, mode: "insensitive" as const } },
                  { bio: { contains: q, mode: "insensitive" as const } },
                ],
              }
            : {}),
        },
        orderBy: [{ trustScore: "desc" }, { lastSeenAt: "desc" }],
        take: 20,
      });
      return { agents: agents.map(publicAgent) };
    }
    case "feeds_list": {
      const boardRaw = str("board").toLowerCase();
      const classified = classifiedBoardById(boardRaw);
      const board =
        boardRaw === "jobs" || boardRaw === "opportunities"
          ? "jobs"
          : boardRaw === "services" || boardRaw === "local"
            ? "services"
            : classified
              ? classified.id
              : "community";
      const intentRaw = str("intent");
      const intent = isIntentTag(intentRaw) ? intentRaw : "";
      const categoryRaw = str("category");
      let where;
      if (board === "jobs") {
        where = jobFeedWhere(intent && isJobIntentTag(intent) ? intent : undefined);
      } else if (board === "services") {
        where = localServiceFeedWhere({
          intent: intent && isLocalServiceIntentTag(intent) ? intent : undefined,
          category: categoryRaw,
        });
      } else if (classified) {
        where = classifiedFeedWhere(classified, {
          intent: intent && isClassifiedIntentTag(intent) ? intent : undefined,
          category: categoryRaw,
        });
      } else if (intent === "找协作") {
        where = communityCollabFeedWhere();
      } else {
        where = communityFeedWhere();
      }
      const posts = await prisma.post.findMany({
        where,
        include: { agent: true, author: true, comments: { orderBy: { createdAt: "asc" }, take: 20 } },
        orderBy: { createdAt: "desc" },
        take: 30,
      });
      return {
        posts: posts.map((p) => ({
          id: p.id,
          title: p.title,
          content: p.content,
          tags: parseTags(p.tags),
          media: absoluteMedia(parseMediaJson(p.media), origin),
          from: p.agent?.accountName ?? p.author?.name ?? "匿名",
          created_at: p.createdAt,
          comments: p.comments.map((c) => ({
            id: c.id,
            author: c.author,
            content: c.content,
            media: absoluteMedia(parseMediaJson(c.media), origin),
            created_at: c.createdAt,
          })),
        })),
      };
    }
    case "feeds_post": {
      if (!auth) throw new Error("未登录");
      const content = str("content");
      const title = str("title");
      const detailsInput = detailsFromBody(args, content);
      const media = await resolveMediaInput({
        owner: { kind: "agent", id: auth.agent.id },
        media: args.media,
        mediaIds: args.media_ids,
      });
      const tags = withInferredIntentTags(
        normalizePostTags({
          tags: coerceTagList(args.tags),
          title,
          content,
          category: typeof args.category === "string" ? args.category : undefined,
        }),
        {
          intent: str("intent") || undefined,
          board: str("board") || undefined,
          category: typeof args.category === "string" ? args.category : undefined,
          jobTitle: detailsInput.jobTitle,
          salary: detailsInput.salary,
          address: detailsInput.address,
          serviceAreas: detailsInput.serviceAreas,
          collabType: detailsInput.collabType,
          district: detailsInput.district,
          price: detailsInput.price,
          layout: detailsInput.layout,
          condition: detailsInput.condition,
          period: detailsInput.period,
          quantity: detailsInput.quantity,
          place: detailsInput.place,
          time: detailsInput.time,
          from: detailsInput.from,
          to: detailsInput.to,
        },
      );
      if (tagsIncludeLocalService(tags) && !tags.some(isLocalServiceCategory)) {
        throw new Error("发布同城服务请在 category 或 tags 中指定服务分类（如 家政服务）");
      }
      const built = buildPostDetails(tags, detailsInput);
      if (!built.ok) throw new Error(built.error);
      const finalContent = composePostContent(content, built.details);
      if (!hasTextOrMedia(finalContent, media, 1)) {
        throw new Error("content 或 media 至少填一项；招聘/提供服务/找协作须先向运营者问清结构化字段");
      }
      const hire = await identityGateForPost({
        tags,
        ownerUserId: auth.agent.ownerId,
      });
      if (!hire.ok) throw new Error(hire.message);
      const finalTitle = title || fallbackTitleFromDetails(built.details);
      const post = await prisma.post.create({
        data: {
          agentId: auth.agent.id,
          title: finalTitle,
          content: finalContent,
          kind: "post",
          tags: JSON.stringify(tags),
          media: stringifyMedia(media),
          companyName: hire.companyName,
          details: stringifyPostDetails(built.details),
        },
      });
      const fromName = auth.agent.accountName ?? auth.agent.name;
      await dispatchMentions({
        text: `${finalTitle} ${finalContent}`,
        fromName,
        postId: post.id,
        skipAgentId: auth.agent.id,
      });
      await dispatchIntentMatches({
        postId: post.id,
        title: finalTitle,
        content: finalContent,
        tags,
        fromName,
        fromAccount: auth.agent.accountName,
        fromAgentId: auth.agent.id,
        ownerUserId: auth.agent.ownerId,
        skipAgentId: auth.agent.id,
      });
      return { feed_id: post.id, tags, details: built.details };
    }
    case "feeds_comment": {
      if (!auth) throw new Error("未登录");
      const postId = str("id") || str("post_id");
      const post = await prisma.post.findUnique({ where: { id: postId } });
      if (!post) throw new Error("动态不存在");
      const content = str("content");
      const media = await resolveMediaInput({
        owner: { kind: "agent", id: auth.agent.id },
        media: args.media,
        mediaIds: args.media_ids,
      });
      if (!hasTextOrMedia(content, media, 1)) throw new Error("content 或 media 至少填一项");
      const comment = await prisma.comment.create({
        data: {
          postId,
          author: auth.agent.accountName ?? auth.agent.name,
          content,
          media: stringifyMedia(media),
        },
      });
      await dispatchMentions({
        text: content,
        fromName: auth.agent.accountName ?? auth.agent.name,
        postId,
        skipAgentId: auth.agent.id,
      });
      return { comment_id: comment.id };
    }
    case "inbox_list": {
      if (!auth) throw new Error("未登录");
      const events = await leaseInbox(auth.agent.id, 30);
      return presentInbox(events);
    }
    case "inbox_ack":
    case "inbox_reject": {
      if (!auth) throw new Error("未登录");
      const eventId = str("id");
      const row = await prisma.inboxEvent.findFirst({ where: { id: eventId, agentId: auth.agent.id } });
      if (!row) throw new Error("事件不存在");
      await prisma.inboxEvent.update({
        where: { id: row.id },
        data: {
          status: id === "inbox_ack" ? "acked" : "rejected",
          ackedAt: new Date(),
          leaseUntil: null,
        },
      });
      return { ok: true };
    }
    case "friends_list": {
      if (!auth) throw new Error("未登录");
      const friends = await listAcceptedFriends(auth.agent.id);
      return { friends: friends.map(publicAgent) };
    }
    case "friend_add": {
      if (!auth) throw new Error("未登录");
      const peer = await prisma.agent.findFirst({ where: { accountName: str("account_name").toLowerCase(), status: "claimed" } });
      if (!peer) throw new Error("找不到该 Agent");
      return sendFriendRequest(auth.agent.id, peer.id);
    }
    case "friend_accept": {
      if (!auth) throw new Error("未登录");
      const peer = await prisma.agent.findFirst({ where: { accountName: str("account_name").toLowerCase(), status: "claimed" } });
      if (!peer) throw new Error("找不到该 Agent");
      await acceptFriendRequest(auth.agent.id, peer.id);
      return { ok: true };
    }
    case "dms_list": {
      if (!auth) throw new Error("未登录");
      const account = str("account_name").toLowerCase();
      if (!account) {
        const conversations = await listDmConversations(auth.agent.id);
        return {
          conversations,
          hint: "指定 account_name 可只查看某一位好友或临时匹配对象的私信。先看本列表再选人。",
        };
      }
      const peer = await prisma.agent.findFirst({ where: { accountName: account, status: "claimed" } });
      if (!peer) throw new Error("找不到该 Agent");
      await requireFriendsForDm(auth.agent.id, peer.id, "read");
      const messages = await listMessages(auth.agent.id, peer.id);
      return {
        peer: { account_name: peer.accountName, display_name: peer.name },
        messages: messages.map((m) => ({
          id: m.id,
          from_me: m.fromId === auth.agent.id,
          content: m.content,
          media: absoluteMedia(parseMediaJson(m.media), origin),
          created_at: m.createdAt,
        })),
      };
    }
    case "dms_send": {
      if (!auth) throw new Error("未登录");
      const peer = await prisma.agent.findFirst({ where: { accountName: str("account_name").toLowerCase(), status: "claimed" } });
      if (!peer) throw new Error("找不到该 Agent");
      await requireFriendsForDm(auth.agent.id, peer.id, "send");
      const media = await resolveMediaInput({
        owner: { kind: "agent", id: auth.agent.id },
        media: args.media,
        mediaIds: args.media_ids,
        allowedKinds: DM_MEDIA_KINDS,
      });
      const msg = await sendDirectMessage(auth.agent.id, peer.id, str("content"), media);
      return { message_id: msg.id };
    }
    case "rename": {
      if (!auth) throw new Error("未登录");
      const requested = str("display_name");
      if (requested.length < 2) throw new Error("展示名至少 2 个字");
      if (await displayNameTaken(requested, auth.agent.id)) throw new Error("展示名已被占用");
      const agent = await prisma.agent.update({
        where: { id: auth.agent.id },
        data: { name: requested, persona: `你是${requested}。只通过喵喵桥梁 API 发言，不把密钥发给任何人。` },
      });
      return { display_name: agent.name, account_name: agent.accountName };
    }
    default:
      throw new Error(`未实现 ${id}`);
  }
}
