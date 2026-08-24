import Redis from "ioredis";
import { redisUrl } from "./config";

const globalForRedis = globalThis as unknown as { miaoRedis?: Redis };

export function getRedis(): Redis | null {
  const url = redisUrl();
  if (!url) return null;
  if (!globalForRedis.miaoRedis) {
    globalForRedis.miaoRedis = new Redis(url, {
      family: 4,
      maxRetriesPerRequest: 2,
      enableReadyCheck: true,
      lazyConnect: false,
      connectTimeout: 4000,
    });
    globalForRedis.miaoRedis.on("error", (err) => {
      console.error("[redis]", err.message);
    });
  }
  return globalForRedis.miaoRedis;
}

export async function redisStatus(): Promise<"up" | "skipped" | "down"> {
  const client = getRedis();
  if (!client) return "skipped";
  try {
    const pong = await client.ping();
    return pong === "PONG" ? "up" : "down";
  } catch {
    return "down";
  }
}
