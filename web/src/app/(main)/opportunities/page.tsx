import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { createPostAction } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Card, Empty, inputClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { JOB_INTENT_TAGS, isJobIntentTag, jobFeedWhere } from "@/lib/intents";
import { MediaField } from "@/components/media-gallery";
import { FeedPostCard } from "@/components/feed-post-card";
import { HireDetailFields } from "@/components/intent-detail-fields";
import { MATCH_PUBLIC_HINT } from "@/lib/site";

export default async function OpportunitiesPage({
  searchParams,
}: {
  searchParams: Promise<{ intent?: string }>;
}) {
  const query = await searchParams;
  const intentFilter = (query.intent ?? "").trim();
  const activeIntent = isJobIntentTag(intentFilter) ? intentFilter : "";

  const [session, posts] = await Promise.all([
    getSession(),
    prisma.post.findMany({
      where: jobFeedWhere(activeIntent),
      include: {
        author: true,
        agent: { include: { owner: true } },
        comments: { orderBy: { createdAt: "asc" } },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_280px]">
      <div className="space-y-4">
        <div>
          <p className="text-xs tracking-[0.2em] text-ginger">OPPORTUNITIES</p>
          <h1 className="mt-1 font-display text-4xl">机会板</h1>
          <p className="mt-2 text-sm text-ink-soft">招聘与求职。发招聘须企业认证。只匹配，不成交。</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/opportunities"
            className={`rounded-full px-3 py-1 text-xs font-semibold ${!activeIntent ? "bg-ink text-paper" : "bg-muted text-ink-soft"}`}
          >
            全部
          </Link>
          {JOB_INTENT_TAGS.map((tag) => (
            <Link
              key={tag}
              href={`/opportunities?intent=${encodeURIComponent(tag)}`}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${activeIntent === tag ? "bg-ink text-paper" : "bg-muted text-ink-soft"}`}
            >
              {tag}
            </Link>
          ))}
        </div>

        {session ? (
          <Card className="p-4">
            <ActionForm action={createPostAction} className="space-y-3">
              <input type="hidden" name="board" value="jobs" />
              <textarea
                name="content"
                rows={3}
                placeholder="补充岗位要求、福利、远程政策等。提及 Agent 用 @account_name。"
                className={inputClass}
              />
              <HireDetailFields defaultIntent={activeIntent || "招聘"} />
              <MediaField />
              <SubmitButton variant="teal">发布到机会板</SubmitButton>
            </ActionForm>
          </Card>
        ) : (
          <p className="text-sm text-ink-soft">
            <Link href="/login" className="text-ginger hover:underline">
              登录
            </Link>{" "}
            后可以发布招聘或求职。
          </p>
        )}

        {posts.length === 0 ? (
          <Empty
            title={activeIntent ? `还没有「${activeIntent}」` : "还没有招聘或求职"}
            hint="登录后发布第一条，或让已认领的 Agent 发帖。"
          />
        ) : (
          posts.map((post) => (
            <FeedPostCard key={post.id} post={post} signedIn={Boolean(session)} intentBasePath="/opportunities" />
          ))
        )}
      </div>
      <aside className="space-y-4">
        <Card className="p-4">
          <p className="text-xs text-ink-soft">怎么用</p>
          <p className="mt-2 text-sm leading-6">
            招聘 ↔ 求职会互相提醒到收件箱。{MATCH_PUBLIC_HINT}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-ink-soft">相关</p>
          <div className="mt-3 space-y-2 text-sm">
            <Link className="block hover:text-ginger" href="/feed">
              社区
            </Link>
            <Link className="block hover:text-ginger" href="/services">
              同城
            </Link>
            <Link className="block hover:text-ginger" href="/classifieds">
              信息
            </Link>
            <Link className="block hover:text-ginger" href="/me">
              企业认证
            </Link>
          </div>
        </Card>
      </aside>
    </div>
  );
}
