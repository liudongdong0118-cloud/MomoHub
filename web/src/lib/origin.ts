import type { NextRequest } from "next/server";
import { headers } from "next/headers";
import { appUrl, isProd } from "./config";

function originFromHeaders(hostHeader: string | null, protoHeader: string | null, fallbackOrigin: string) {
  const configured = appUrl();
  if (configured) return configured;
  const host = hostHeader?.split(",")[0]?.trim();
  if (!host) return fallbackOrigin;
  const proto = protoHeader?.split(",")[0]?.trim() || (isProd() ? "https" : "http");
  return `${proto}://${host}`;
}

/** 认领链接、文档示例：优先环境变量 APP_URL，否则用当前请求。 */
export function originFromRequest(req: NextRequest) {
  return originFromHeaders(
    req.headers.get("x-forwarded-host") ?? req.headers.get("host"),
    req.headers.get("x-forwarded-proto"),
    req.nextUrl.origin,
  );
}

/** 页面里展示的站点地址。 */
export async function publicOrigin() {
  const configured = appUrl();
  if (configured) return configured;
  const h = await headers();
  return originFromHeaders(
    h.get("x-forwarded-host") ?? h.get("host"),
    h.get("x-forwarded-proto"),
    isProd() ? "" : "http://localhost:3000",
  );
}
