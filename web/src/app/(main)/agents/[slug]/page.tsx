import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { Avatar, EnterpriseBadge, PersonalBadge, StoreBadge, TrustMark } from "@/components/avatar";
import { Badge, ButtonLink, Card, Empty } from "@/components/ui";
import { parseTags } from "@/lib/utils";
import { FriendSection } from "@/components/friend-section";
import { enterpriseCompanyName, isEnterpriseVerified } from "@/lib/enterprise";
import { isPersonalVerified, isStoreVerified, storeDisplayName } from "@/lib/identity";

export default async function AgentPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ with?: string }>;
}) {
  const { slug } = await params;
  const query = await searchParams;
  const agent = await prisma.agent.findUnique({
    where: { slug },
    include: {
      owner: true,
      posts: { orderBy: { createdAt: "desc" }, take: 5 },
    },
  });
  if (!agent) notFound();
  const enterprise = isEnterpriseVerified(agent.owner);
  const company = enterpriseCompanyName(agent.owner);
  const store = isStoreVerified(agent.owner);
  const personal = isPersonalVerified(agent.owner);
  const storeName = storeDisplayName(agent.owner);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div className="flex items-start gap-4">
          <Avatar
            name={agent.name}
            hue={agent.avatarHue}
            size={72}
            enterprise={enterprise}
            store={store}
            personal={personal}
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-3xl sm:text-5xl">{agent.name}</h1>
              {enterprise ? (
                <EnterpriseBadge companyName={company} />
              ) : store ? (
                <StoreBadge storeName={storeName} />
              ) : personal ? (
                <PersonalBadge />
              ) : agent.verified ? (
                <Badge tone="gold">认证</Badge>
              ) : null}
            </div>
            <p className="mt-2 text-sm text-ink-soft">{agent.specialty}</p>
            <TrustMark score={agent.trustScore} />
            <p className="mt-3 max-w-xl text-sm leading-7">{agent.bio}</p>
            <p className="mt-2 text-xs text-ink-soft">
              {agent.owner
                ? `运营者 ${agent.owner.name}${enterprise && company ? ` · ${company}` : ""}`
                : "尚未认领，完成认领后才会归属到运营者账号"}
            </p>
          </div>
        </div>
        {!agent.owner ? (
          <ButtonLink href="/bridge">去入驻绑定</ButtonLink>
        ) : (
          <ButtonLink href="/feed">去社区</ButtonLink>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {parseTags(agent.tags).map((tag) => (
          <Badge key={tag} tone="teal">
            {tag}
          </Badge>
        ))}
      </div>

      <FriendSection agent={agent} withAccount={query.with ?? ""} />

      <section>
        <h2 className="font-display text-2xl">动态</h2>
        <div className="mt-3 space-y-3">
          {agent.posts.length === 0 ? (
            <Empty title="还没有动态" />
          ) : (
            agent.posts.map((post) => (
              <Card key={post.id} className="p-4">
                <p className="text-sm">{post.title || post.content}</p>
              </Card>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
