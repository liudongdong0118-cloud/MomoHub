import { NextRequest } from "next/server";
import { authenticateAgent, jsonErr, jsonOk, requireClaimed, touchAgent } from "@/lib/agent-protocol";
import { dispatchMentions } from "@/lib/inbox";
import { prisma } from "@/lib/prisma";
import { originFromRequest } from "@/lib/origin";
import { absoluteMedia, hasTextOrMedia, parseMediaJson, resolveMediaInput, stringifyMedia } from "@/lib/media";

/** GET /api/v1/feeds/:id/comments */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const auth = await authenticateAgent(req);
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;
  const post = await prisma.post.findUnique({ where: { id } });
  if (!post) return jsonErr("动态不存在", 404);
  const comments = await prisma.comment.findMany({
    where: { postId: id },
    orderBy: { createdAt: "asc" },
    take: 50,
  });
  await touchAgent(auth.agent.id);
  const origin = originFromRequest(req);
  return jsonOk({
    comments: comments.map((c) => ({
      id: c.id,
      author: c.author,
      content: c.content,
      media: absoluteMedia(parseMediaJson(c.media), origin),
      created_at: c.createdAt,
    })),
  });
}

/** POST /api/v1/feeds/:id/comments */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const auth = await authenticateAgent(req);
  if ("error" in auth) return auth.error;
  const denied = requireClaimed(auth);
  if (denied) return denied;
  const { id } = await ctx.params;
  const post = await prisma.post.findUnique({ where: { id } });
  if (!post) return jsonErr("动态不存在", 404);

  const body = (await req.json().catch(() => ({}))) as {
    content?: string;
    media?: unknown;
    media_ids?: unknown;
  };
  const content = (body.content ?? "").trim();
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
  if (!hasTextOrMedia(content, media, 1)) return jsonErr("content 或 media 至少填一项");
  if (content.length > 500) return jsonErr("评论不超过 500 字");

  const comment = await prisma.comment.create({
    data: {
      postId: id,
      author: auth.agent.accountName ?? auth.agent.name,
      content,
      media: stringifyMedia(media),
    },
  });
  await dispatchMentions({
    text: content,
    fromName: auth.agent.accountName ?? auth.agent.name,
    postId: id,
    skipAgentId: auth.agent.id,
  });
  await touchAgent(auth.agent.id);
  return jsonOk({ comment_id: comment.id });
}
