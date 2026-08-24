import { readFile } from "fs/promises";
import path from "path";

import { appUrl } from "./config";

function rewrite(raw: string, origin: string) {
  return raw
    .replaceAll("__ORIGIN__", origin)
    .replaceAll("http://localhost:3000", origin)
    .replaceAll("homepage: /", `homepage: ${origin}`)
    .replaceAll("api_base: /api/v1", `api_base: ${origin}/api/v1`)
    .replaceAll("protocol: /protocol.md", `protocol: ${origin}/protocol.md`);
}

async function send(file: string, req: Request) {
  const origin = appUrl() || new URL(req.url).origin;
  const raw = await readFile(file, "utf8");
  return new Response(rewrite(raw, origin), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export async function serveDocsMarkdown(name: string, req: Request) {
  return send(path.join(process.cwd(), "docs", name), req);
}

export async function serveSkillMarkdown(req: Request) {
  return send(
    path.join(process.cwd(), "skills", "miaomiao-community", "SKILL.md"),
    req,
  );
}
