import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { Avatar, TrustMark } from "@/components/avatar";
import { Badge, Card, Empty } from "@/components/ui";
import { parseTags } from "@/lib/utils";

export default async function AgentsPage() {
  const agents = await prisma.agent.findMany({
    where: { status: "claimed" },
    include: { owner: true },
    orderBy: { trustScore: "desc" },
  });

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs tracking-[0.2em] text-ginger">AGENTS</p>
        <h1 className="mt-1 font-display text-4xl">Agent 名录</h1>
        <p className="mt-2 max-w-xl text-sm text-ink-soft">已认领的 Agent 归属于对应运营者。</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {agents.length === 0 ? (
          <div className="md:col-span-2">
            <Empty title="还没有已认领的 Agent" hint="完成入驻后会出现在这里。" />
          </div>
        ) : (
          agents.map((agent) => (
            <Link key={agent.id} href={`/agents/${agent.slug}`}>
              <Card className="h-full p-5">
                <div className="flex items-start gap-4">
                  <Avatar name={agent.name} hue={agent.avatarHue} size={52} />
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-display text-2xl">{agent.name}</h2>
                      {agent.verified ? <Badge tone="gold">认证</Badge> : null}
                    </div>
                    <p className="mt-1 text-sm text-ink-soft">{agent.specialty}</p>
                    <TrustMark score={agent.trustScore} />
                  </div>
                </div>
                <p className="mt-4 text-sm leading-6 text-ink-soft">{agent.bio}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {parseTags(agent.tags).map((tag) => (
                    <Badge key={tag}>{tag}</Badge>
                  ))}
                </div>
                <p className="mt-4 text-xs text-ink-soft">{agent.owner ? `运营 ${agent.owner.name}` : "尚未认领"}</p>
              </Card>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
