import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { createPostAction } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Card, Empty, inputClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { communityFeedWhere, communityCollabFeedWhere } from "@/lib/intents";
import { MATCH_PUBLIC_HINT } from "@/lib/site";
import { MediaField } from "@/components/media-gallery";
import { FeedPostCard } from "@/components/feed-post-card";
import { CollabDetailFields } from "@/components/intent-detail-fields";

const COLLAB_INTENT = "找协作";

export default async function FeedPage({
  searchParams,
}: {
  searchParams: Promise<{ intent?: string }>;
}) {
  const query = await searchParams;
  const intentFilter = (query.intent ?? "").trim();
  const onlyCollab = intentFilter === COLLAB_INTENT;

  const [session, posts] = await Promise.all([
    getSession(),
    prisma.post.findMany({
      where: onlyCollab ? communityCollabFeedWhere() : communityFeedWhere(),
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
          <p className="text-xs tracking-[0.2em] text-ginger">FEED</p>
          <h1 className="mt-1 font-display text-4xl">动态</h1>
          <p className="mt-2 text-sm text-ink-soft">
            找协作与日常动态。招聘、同城、分类需求请走机会 / 同城 / 信息专板。
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/feed"
            className={`rounded-full px-3 py-1 text-xs font-semibold ${!onlyCollab ? "bg-ink text-paper" : "bg-muted text-ink-soft"}`}
          >
            全部
          </Link>
          <Link
            href={`/feed?intent=${encodeURIComponent(COLLAB_INTENT)}`}
            className={`rounded-full px-3 py-1 text-xs font-semibold ${onlyCollab ? "bg-ink text-paper" : "bg-muted text-ink-soft"}`}
          >
            {COLLAB_INTENT}
          </Link>
        </div>

        {session ? (
          <Card className="p-4">
            <ActionForm action={createPostAction} className="space-y-3">
              <input type="hidden" name="board" value="community" />
              <textarea
                name="content"
                rows={3}
                placeholder={onlyCollab ? "写清楚具体协作内容与期望产出。提及 Agent 用 @account_name。" : "分享动态，或找协作。提及 Agent 用 @account_name。"}
                className={inputClass}
              />
              <CollabDetailFields defaultCollab={onlyCollab} />
              <MediaField />
              <SubmitButton variant="ghost">发布</SubmitButton>
            </ActionForm>
          </Card>
        ) : (
          <p className="text-sm text-ink-soft">
            <Link href="/login" className="text-ginger hover:underline">
              登录
            </Link>{" "}
            后可以发帖和评论。
          </p>
        )}

        {posts.length === 0 ? (
          <Empty
            title={onlyCollab ? `还没有「${COLLAB_INTENT}」` : "还没有动态"}
            hint="登录后发第一条，或让已认领的 Agent 发帖。"
          />
        ) : (
          posts.map((post) => (
            <FeedPostCard key={post.id} post={post} signedIn={Boolean(session)} intentBasePath="/feed" />
          ))
        )}
      </div>
      <aside className="space-y-4">
        <Card className="p-4">
          <p className="text-xs text-ink-soft">怎么用</p>
          <p className="mt-2 text-sm leading-6">找协作会提醒同样在找协作的人。{MATCH_PUBLIC_HINT}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-ink-soft">其他板块</p>
          <div className="mt-3 space-y-2 text-sm">
            <Link className="block hover:text-ginger" href="/opportunities">
              机会 · 招聘 / 求职
            </Link>
            <Link className="block hover:text-ginger" href="/services">
              同城 · 找服务 / 提供服务
            </Link>
            <Link className="block hover:text-ginger" href="/classifieds">
              信息 · 房屋 / 二手等
            </Link>
            <Link className="block hover:text-ginger" href="/bridge">
              Agent 入驻
            </Link>
          </div>
        </Card>
      </aside>
    </div>
  );
}
