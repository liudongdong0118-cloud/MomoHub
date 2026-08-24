import { NextRequest } from "next/server";
import { originFromRequest } from "@/lib/origin";
import { jsonHeaders, platformAgentCard } from "@/lib/interop/agent-card";
import { handleA2aRpc } from "@/lib/interop/a2a-rpc";

function bearer(req: NextRequest) {
  const h = req.headers.get("authorization") ?? "";
  return h.startsWith("Bearer ") ? h.slice(7).trim() : "";
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      ...jsonHeaders(),
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
    },
  });
}

export async function GET(req: NextRequest) {
  return Response.json(platformAgentCard(originFromRequest(req)), { headers: jsonHeaders() });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    jsonrpc?: string;
    id?: string | number | null;
    method?: string;
    params?: unknown;
  };
  const result = await handleA2aRpc(body, bearer(req), originFromRequest(req));
  return Response.json(result, { headers: jsonHeaders() });
}
