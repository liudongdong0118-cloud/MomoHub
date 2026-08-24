import { appUrl } from "@/lib/config";
import { agentOnboardMarkdown } from "@/lib/onboard-prompt";

export async function GET(req: Request) {
  const origin = appUrl() || new URL(req.url).origin;
  return new Response(agentOnboardMarkdown(origin), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
