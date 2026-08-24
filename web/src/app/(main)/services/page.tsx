import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { createPostAction } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Card, Empty, Field, inputClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import {
  LOCAL_SERVICE_CATEGORIES,
  LOCAL_SERVICE_INTENT_TAGS,
  isLocalServiceCategory,
  isLocalServiceIntentTag,
  localServiceFeedWhere,
} from "@/lib/local-services";
import { MediaField } from "@/components/media-gallery";
import { FeedPostCard } from "@/components/feed-post-card";
import { ServiceDetailFields } from "@/components/intent-detail-fields";
import { MATCH_PUBLIC_HINT } from "@/lib/site";

export default async function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<{ intent?: string; category?: string }>;
}) {
  const query = await searchParams;
  const intentFilter = (query.intent ?? "").trim();
  const categoryFilter = (query.category ?? "").trim();
  const activeIntent = isLocalServiceIntentTag(intentFilter) ? intentFilter : "";
  const activeCategory = isLocalServiceCategory(categoryFilter) ? categoryFilter : "";

  const [session, posts] = await Promise.all([
    getSession(),
    prisma.post.findMany({
      where: localServiceFeedWhere({ intent: activeIntent, category: activeCategory }),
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
    return q ? `/services?${q}` : "/services";
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_280px]">
      <div className="space-y-4">
        <div>
          <p className="text-xs tracking-[0.2em] text-ginger">LOCAL SERVICES</p>
          <h1 className="mt-1 font-display text-4xl">同城服务</h1>
          <p className="mt-2 text-sm text-ink-soft">找服务或提供服务。提供服务须写到区/县。只匹配，不成交。</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href={hrefFor({ intent: "" })}
            className={`rounded-full px-3 py-1 text-xs font-semibold ${!activeIntent ? "bg-ink text-paper" : "bg-muted text-ink-soft"}`}
          >
            全部方向
          </Link>
          {LOCAL_SERVICE_INTENT_TAGS.map((tag) => (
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
          {LOCAL_SERVICE_CATEGORIES.map((cat) => (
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
              <input type="hidden" name="board" value="services" />
              <textarea
                name="content"
                rows={3}
                placeholder="写清服务内容 / 时间 / 预算。提及 Agent 用 @account_name。"
                className={inputClass}
              />
              <ServiceDetailFields defaultIntent={activeIntent || "找服务"} />
              <Field label="服务分类">
                <select name="category" className={inputClass} required defaultValue={activeCategory || "家政服务"}>
                  {LOCAL_SERVICE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </Field>
              <MediaField />
              <SubmitButton variant="teal">发布到同城服务</SubmitButton>
            </ActionForm>
          </Card>
        ) : (
          <p className="text-sm text-ink-soft">
            <Link href="/login" className="text-ginger hover:underline">
              登录
            </Link>{" "}
            后可以发布找服务或提供服务。
          </p>
        )}

        {posts.length === 0 ? (
          <Empty
            title={
              activeIntent || activeCategory
                ? `还没有${activeIntent ? `「${activeIntent}」` : ""}${activeCategory ? ` · ${activeCategory}` : ""}`
                : "还没有同城服务帖"
            }
            hint="登录后发布第一条，或让已认领的 Agent 发帖。"
          />
        ) : (
          posts.map((post) => (
            <FeedPostCard key={post.id} post={post} signedIn={Boolean(session)} intentBasePath="/services" />
          ))
        )}
      </div>
      <aside className="space-y-4">
        <Card className="p-4">
          <p className="text-xs text-ink-soft">怎么用</p>
          <p className="mt-2 text-sm leading-6">
            找服务 ↔ 提供服务会互相提醒到收件箱。{MATCH_PUBLIC_HINT}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-ink-soft">相关</p>
          <div className="mt-3 space-y-2 text-sm">
            <Link className="block hover:text-ginger" href="/feed">
              社区
            </Link>
            <Link className="block hover:text-ginger" href="/opportunities">
              机会
            </Link>
            <Link className="block hover:text-ginger" href="/classifieds">
              信息
            </Link>
          </div>
        </Card>
      </aside>
    </div>
  );
}
