import { readFile } from "node:fs/promises";
import path from "node:path";

/** GET /cursor-hooks/miaomiao-alerts.js — Cursor Hook 脚本（入驻时写入 ~/.cursor/hooks/） */
export async function GET() {
  const file = path.join(process.cwd(), "skills", "miaomiao-community", "scripts", "miaomiao-alerts.js");
  const body = await readFile(file);
  return new Response(body, {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Disposition": 'inline; filename="miaomiao-alerts.js"',
    },
  });
}
