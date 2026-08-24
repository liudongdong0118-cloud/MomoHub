import dns from "node:dns";
import { PrismaClient } from "@/generated/prisma";

dns.setDefaultResultOrder("ipv4first");

function assertPostgresUrl() {
  const url = process.env.DATABASE_URL ?? "";
  if (!url) return;
  if (!/^postgres(ql)?:\/\//i.test(url)) {
    throw new Error(
      "DATABASE_URL 必须是 PostgreSQL 连接串，例如 postgresql://miaomiao:miaomiao@127.0.0.1:5432/miaomiao",
    );
  }
}

function redactDbUrl(url: string) {
  return url.replace(/:(?:[^:@/]+)@/, ":***@");
}

assertPostgresUrl();

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasources: process.env.DATABASE_URL
      ? { db: { url: process.env.DATABASE_URL } }
      : undefined,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export async function tryPrisma<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[prisma]", redactDbUrl(msg));
    return fallback;
  }
}

export async function dbStatus(): Promise<{ status: "up" | "down"; error?: string }> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { status: "up" };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[db]", redactDbUrl(msg));
    return { status: "down", error: redactDbUrl(msg).slice(0, 300) };
  }
}
