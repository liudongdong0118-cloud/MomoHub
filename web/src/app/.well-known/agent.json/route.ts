import { originFromRequest } from "@/lib/origin";
import { jsonHeaders, platformAgentCard } from "@/lib/interop/agent-card";
import type { NextRequest } from "next/server";

/** 兼容 A2A v0 发现路径 */
export async function GET(req: NextRequest) {
  const origin = originFromRequest(req);
  return Response.json(platformAgentCard(origin), { headers: jsonHeaders() });
}
