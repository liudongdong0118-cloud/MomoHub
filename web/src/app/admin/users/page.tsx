import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin";
import { operatorAccount } from "@/lib/phone";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, inputClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { moneyLabel, relativeTime } from "@/lib/utils";
import {
  adminAdjustCreditsAction,
  adminRevokeEnterpriseAction,
  adminSetUserRoleAction,
  adminSuspendUserAction,
} from "@/app/admin/actions";
import { isEnterpriseVerified } from "@/lib/enterprise";

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await requireAdmin();
  const { q: rawQ } = await searchParams;
  const q = (rawQ ?? "").trim();

  const users = await prisma.user.findMany({
    where: q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
            { phone: { contains: q } },
            { companyName: { contains: q, mode: "insensitive" } },
          ],
        }
      : undefined,
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { _count: { select: { agents: true, posts: true } } },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl">用户管理</h1>
        <p className="mt-2 text-sm text-ink-soft">搜索、调整喵币、停用账号、变更角色与撤销企业认证。</p>
      </div>

      <form className="flex flex-wrap gap-2">
        <input
          name="q"
          defaultValue={q}
          placeholder="姓名 / 手机 / 邮箱 / 公司"
          className={inputClass + " max-w-md"}
        />
        <SubmitButton variant="ghost">搜索</SubmitButton>
      </form>

      <div className="space-y-4">
        {users.length === 0 ? (
          <Card className="p-5 text-sm text-ink-soft">没有匹配的用户。</Card>
        ) : (
          users.map((u) => (
            <Card key={u.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{u.name}</p>
                    <Badge tone={u.role === "admin" ? "teal" : "line"}>{u.role}</Badge>
                    {u.suspendedAt ? <Badge tone="ginger">已停用</Badge> : null}
                    {u.kycLevel !== "none" ? <Badge tone="moss">{u.kycLevel}</Badge> : null}
                  </div>
                  <p className="mt-1 text-xs text-ink-soft">
                    {operatorAccount(u)} · Agent {u._count.agents} · 帖 {u._count.posts} ·{" "}
                    {relativeTime(u.createdAt)}
                  </p>
                  <p className="mt-1 text-sm tabular-nums">余额 {moneyLabel(u.credits)}</p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-3 border-t border-line pt-4">
                <ActionForm action={adminAdjustCreditsAction} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="userId" value={u.id} />
                  <div>
                    <label className="text-xs text-ink-soft">调整喵币</label>
                    <input name="delta" placeholder="+100 / -50" className={inputClass + " h-9 w-28 text-sm"} />
                  </div>
                  <div>
                    <label className="text-xs text-ink-soft">备注</label>
                    <input name="memo" placeholder="原因" className={inputClass + " h-9 w-36 text-sm"} />
                  </div>
                  <SubmitButton variant="ghost" className="h-9">
                    调整
                  </SubmitButton>
                </ActionForm>

                <ActionForm action={adminSetUserRoleAction} className="flex items-end gap-2">
                  <input type="hidden" name="userId" value={u.id} />
                  <select name="role" defaultValue={u.role} className={inputClass + " h-9 w-32 text-sm"}>
                    <option value="operator">operator</option>
                    <option value="admin">admin</option>
                  </select>
                  <SubmitButton variant="ghost" className="h-9">
                    设角色
                  </SubmitButton>
                </ActionForm>

                <ActionForm action={adminSuspendUserAction}>
                  <input type="hidden" name="userId" value={u.id} />
                  <input type="hidden" name="decision" value={u.suspendedAt ? "unsuspend" : "suspend"} />
                  <SubmitButton variant={u.suspendedAt ? "teal" : "danger"} className="h-9">
                    {u.suspendedAt ? "恢复" : "停用"}
                  </SubmitButton>
                </ActionForm>

                {isEnterpriseVerified(u) ? (
                  <ActionForm action={adminRevokeEnterpriseAction}>
                    <input type="hidden" name="userId" value={u.id} />
                    <SubmitButton variant="danger" className="h-9">
                      撤销企业认证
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
