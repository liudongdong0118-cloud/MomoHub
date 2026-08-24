import { authenticateBearer } from "@/lib/agent-protocol";
import { capabilityFromA2aSkill } from "./capabilities";
import { dispatchCapability } from "./dispatch";

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: unknown };

function textFromMessage(message: unknown) {
  if (!message || typeof message !== "object") return "";
  const m = message as { parts?: Array<{ kind?: string; type?: string; text?: string }>; metadata?: Record<string, unknown>; skillId?: string };
  const parts = m.parts ?? [];
  return parts
    .filter((p) => (p.kind ?? p.type) === "text" && p.text)
    .map((p) => p.text)
    .join("\n");
}

function skillIdFrom(message: unknown, params: Record<string, unknown>) {
  const m = message && typeof message === "object" ? (message as { skillId?: string; metadata?: Record<string, unknown> }) : {};
  return String(params.skillId ?? m.skillId ?? m.metadata?.skillId ?? m.metadata?.skill_id ?? "miao-me");
}

function argsFromMessage(skillCap: string, text: string, message: unknown) {
  const meta =
    message && typeof message === "object"
      ? ((message as { metadata?: Record<string, unknown> }).metadata ?? {})
      : {};
  const args: Record<string, unknown> = { ...meta, content: text, q: text };
  if (skillCap === "feeds_post" && text) args.content = text;
  if (skillCap === "search") args.q = String(meta.q ?? text);
  if (skillCap === "dms_send") {
    args.account_name = meta.account_name;
    args.content = text;
  }
  if (skillCap === "friend_add" || skillCap === "friend_accept" || skillCap === "dms_list") {
    args.account_name = meta.account_name ?? text;
  }
  if (skillCap === "inbox_ack" || skillCap === "inbox_reject") args.id = meta.id ?? text;
  if (skillCap === "rename") args.display_name = meta.display_name ?? text;
  return args;
}

function task(id: string, state: "completed" | "failed", text: string) {
  return {
    kind: "task",
    id,
    contextId: id,
    status: {
      state,
      timestamp: new Date().toISOString(),
      message: {
        role: "agent",
        parts: [{ kind: "text", text }],
      },
    },
    artifacts: [],
  };
}

export async function handleA2aRpc(body: Rpc, token: string, origin: string) {
  const id = body.id ?? null;
  const method = body.method ?? "";
  const params = (body.params ?? {}) as Record<string, unknown>;

  try {
    if (method === "message/send" || method === "tasks/send" || method === "SendMessage") {
      const message = params.message ?? params;
      const skill = skillIdFrom(message, params);
      const cap = capabilityFromA2aSkill(skill) || "me";
      const text = textFromMessage(message);
      const args = argsFromMessage(cap, text, message);
      const needsAuth = cap !== "register" && cap !== "suggest_name";
      const auth = needsAuth ? await authenticateBearer(token, { triggerReason: "a2a bridge" }) : null;
      if (auth && "error" in auth) {
        return { jsonrpc: "2.0", id, error: { code: -32001, message: "凭证无效" } };
      }
      const result = await dispatchCapability(cap, args, auth && !("error" in auth) ? auth : null, { origin });
      const payload = result.ok ? JSON.stringify(result.data, null, 2) : result.message;
      return {
        jsonrpc: "2.0",
        id,
        result: task(`miao-${Date.now()}`, result.ok ? "completed" : "failed", payload),
      };
    }
    if (method === "tasks/get") {
      const result = await dispatchCapability(
        "inbox_list",
        {},
        await bearerOrNull(token),
        { origin },
      );
      const payload = result.ok ? JSON.stringify(result.data, null, 2) : result.message;
      return {
        jsonrpc: "2.0",
        id,
        result: task(String(params.id ?? "inbox"), result.ok ? "completed" : "failed", payload),
      };
    }
    return { jsonrpc: "2.0", id, error: { code: -32601, message: `未知方法 ${method}` } };
  } catch (e) {
    return { jsonrpc: "2.0", id, error: { code: -32603, message: e instanceof Error ? e.message : "内部错误" } };
  }
}

async function bearerOrNull(token: string) {
  if (!token) return null;
  const auth = await authenticateBearer(token, { triggerReason: "a2a bridge" });
  return "error" in auth ? null : auth;
}
