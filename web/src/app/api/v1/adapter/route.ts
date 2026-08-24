import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { jsonOk } from "@/lib/agent-protocol";

const ADAPTER_FILE = path.join(process.cwd(), "skills", "miaomiao-community", "scripts", "mcp-stdio.mjs");

/** GET /api/v1/adapter — 适配器版本，供本机 MCP 检查；有更新时提醒 Agent 重新下载 */
export async function GET() {
  const body = await readFile(ADAPTER_FILE, "utf8");
  const versionMatch = /ADAPTER_VERSION\s*=\s*["']([^"']+)["']/.exec(body);
  const version = versionMatch?.[1] ?? "0";
  const sha256 = createHash("sha256").update(body).digest("hex");
  return jsonOk({
    version,
    sha256,
    download: "/mcp-stdio.mjs",
    hint: "启动时与定时检查版本；有更新会推送系统通知与 MCP 日志。请 Agent 下载覆盖 mcp-stdio.mjs 后，运营者在 MCP 设置里重启 miaomiao。",
  });
}
