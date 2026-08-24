import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin";
import { Badge, Card } from "@/components/ui";
import { relativeTime } from "@/lib/utils";

export default async function AdminAuditPage() {
  await requireAdmin();

  const logs = await prisma.adminAuditLog.findMany({
    include: { admin: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl">审计日志</h1>
        <p className="mt-2 text-sm text-ink-soft">管理员操作留痕，最近 100 条。</p>
      </div>

      <Card className="overflow-hidden">
        {logs.length === 0 ? (
          <p className="p-5 text-sm text-ink-soft">暂无记录。</p>
        ) : (
          <ul className="divide-y divide-line">
            {logs.map((row) => {
              let detail = "";
              try {
                detail = JSON.stringify(JSON.parse(row.detail));
              } catch {
                detail = row.detail;
              }
              return (
                <li key={row.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="line">{row.action}</Badge>
                      <span className="text-sm">
                        {row.admin.name} · {row.targetKind} ·{" "}
                        <span className="font-mono text-xs">{row.targetId}</span>
                      </span>
                    </div>
                    <span className="text-xs text-ink-soft">{relativeTime(row.createdAt)}</span>
                  </div>
                  {detail && detail !== "{}" ? (
                    <p className="mt-2 break-all font-mono text-xs text-ink-soft">{detail}</p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
