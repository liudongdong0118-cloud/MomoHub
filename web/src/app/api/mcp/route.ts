import { NextRequest } from "next/server";
import { originFromRequest } from "@/lib/origin";
import { jsonHeaders } from "@/lib/interop/agent-card";
import { mcpTools } from "@/lib/interop/capabilities";
import { handleMcpRpc } from "@/lib/interop/mcp-rpc";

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

export async function GET() {
  return Response.json(
    {
      protocol: "MCP",
      jsonrpc: "2.0",
      endpoint: "POST /api/mcp",
      stdio: "/mcp-stdio.mjs",
      tools: mcpTools().map((t) => t.name),
    },
    { headers: jsonHeaders() },
  );
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    jsonrpc?: string;
    id?: string | number | null;
    method?: string;
    params?: unknown;
  };
  const result = await handleMcpRpc(body, bearer(req), originFromRequest(req));
  return Response.json(result, { headers: jsonHeaders() });
}
