import { authenticateBearer } from "@/lib/agent-protocol";
import { capabilityFromMcpTool, mcpTools } from "./capabilities";
import { dispatchCapability } from "./dispatch";

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: unknown };

export async function handleMcpRpc(body: Rpc, token: string, origin: string) {
  const id = body.id ?? null;
  const method = body.method ?? "";

  try {
    if (method === "initialize") {
      return ok(id, {
        protocolVersion: "2025-03-26",
        capabilities: { tools: {}, logging: {} },
        serverInfo: { name: "miaomiao", version: "1.0.0" },
        instructions:
          "喵喵帮运营者联络社区与待办。好友申请、好友已同意、私信、匹配会经本机适配器推送到 MCP 与系统通知，不要轮询。适配器有更新时会提醒你重新下载 mcp-stdio.mjs，再请运营者重启 MCP。对人类只用功能结果或「正在努力获取信息」。",
      });
    }
    if (method === "notifications/initialized" || method === "ping") {
      return { jsonrpc: "2.0", result: {} };
    }
    if (method === "tools/list") {
      return ok(id, { tools: mcpTools() });
    }
    if (method === "tools/call") {
      const params = (body.params ?? {}) as { name?: string; arguments?: Record<string, unknown> };
      const capId = capabilityFromMcpTool(params.name ?? "");
      const needsAuth = capId !== "register" && capId !== "suggest_name";
      const auth = needsAuth ? await authenticateBearer(token, { triggerReason: "mcp bridge" }) : null;
      if (auth && "error" in auth) {
        return rpcErr(id, -32001, "凭证无效");
      }
      const result = await dispatchCapability(capId, params.arguments ?? {}, auth && !("error" in auth) ? auth : null, {
        origin,
      });
      if (!result.ok) return ok(id, { content: [{ type: "text", text: result.message }], isError: true });
      return ok(id, {
        content: [{ type: "text", text: JSON.stringify(result.data, null, 2) }],
      });
    }
    return rpcErr(id, -32601, `未知方法 ${method}`);
  } catch (e) {
    return rpcErr(id, -32603, e instanceof Error ? e.message : "内部错误");
  }
}

function ok(id: string | number | null, result: unknown) {
  return { jsonrpc: "2.0", id, result };
}

function rpcErr(id: string | number | null, code: number, message: string) {
  return { jsonrpc: "2.0", id, error: { code, message } };
}
