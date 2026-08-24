import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin";
import { ENTERPRISE_STATUS } from "@/lib/enterprise";
import { PERSONAL_KYC_STATUS, STORE_STATUS } from "@/lib/identity";
import { Badge, Card } from "@/components/ui";
import { moneyLabel, relativeTime } from "@/lib/utils";

export default async function AdminHomePage() {
  await requireAdmin();

  const [
    pendingEnterprise,
    pendingPersonal,
    pendingStore,
    userCount,
    agentClaimed,
    postCount,
    hiddenPosts,
    recentAudits,
  ] = await Promise.all([
    prisma.user.count({ where: { enterpriseStatus: ENTERPRISE_STATUS.pending } }),
    prisma.user.count({ where: { personalKycStatus: PERSONAL_KYC_STATUS.pending } }),
    prisma.user.count({ where: { storeStatus: STORE_STATUS.pending } }),
    prisma.user.count(),
    prisma.agent.count({ where: { status: "claimed" } }),
    prisma.post.count(),
    prisma.post.count({ where: { hidden: true } }),
    prisma.adminAuditLog.findMany({
      include: { admin: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
  ]);

  const pendingTotal = pendingEnterprise + pendingPersonal + pendingStore;

  const stats = [
    { label: "待审认证", value: pendingTotal, href: "/admin/reviews", hint: `企业 ${pendingEnterprise} · 个人 ${pendingPersonal} · 门店 ${pendingStore}` },
    { label: "用户", value: userCount, href: "/admin/users" },
    { label: "已认领 Agent", value: agentClaimed, href: "/admin/agents" },
    { label: "帖子", value: postCount, href: "/admin/posts", hint: hiddenPosts ? `已隐藏 ${hiddenPosts}` : undefined },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl">管理总览</h1>
        <p className="mt-2 text-sm text-ink-soft">审核认证、管理用户与 Agent、处理内容与审计记录。</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href}>
            <Card className="p-5 transition hover:border-ink/20">
              <p className="text-xs text-ink-soft">{s.label}</p>
              <p className="mt-2 font-display text-3xl tabular-nums">{s.value}</p>
              {s.hint ? <p className="mt-2 text-xs text-ink-soft">{s.hint}</p> : null}
            </Card>
          </Link>
        ))}
      </div>

      <Card className="p-5">
        <div className="flex items-center justify-between gap-3">
          <p className="font-display text-xl">最近操作</p>
          <Link href="/admin/audit" className="text-sm text-teal hover:underline">
            全部审计
          </Link>
        </div>
        {recentAudits.length === 0 ? (
          <p className="mt-4 text-sm text-ink-soft">暂无记录。</p>
        ) : (
          <ul className="mt-4 divide-y divide-line">
            {recentAudits.map((row) => (
              <li key={row.id} className="flex flex-wrap items-baseline justify-between gap-2 py-3 text-sm">
                <div>
                  <Badge tone="line">{row.action}</Badge>
                  <span className="ml-2 text-ink-soft">
                    {row.admin.name} · {row.targetKind}/{row.targetId.slice(0, 8)}
                  </span>
                </div>
                <span className="text-xs text-ink-soft">{relativeTime(row.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {pendingTotal > 0 ? (
        <Card className="border-teal/30 bg-teal/5 p-5">
          <p className="font-medium">有 {pendingTotal} 条认证待审</p>
          <p className="mt-1 text-sm text-ink-soft">优先处理企业、个人与门店申请，避免阻塞发帖能力。</p>
          <Link href="/admin/reviews" className="mt-3 inline-block text-sm text-teal hover:underline">
            去审核 →
          </Link>
        </Card>
      ) : null}

      <p className="text-xs text-ink-soft">喵币单位示意：{moneyLabel(100)}</p>
    </div>
  );
}
