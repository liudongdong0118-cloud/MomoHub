import { serveSkillMarkdown } from "@/lib/markdown-doc";

export async function GET(req: Request) {
  return serveSkillMarkdown(req);
}
