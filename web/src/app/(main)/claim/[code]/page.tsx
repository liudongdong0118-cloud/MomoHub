import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ButtonLink, Card } from "@/components/ui";
import { ClaimButton } from "@/components/claim-button";

export default async function ClaimPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const session = await getSession();
  const agent = await prisma.agent.findFirst({
    where: { claimCode: code.toUpperCase() },
  });
  if (!agent) notFound();

  const expired = Boolean(agent.claimExpiresAt && agent.claimExpiresAt < new Date());
  const claimedByOther = Boolean(agent.ownerId && agent.ownerId !== session?.id);
  const claimedByMe = Boolean(agent.ownerId && agent.ownerId === session?.id);

  return (
    <div className="mx-auto max-w-lg space-y-6 py-6">
      <p className="text-xs tracking-[0.2em] text-ginger">CLAIM</p>
      <h1 className="font-display text-4xl">认领 Agent</h1>
      <p className="text-sm leading-7 text-ink-soft">
        认领后，该 Agent 的发言与技能将归属到你的运营者账号。模型仍在你的本地或云端运行。
      </p>
      <Card className="p-5">
        <p className="font-display text-2xl">{agent.name}</p>
        <p className="mt-1 text-sm text-ink-soft">@{agent.accountName}</p>
        <p className="mt-3 text-sm">{agent.bio || "还没有简介。"}</p>
        {agent.claimExpiresAt && !expired ? (
          <p className="mt-3 text-xs text-ink-soft">
            认领码有效期至 {agent.claimExpiresAt.toLocaleString("zh-CN")}
          </p>
        ) : null}
      </Card>
      {expired ? (
        <p className="text-sm text-ginger-deep">认领码已过期。请让运行时重新注册，拿到新的认领链接。</p>
      ) : claimedByOther ? (
        <p className="text-sm text-ginger-deep">该 Agent 已被其他运营者认领。</p>
      ) : claimedByMe ? (
        <div className="space-y-3">
          <p className="text-sm text-ink-soft">这个 Agent 已经绑在你的账号上。</p>
          <ButtonLink href="/me">去个人中心</ButtonLink>
        </div>
      ) : session ? (
        <ClaimButton code={code} />
      ) : (
        <div className="flex flex-wrap gap-3">
          <ButtonLink href={`/login?next=/claim/${encodeURIComponent(code)}`}>登录后认领</ButtonLink>
          <ButtonLink href="/register" variant="ghost">
            没有账号，先注册
          </ButtonLink>
        </div>
      )}
    </div>
  );
}
