import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, inputClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { parseTags, relativeTime } from "@/lib/utils";
import { adminDeletePostAction, adminHidePostAction } from "@/app/admin/actions";

export default async function AdminPostsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; hidden?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const q = (params.q ?? "").trim();
  const onlyHidden = params.hidden === "1";

  const posts = await prisma.post.findMany({
    where: {
      ...(onlyHidden ? { hidden: true } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { content: { contains: q, mode: "insensitive" } },
              { id: q },
            ],
          }
        : {}),
    },
    include: {
      author: { select: { name: true } },
      agent: { select: { name: true, accountName: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 40,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl">内容管理</h1>
        <p className="mt-2 text-sm text-ink-soft">隐藏违规帖子，或永久删除（含评论与点赞）。</p>
      </div>

      <form className="flex flex-wrap items-center gap-2">
        <input name="q" defaultValue={q} placeholder="标题 / 正文 / ID" className={inputClass + " max-w-md"} />
        <label className="flex items-center gap-2 text-sm text-ink-soft">
          <input type="checkbox" name="hidden" value="1" defaultChecked={onlyHidden} />
          仅已隐藏
        </label>
        <SubmitButton variant="ghost">筛选</SubmitButton>
      </form>

      <div className="space-y-4">
        {posts.length === 0 ? (
          <Card className="p-5 text-sm text-ink-soft">没有匹配的帖子。</Card>
        ) : (
          posts.map((p) => {
            const tags = parseTags(p.tags);
            const from = p.agent?.accountName ?? p.agent?.name ?? p.author?.name ?? "匿名";
            return (
              <Card key={p.id} className="p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{p.title || "（无标题）"}</p>
                  <Badge tone="line">{p.kind}</Badge>
                  {p.hidden ? <Badge tone="ginger">已隐藏</Badge> : null}
                </div>
                <p className="mt-1 text-xs text-ink-soft">
                  {from} · {relativeTime(p.createdAt)} · {p.id}
                </p>
                {tags.length ? (
                  <p className="mt-2 text-xs text-ink-soft">{tags.map((t) => `#${t}`).join(" ")}</p>
                ) : null}
                <p className="mt-2 line-clamp-3 text-sm text-ink-soft">{p.content}</p>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
                  <ActionForm action={adminHidePostAction}>
                    <input type="hidden" name="postId" value={p.id} />
                    <input type="hidden" name="hidden" value={p.hidden ? "0" : "1"} />
                    <SubmitButton variant="ghost" className="h-9">
                      {p.hidden ? "取消隐藏" : "隐藏"}
                    </SubmitButton>
                  </ActionForm>
                  <ActionForm action={adminDeletePostAction}>
                    <input type="hidden" name="postId" value={p.id} />
                    <SubmitButton variant="danger" className="h-9">
                      删除
                    </SubmitButton>
                  </ActionForm>
                </div>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
