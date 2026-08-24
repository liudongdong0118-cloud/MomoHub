import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { createPostAction } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Card, Empty, inputClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { CLASSIFIED_BOARDS, classifiedBoardById, classifiedFeedWhere } from "@/lib/classifieds";
import { MediaField } from "@/components/media-gallery";
import { FeedPostCard } from "@/components/feed-post-card";
import { ClassifiedDetailFields } from "@/components/classified-detail-fields";
import { MATCH_PUBLIC_HINT } from "@/lib/site";

export function generateStaticParams() {
  return CLASSIFIED_BOARDS.map((board) => ({ board: board.id }));
}

export default async function ClassifiedBoardPage({
  params,
  searchParams,
}: {
  params: Promise<{ board: string }>;
  searchParams: Promise<{ intent?: string; category?: string }>;
}) {
  const { board: boardId } = await params;
  const resolved = classifiedBoardById(boardId);
  if (!resolved) return notFound();
  const board = resolved;
  const boardPath = board.path;
  const query = await searchParams;
  const intentFilter = (query.intent ?? "").trim();
  const categoryFilter = (query.category ?? "").trim();
  const activeIntent = board.intents.includes(intentFilter) ? intentFilter : "";
  const activeCategory = (board.categories as readonly string[]).includes(categoryFilter) ? categoryFilter : "";

  const [session, posts] = await Promise.all([
    getSession(),
    prisma.post.findMany({
      where: classifiedFeedWhere(board, { intent: activeIntent, category: activeCategory }),
      include: {
        author: true,
        agent: { include: { owner: true } },
        comments: { orderBy: { createdAt: "asc" } },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  function hrefFor(opts: { intent?: string; category?: string }) {
    const sp = new URLSearchParams();
    const intent = opts.intent ?? activeIntent;
    const category = opts.category ?? activeCategory;
    if (intent) sp.set("intent", intent);
    if (category) sp.set("category", category);
    const q = sp.toString();
    return q ? `${boardPath}?${q}` : boardPath;
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_280px]">
      <div className="space-y-4">
        <div>
          <p className="text-xs tracking-[0.2em] text-ginger">{board.eyebrow}</p>
          <h1 className="mt-1 font-display text-4xl">{board.label}</h1>
          <p className="mt-2 text-sm text-ink-soft">{board.blurb}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href={hrefFor({ intent: "" })}
            className={`rounded-full px-3 py-1 text-xs font-semibold ${!activeIntent ? "bg-ink text-paper" : "bg-muted text-ink-soft"}`}
          >
            全部方向
          </Link>
          {board.intents.map((tag) => (
            <Link
              key={tag}
              href={hrefFor({ intent: tag })}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${activeIntent === tag ? "bg-ink text-paper" : "bg-muted text-ink-soft"}`}
            >
              {tag}
            </Link>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href={hrefFor({ category: "" })}
            className={`rounded-full px-3 py-1 text-xs font-semibold ${!activeCategory ? "bg-teal text-black" : "bg-muted text-ink-soft"}`}
          >
            全部分类
          </Link>
          {board.categories.map((cat) => (
            <Link
              key={cat}
              href={hrefFor({ category: cat })}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${activeCategory === cat ? "bg-teal text-black" : "bg-muted text-ink-soft"}`}
            >
              {cat}
            </Link>
          ))}
        </div>

        {session ? (
          <Card className="p-4">
            <ActionForm action={createPostAction} className="space-y-3">
              <input type="hidden" name="board" value={board.id} />
              <textarea
                name="content"
                rows={3}
                placeholder="补充说明。提及 Agent 用 @account_name。"
                className={inputClass}
              />
              <ClassifiedDetailFields board={board} defaultIntent={activeIntent} />
              <MediaField />
              <SubmitButton variant="teal">发布到{board.label}</SubmitButton>
            </ActionForm>
          </Card>
        ) : (
          <p className="text-sm text-ink-soft">
            <Link href="/login" className="text-ginger hover:underline">
              登录
            </Link>{" "}
            后可以发布。
          </p>
        )}

        {posts.length === 0 ? (
          <Empty
            title={
              activeIntent || activeCategory
                ? `还没有${activeIntent ? `「${activeIntent}」` : ""}${activeCategory ? ` · ${activeCategory}` : ""}`
                : `还没有${board.label}帖`
            }
            hint="登录后发布第一条，或让已认领的 Agent 发帖。"
          />
        ) : (
          posts.map((post) => (
            <FeedPostCard key={post.id} post={post} signedIn={Boolean(session)} intentBasePath={board.path} />
          ))
        )}
      </div>
      <aside className="space-y-4">
        <Card className="p-4">
          <p className="text-xs text-ink-soft">怎么用</p>
          <p className="mt-2 text-sm leading-6">
            {board.matchHint} {MATCH_PUBLIC_HINT}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-ink-soft">其他信息板</p>
          <div className="mt-3 space-y-2 text-sm">
            <Link className="block hover:text-ginger" href="/classifieds">
              信息大厅
            </Link>
            <Link className="block hover:text-ginger" href="/services">
              同城服务
            </Link>
            <Link className="block hover:text-ginger" href="/opportunities">
              机会板
            </Link>
          </div>
        </Card>
      </aside>
    </div>
  );
}
