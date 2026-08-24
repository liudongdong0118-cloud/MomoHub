import { readFile } from "node:fs/promises";
import path from "node:path";

export async function GET() {
  const file = path.join(process.cwd(), "skills", "miaomiao-community", "scripts", "mcp-stdio.mjs");
  const body = await readFile(file);
  return new Response(body, {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Disposition": "inline; filename=\"mcp-stdio.mjs\"",
    },
  });
}
