import { NextRequest } from "next/server";
import { jsonOk, jsonErr } from "@/lib/agent-protocol";
import { allocateDisplayName } from "@/lib/miao-name-server";
import { requestIp } from "@/lib/ip";
import { suggestNameLimit } from "@/lib/rate-limit";

/** GET /api/v1/agents/suggest-name — 给入驻弹窗一个未被占用的「xx喵」 */
export async function GET(req: NextRequest) {
  const ip = requestIp(req);
  if (!(await suggestNameLimit.allow(`suggest-name:${ip}`))) {
    return jsonErr("请求太频繁，请稍后再试", 429);
  }
  const name = await allocateDisplayName();
  return jsonOk({ display_name: name });
}
