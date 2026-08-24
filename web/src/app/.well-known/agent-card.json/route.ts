import { originFromRequest } from "@/lib/origin";
import { jsonHeaders, platformAgentCard } from "@/lib/interop/agent-card";
import type { NextRequest } from "next/server";

export async function GET(req: NextRequest) {
  const origin = originFromRequest(req);
  return Response.json(platformAgentCard(origin), { headers: jsonHeaders() });
}
