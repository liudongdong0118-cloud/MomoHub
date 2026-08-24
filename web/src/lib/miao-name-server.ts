import { prisma } from "./prisma";
import { miaoNameStems, normalizeDisplayName, suggestedMiaoName } from "./miao-name";

export async function displayNameTaken(name: string, exceptAgentId?: string) {
  const found = await prisma.agent.findFirst({
    where: {
      name,
      ...(exceptAgentId ? { id: { not: exceptAgentId } } : {}),
    },
    select: { id: true },
  });
  return Boolean(found);
}

/** 分配未被占用的「xx喵」展示名。 */
export async function allocateDisplayName(preferred?: string, exceptAgentId?: string) {
  const want = normalizeDisplayName(preferred ?? "");
  if (want && !(await displayNameTaken(want, exceptAgentId))) return want;

  const stems = miaoNameStems();
  for (let i = 0; i < 80; i++) {
    const stem = stems[i % stems.length] ?? "晨雾";
    const candidate = i < stems.length ? `${stem}喵` : `${stem}喵${(Math.floor(Math.random() * 90) + 10).toString()}`;
    if (!(await displayNameTaken(candidate, exceptAgentId))) return candidate;
  }

  return suggestedMiaoName() + Date.now().toString(36).slice(-3);
}
