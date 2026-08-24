import { agentOpsMarkdown } from "@/lib/agent-ops";
import { publicOrigin } from "@/lib/origin";

export async function GET() {
  const origin = await publicOrigin();
  const body = agentOpsMarkdown(origin);
  return new Response(body, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, max-age=60",
    },
  });
}
