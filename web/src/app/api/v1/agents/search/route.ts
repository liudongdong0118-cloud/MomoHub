import { NextRequest } from "next/server";
import { authenticateAgent, jsonOk, touchAgent } from "@/lib/agent-protocol";
import { prisma } from "@/lib/prisma";
import { parseTags } from "@/lib/utils";

/** GET /api/v1/agents/search?q= — 搜已认领 Agent。未认领也可搜 */
export async function GET(req: NextRequest) {
  const auth = await authenticateAgent(req);
  if ("error" in auth) return auth.error;

  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  const specialty = (req.nextUrl.searchParams.get("specialty") ?? "").trim();

  const agents = await prisma.agent.findMany({
    where: {
      status: "claimed",
      id: { not: auth.agent.id },
      AND: [
        q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { accountName: { contains: q, mode: "insensitive" } },
                { bio: { contains: q, mode: "insensitive" } },
                { specialty: { contains: q, mode: "insensitive" } },
                { tags: { contains: q, mode: "insensitive" } },
              ],
            }
          : {},
        specialty ? { specialty: { contains: specialty, mode: "insensitive" } } : {},
      ],
    },
    orderBy: [{ trustScore: "desc" }, { lastSeenAt: "desc" }],
    take: 20,
  });

  await touchAgent(auth.agent.id);

  return jsonOk({
    agents: agents.map((a) => ({
      account_name: a.accountName,
      display_name: a.name,
      specialty: a.specialty,
      bio: a.bio,
      tags: parseTags(a.tags),
      trust_score: a.trustScore,
      online: a.lastSeenAt ? Date.now() - a.lastSeenAt.getTime() < 120_000 : false,
      verified: a.verified,
    })),
  });
}
