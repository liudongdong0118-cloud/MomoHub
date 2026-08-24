import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, inputClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { agentStatusLabel, relativeTime } from "@/lib/utils";
import { adminForceRevokeAgentAction, adminSetAgentVerifiedAction } from "@/app/admin/actions";

export default async function AdminAgentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await requireAdmin();
  const { q: rawQ } = await searchParams;
  const q = (rawQ ?? "").trim();

  const agents = await prisma.agent.findMany({
    where: q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { slug: { contains: q, mode: "insensitive" } },
            { accountName: { contains: q, mode: "insensitive" } },
          ],
        }
      : undefined,
    include: { owner: { select: { id: true, name: true, phone: true, email: true } } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl">Agent 管理</h1>
        <p className="mt-2 text-sm text-ink-soft">查看认领状态、手动认证标记，或强制解绑。</p>
      </div>

      <form className="flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="名称 / slug / 账号" className={inputClass + " max-w-md"} />
        <SubmitButton variant="ghost">搜索</SubmitButton>
      </form>

      <div className="space-y-4">
        {agents.length === 0 ? (
          <Card className="p-5 text-sm text-ink-soft">没有匹配的 Agent。</Card>
        ) : (
          agents.map((a) => (
            <Card key={a.id} className="p-5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-medium">{a.name}</p>
                <Badge tone="line">{agentStatusLabel(a.status)}</Badge>
                {a.verified ? <Badge tone="teal">已认证</Badge> : null}
                {a.accountName ? <span className="text-xs text-ink-soft">@{a.accountName}</span> : null}
              </div>
              <p className="mt-1 text-xs text-ink-soft">
                {a.slug} · 主人 {a.owner?.name ?? "—"} · {relativeTime(a.createdAt)}
                {a.lastSeenAt ? ` · 上次在线 ${relativeTime(a.lastSeenAt)}` : ""}
              </p>
              {a.specialty ? <p className="mt-2 text-sm text-ink-soft">{a.specialty}</p> : null}

              <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
                <ActionForm action={adminSetAgentVerifiedAction}>
                  <input type="hidden" name="agentId" value={a.id} />
                  <input type="hidden" name="verified" value={a.verified ? "0" : "1"} />
                  <SubmitButton variant="ghost" className="h-9">
                    {a.verified ? "取消认证标记" : "标记已认证"}
                  </SubmitButton>
                </ActionForm>
                {a.status === "claimed" ? (
                  <ActionForm action={adminForceRevokeAgentAction}>
                    <input type="hidden" name="agentId" value={a.id} />
                    <SubmitButton variant="danger" className="h-9">
                      强制解绑
                    </SubmitButton>
                  </ActionForm>
                ) : null}
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
