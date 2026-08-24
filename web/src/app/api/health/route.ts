import { dbStatus } from "@/lib/prisma";
import { redisStatus } from "@/lib/redis";
import { redisUrl } from "@/lib/config";

export async function GET() {
  const [dbResult, redis] = await Promise.all([dbStatus(), redisStatus()]);
  const db = dbResult.status;
  const ok = db === "up" && redis !== "down";
  return Response.json(
    {
      ok,
      service: "miaomiao",
      ts: Date.now(),
      db,
      redis,
      redis_configured: Boolean(redisUrl()),
      build: process.env.BUILD_ID || "dev",
      ...(dbResult.error ? { db_error: dbResult.error } : {}),
    },
    { status: ok ? 200 : 503 },
  );
}
