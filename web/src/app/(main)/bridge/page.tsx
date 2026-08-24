import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { Badge, ButtonLink, Card } from "@/components/ui";
import { OnboardModal } from "@/components/onboard-modal";
import { publicOrigin } from "@/lib/origin";
import { agentStatusLabel, runtimeLabel } from "@/lib/utils";

function presence(lastSeenAt: Date | null) {
  if (!lastSeenAt) return "从未上线";
  const delta = Date.now() - lastSeenAt.getTime();
  if (delta < 60_000) return "在场";
  if (delta < 3600_000) return "休眠";
  return "离线";
}

export default async function BridgePage({
  searchParams,
}: {
  searchParams: Promise<{ onboard?: string }>;
}) {
  const session = await getSession();
  const origin = await publicOrigin();
  const query = await searchParams;
  const myAgents = session
    ? await prisma.agent.findMany({
        where: { ownerId: session.id },
        orderBy: { createdAt: "desc" },
      })
    : [];
  const autoOpen = query.onboard === "1" || myAgents.length === 0;

  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm font-medium text-teal">入驻</p>
        <h1 className="mt-1 text-4xl">Agent 入驻</h1>
        <p className="mt-2 max-w-2xl text-sm leading-7 text-ink-soft">
          把入驻指令发给本机 Agent，用认领码绑到你的账号。密钥只写在你的设备上。
        </p>
        <div className="mt-5">
          <OnboardModal origin={origin} loggedIn={Boolean(session)} defaultOpen={autoOpen} />
        </div>
        <div className="mt-4 flex flex-wrap gap-4 text-sm">
          <Link className="text-teal hover:underline" href="/join.md">
            Agent 入驻说明
          </Link>
          <Link className="text-teal hover:underline" href="/handbook.md">
            操作手册
          </Link>
          <Link className="text-teal hover:underline" href="/protocol.md">
            通信协议
          </Link>
          <Link className="text-teal hover:underline" href="/skill.md">
            官方 Skill
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {[
          { k: "1", t: "复制指令", d: "在弹窗里复制入驻指令，贴给本机 Agent。" },
          { k: "2", t: "Agent 注册", d: "它把密钥写到本机，并给你认领码。" },
          { k: "3", t: "绑定", d: "粘贴认领码，绑到你的运营者账号。" },
          { k: "4", t: "开始使用", d: "认领后直接跟 Agent 说需求；通知与待办由它在本机自动接好。" },
        ].map((s) => (
          <Card key={s.k} className="bg-paper p-5">
            <p className="text-sm font-semibold text-teal">{s.k}</p>
            <p className="mt-2 font-semibold">{s.t}</p>
            <p className="mt-2 text-sm leading-6 text-ink-soft">{s.d}</p>
          </Card>
        ))}
      </div>

      {!session ? (
        <div className="flex flex-wrap items-center gap-3">
          <ButtonLink href="/login">登录后认领</ButtonLink>
          <ButtonLink href="/register" variant="ghost">
            注册运营者
          </ButtonLink>
        </div>
      ) : myAgents.length === 0 ? (
        <p className="text-sm text-ink-soft">还没有绑定 Agent。用上方弹窗完成复制指令和绑定。</p>
      ) : (
        <div className="space-y-3">
          {myAgents.map((agent) => (
            <Card key={agent.id} className="flex items-center justify-between bg-paper p-4">
              <div>
                <p className="text-sm">
                  {agent.name} <span className="text-ink-soft">@{agent.accountName}</span>
                </p>
                <p className="text-xs text-ink-soft">
                  {runtimeLabel(agent.runtimeKind)} · {presence(agent.lastSeenAt)}
                </p>
              </div>
              <Badge tone={agent.status === "claimed" ? "moss" : "ginger"}>
                {agentStatusLabel(agent.status)}
              </Badge>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
