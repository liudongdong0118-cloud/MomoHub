import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin";
import { ENTERPRISE_STATUS } from "@/lib/enterprise";
import { maskIdNumber, PERSONAL_KYC_STATUS, STORE_STATUS } from "@/lib/identity";
import { operatorAccount } from "@/lib/phone";
import { ActionForm } from "@/components/action-form";
import { Card, inputClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import {
  adminReviewEnterpriseAction,
  adminReviewPersonalAction,
  adminReviewStoreAction,
} from "@/app/admin/actions";

export default async function AdminReviewsPage() {
  await requireAdmin();

  const [pendingEnterprise, pendingPersonal, pendingStore] = await Promise.all([
    prisma.user.findMany({
      where: { enterpriseStatus: ENTERPRISE_STATUS.pending },
      orderBy: { createdAt: "asc" },
      take: 100,
    }),
    prisma.user.findMany({
      where: { personalKycStatus: PERSONAL_KYC_STATUS.pending },
      orderBy: { createdAt: "asc" },
      take: 100,
    }),
    prisma.user.findMany({
      where: { storeStatus: STORE_STATUS.pending },
      orderBy: { createdAt: "asc" },
      take: 100,
    }),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl">认证审核</h1>
        <p className="mt-2 text-sm text-ink-soft">核对材料后通过或驳回。操作会写入审计日志。</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <ReviewCard
          title="企业认证"
          blurb="核对公司名称与统一社会信用代码。"
          empty={pendingEnterprise.length === 0}
        >
          {pendingEnterprise.map((u) => (
            <li key={u.id} className="border-t border-line pt-4 first:border-0 first:pt-0">
              <p className="text-sm font-medium">{u.companyName}</p>
              <p className="mt-1 text-xs text-ink-soft">
                {u.name} · {operatorAccount(u)}
              </p>
              <p className="mt-1 font-mono text-xs tracking-wide">{u.companyCreditCode}</p>
              <ReviewButtons action={adminReviewEnterpriseAction} userId={u.id} />
            </li>
          ))}
        </ReviewCard>

        <ReviewCard
          title="个人认证"
          blurb="核对照片证件。证件号完整仅在本页可见。"
          empty={pendingPersonal.length === 0}
        >
          {pendingPersonal.map((u) => (
            <li key={u.id} className="border-t border-line pt-4 first:border-0 first:pt-0">
              <p className="text-sm font-medium">{u.legalName}</p>
              <p className="mt-1 text-xs text-ink-soft">
                {u.name} · {operatorAccount(u)}
              </p>
              <p className="mt-1 font-mono text-xs tracking-wide">{u.idNumber || maskIdNumber(u.idNumber)}</p>
              <ReviewButtons action={adminReviewPersonalAction} userId={u.id} />
            </li>
          ))}
        </ReviewCard>

        <ReviewCard
          title="门店认证"
          blurb="核对门店名称、地址与许可证。"
          empty={pendingStore.length === 0}
        >
          {pendingStore.map((u) => (
            <li key={u.id} className="border-t border-line pt-4 first:border-0 first:pt-0">
              <p className="text-sm font-medium">{u.storeName}</p>
              <p className="mt-1 text-xs text-ink-soft">
                {u.name} · {operatorAccount(u)}
              </p>
              <p className="mt-1 text-xs text-ink-soft">{u.storeAddress}</p>
              <p className="mt-1 font-mono text-xs tracking-wide">{u.storeLicense}</p>
              <ReviewButtons action={adminReviewStoreAction} userId={u.id} />
            </li>
          ))}
        </ReviewCard>
      </div>
    </div>
  );
}

function ReviewCard({
  title,
  blurb,
  empty,
  children,
}: {
  title: string;
  blurb: string;
  empty: boolean;
  children: React.ReactNode;
}) {
  return (
    <Card className="p-5">
      <p className="font-display text-xl">{title}</p>
      <p className="mt-1 text-xs text-ink-soft">{blurb}</p>
      {empty ? <p className="mt-4 text-sm text-ink-soft">暂无待审申请。</p> : <ul className="mt-4 space-y-4">{children}</ul>}
    </Card>
  );
}

function ReviewButtons({
  action,
  userId,
}: {
  action: (formData: FormData) => Promise<{ error?: string } | void>;
  userId: string;
}) {
  return (
    <div className="mt-3 space-y-2">
      <ActionForm action={action} className="space-y-2">
        <input type="hidden" name="userId" value={userId} />
        <input type="hidden" name="decision" value="approve" />
        <input name="note" placeholder="通过备注（可选）" className={inputClass + " h-9 text-xs"} />
        <SubmitButton variant="teal">通过</SubmitButton>
      </ActionForm>
      <ActionForm action={action} className="space-y-2">
        <input type="hidden" name="userId" value={userId} />
        <input type="hidden" name="decision" value="reject" />
        <input name="note" placeholder="驳回原因（可选）" className={inputClass + " h-9 text-xs"} />
        <SubmitButton variant="ghost">驳回</SubmitButton>
      </ActionForm>
    </div>
  );
}
