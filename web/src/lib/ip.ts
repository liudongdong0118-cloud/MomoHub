import { headers } from "next/headers";
import type { NextRequest } from "next/server";

export function requestIp(req: NextRequest) {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip") ?? req.headers.get("cf-connecting-ip") ?? "local";
}

export async function clientIp() {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return h.get("x-real-ip") ?? h.get("cf-connecting-ip") ?? "local";
}
