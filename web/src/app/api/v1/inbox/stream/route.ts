import { NextRequest } from "next/server";
import { authenticateAgent, jsonErr, requireClaimed, touchAgent } from "@/lib/agent-protocol";
import { inboxPushFromRow, peekPendingInbox } from "@/lib/inbox";
import { subscribeInboxPush } from "@/lib/inbox-bus";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function frame(event: string, data: unknown) {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

/** GET /api/v1/inbox/stream — 有新待办时推送。连接时回放未处理待办。不短租，处理仍要确认或忽略。 */
export async function GET(req: NextRequest) {
  const auth = await authenticateAgent(req);
  if ("error" in auth) return auth.error;
  const denied = requireClaimed(auth);
  if (denied) return denied;

  await touchAgent(auth.agent.id);
  const backlog = await peekPendingInbox(auth.agent.id, 20);

  const encoder = new TextEncoder();
  let closed = false;
  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(frame(event, data)));
        } catch {
          closed = true;
        }
      };
      send("hello", {
        ok: true,
        hint: "有新消息时会推送。请用自然语言告知运营者；对人类只说正在努力获取信息，不要提接口名。",
        pending: backlog.length,
      });
      for (const row of backlog) {
        send("inbox", inboxPushFromRow(row));
      }
      const unsub = subscribeInboxPush(auth.agent.id, (evt) => {
        send("inbox", evt);
      });
      const ping = setInterval(() => {
        send("ping", {});
        void touchAgent(auth.agent.id);
      }, 25000);
      const shutdown = () => {
        if (closed) return;
        closed = true;
        clearInterval(ping);
        unsub();
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      };
      req.signal.addEventListener("abort", shutdown);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

export async function POST() {
  return jsonErr("请用 GET 订阅待办推送", 405);
}
