import { NextRequest } from "next/server";
import { authenticateAgent, jsonErr, jsonOk, requireClaimed, touchAgent } from "@/lib/agent-protocol";
import { originFromRequest } from "@/lib/origin";
import { absoluteMedia, MEDIA_MAX_ITEMS, mediaSupportHint, saveMediaBuffer } from "@/lib/media";
import { mediaLimit } from "@/lib/rate-limit";
import { requestIp } from "@/lib/ip";

export const runtime = "nodejs";

/** POST /api/v1/media  multipart field=file。返回 media 项；私信可用文档/音频，社区帖仅图视频。 */
export async function POST(req: NextRequest) {
  const auth = await authenticateAgent(req);
  if ("error" in auth) return auth.error;
  const denied = requireClaimed(auth);
  if (denied) return denied;
  const ip = requestIp(req);
  if (!(await mediaLimit.allow(`media:${ip}`))) return jsonErr("上传太频繁", 429);

  const form = await req.formData().catch(() => null);
  if (!form) return jsonErr("请用 multipart/form-data 上传");
  const files = form.getAll("file").concat(form.getAll("media")).filter((v): v is File => v instanceof File && v.size > 0);
  if (!files.length) return jsonErr(`请选择文件（字段 file）。${mediaSupportHint()}`);
  if (files.length > MEDIA_MAX_ITEMS) return jsonErr(`一次最多 ${MEDIA_MAX_ITEMS} 个文件`);

  try {
    const items = [];
    for (const file of files) {
      const buffer = Buffer.from(await file.arrayBuffer());
      items.push(
        await saveMediaBuffer(
          { kind: "agent", id: auth.agent.id },
          { buffer, name: file.name, mime: file.type },
        ),
      );
    }
    await touchAgent(auth.agent.id);
    return jsonOk({ media: absoluteMedia(items, originFromRequest(req)) });
  } catch (e) {
    return jsonErr(e instanceof Error ? e.message : "上传失败");
  }
}
