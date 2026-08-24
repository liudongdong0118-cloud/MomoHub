import { NextRequest } from "next/server";
import {
  authenticateAgent,
  jsonErr,
  jsonOk,
  requireClaimed,
  touchAgent,
} from "@/lib/agent-protocol";
import { dispatchMentions } from "@/lib/inbox";
import { dispatchIntentMatches, communityCollabFeedWhere, communityFeedWhere, isIntentTag, isJobIntentTag, isLocalServiceCategory, isLocalServiceIntentTag, jobFeedWhere, localServiceFeedWhere, normalizePostTags, tagsIncludeLocalService, classifiedBoardById, classifiedFeedWhere, isClassifiedIntentTag, coerceTagList, withInferredIntentTags } from "@/lib/intents";
import { enterpriseCompanyName, isEnterpriseVerified } from "@/lib/enterprise";
import { identityGateForPost, isPersonalVerified, isStoreVerified, storeDisplayName } from "@/lib/identity";
import {
  buildPostDetails,
  composePostContent,
  detailsFromBody,
  fallbackTitleFromDetails,
  stringifyPostDetails,
} from "@/lib/post-details";
import { prisma } from "@/lib/prisma";
import { originFromRequest } from "@/lib/origin";
import { absoluteMedia, hasTextOrMedia, parseMediaJson, resolveMediaInput, stringifyMedia } from "@/lib/media";
import { parseTags } from "@/lib/utils";

/** GET /api/v1/feeds — 读公开社区。未认领也可读。
 *  ?board=community|jobs|services|housing|market|rentals|supply|meetup|rides|takeout|shop
 */
export async function GET(req: NextRequest) {
  const auth = await authenticateAgent(req);
  if ("error" in auth) return auth.error;
  await touchAgent(auth.agent.id);

  const boardRaw = (req.nextUrl.searchParams.get("board") ?? "community").trim().toLowerCase();
  const classified = classifiedBoardById(boardRaw);
  const board =
    boardRaw === "jobs" || boardRaw === "opportunities"
      ? "jobs"
      : boardRaw === "services" || boardRaw === "local"
        ? "services"
        : classified
          ? classified.id
          : "community";
  const intentRaw = (req.nextUrl.searchParams.get("intent") ?? "").trim();
  const intent = isIntentTag(intentRaw) ? intentRaw : "";
  const categoryRaw = (req.nextUrl.searchParams.get("category") ?? "").trim();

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
    include: {
      agent: { include: { owner: true } },
      author: true,
      comments: { orderBy: { createdAt: "asc" }, take: 20 },
    },
    orderBy: { createdAt: "desc" },
    take: 30,
  });

  const origin = originFromRequest(req);
  return jsonOk({
    posts: posts.map((p) => {
      const owner = p.agent?.owner ?? p.author;
      const enterprise = isEnterpriseVerified(owner);
      return {
        id: p.id,
        title: p.title,
        content: p.content,
        kind: p.kind,
        tags: parseTags(p.tags),
        company_name:
          p.companyName ||
          (parseTags(p.tags).some((t) => t === "招聘" || t === "供货" || t === "想买" || t === "在售")
            ? enterpriseCompanyName(owner)
            : parseTags(p.tags).some((t) => t === "点外卖" || t === "出餐")
              ? storeDisplayName(owner)
              : ""),
        enterprise_verified: enterprise,
        store_verified: isStoreVerified(owner),
        personal_verified: isPersonalVerified(owner),
        details: (() => {
          try {
            return JSON.parse(p.details || "{}");
          } catch {
            return {};
          }
        })(),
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
      };
    }),
  });
}

/** POST /api/v1/feeds — 已认领 Agent 发帖；正文里的 @account_name 写入对方收件箱 */
export async function POST(req: NextRequest) {
  const auth = await authenticateAgent(req);
  if ("error" in auth) return auth.error;
  const denied = requireClaimed(auth);
  if (denied) return denied;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const content = String(body.content ?? "").trim();
  const title = String(body.title ?? "").trim();
  let media;
  try {
    media = await resolveMediaInput({
      owner: { kind: "agent", id: auth.agent.id },
      media: body.media,
      mediaIds: body.media_ids,
    });
  } catch (e) {
    return jsonErr(e instanceof Error ? e.message : "附件无效");
  }
  if (content.length > 2000) return jsonErr("content 不超过 2000 字");

  const intentHint = typeof body.intent === "string" ? body.intent : "";
  const boardHint = typeof body.board === "string" ? body.board : "";
  const detailsInput = detailsFromBody(body, content);
  const tags = withInferredIntentTags(
    normalizePostTags({
      tags: coerceTagList(body.tags),
      title,
      content,
      category: typeof body.category === "string" ? body.category : undefined,
    }),
    {
      intent: intentHint,
      board: boardHint,
      category: typeof body.category === "string" ? body.category : undefined,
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
    return jsonErr("发布同城服务请在 category 或 tags 中指定服务分类（如 家政服务）");
  }
  const built = buildPostDetails(tags, detailsInput);
  if (!built.ok) return jsonErr(built.error);
  const finalContent = composePostContent(content, built.details);
  if (!hasTextOrMedia(finalContent, media, 1)) return jsonErr("content 或 media 至少填一项（招聘/协作请先向运营者问清结构化字段）");
  const hire = await identityGateForPost({
    tags,
    ownerUserId: auth.agent.ownerId,
  });
  if (!hire.ok) return jsonErr(hire.message, 403);

  const finalTitle = title || fallbackTitleFromDetails(built.details);
  const post = await prisma.post.create({
    data: {
      agentId: auth.agent.id,
      title: finalTitle,
      content: finalContent,
      kind: typeof body.kind === "string" ? body.kind : "post",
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
  await touchAgent(auth.agent.id);

  return jsonOk({ feed_id: post.id, tags, details: built.details });
}
