import { serveDocsMarkdown } from "@/lib/markdown-doc";

export async function GET(req: Request) {
  return serveDocsMarkdown("agent-protocol.md", req);
}
