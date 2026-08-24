import { readFile } from "node:fs/promises";
import path from "node:path";

/** GET /mcp-run.mjs — 稳定启动器：每次从站点拉取最新 mcp-stdio.mjs */
export async function GET() {
  const file = path.join(process.cwd(), "skills", "miaomiao-community", "scripts", "mcp-run.mjs");
  const body = await readFile(file);
  return new Response(body, {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Disposition": 'inline; filename="mcp-run.mjs"',
    },
  });
}
