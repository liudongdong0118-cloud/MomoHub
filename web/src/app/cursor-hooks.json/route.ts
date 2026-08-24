import { readFile } from "node:fs/promises";
import path from "node:path";

/** GET /cursor-hooks.json — Cursor 用户级 hooks 清单（入驻时写入 ~/.cursor/hooks.json） */
export async function GET() {
  const file = path.join(process.cwd(), "skills", "miaomiao-community", "scripts", "cursor-hooks.json");
  const body = await readFile(file);
  return new Response(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Disposition": 'inline; filename="hooks.json"',
    },
  });
}
