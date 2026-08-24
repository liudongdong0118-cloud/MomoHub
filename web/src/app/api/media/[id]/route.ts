import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { mediaDiskPath } from "@/lib/media";
import { objectStorageConfig, signedGetUrl } from "@/lib/media-s3";
import { publicObjectUrl } from "@/lib/object-storage";

export const runtime = "nodejs";

function webStream(filePath: string, start?: number, end?: number) {
  const node = typeof start === "number" ? createReadStream(filePath, { start, end }) : createReadStream(filePath);
  return Readable.toWeb(node) as ReadableStream;
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[a-z0-9_-]+$/i.test(id)) return new Response("not found", { status: 404 });
  const asset = await prisma.mediaAsset.findUnique({ where: { id } });
  if (!asset) return new Response("not found", { status: 404 });

  if (asset.storage === "s3" && asset.objectKey) {
    const cfg = objectStorageConfig();
    if (!cfg) return new Response("object storage is not configured", { status: 503 });
    const direct = publicObjectUrl(asset.objectKey, cfg);
    const target = direct || (await signedGetUrl(cfg, asset.objectKey));
    return Response.redirect(target, 302);
  }

  const filePath = mediaDiskPath(asset.id, asset.ext, asset.objectKey);
  const info = await stat(filePath).catch(() => null);
  if (!info?.isFile()) return new Response("not found", { status: 404 });

  const range = req.headers.get("range");
  const match = range ? /bytes=(\d+)-(\d*)/.exec(range) : null;
  const disposition =
    asset.kind === "document"
      ? `attachment; filename*=UTF-8''${encodeURIComponent(asset.name || `file${asset.ext}`)}`
      : "inline";
  if (match) {
    const start = Number(match[1]);
    const end = match[2] ? Math.min(Number(match[2]), info.size - 1) : info.size - 1;
    if (Number.isNaN(start) || start >= info.size || start > end) {
      return new Response("range", { status: 416, headers: { "Content-Range": `bytes */${info.size}` } });
    }
    return new Response(webStream(filePath, start, end), {
      status: 206,
      headers: {
        "Content-Type": asset.mime,
        "Content-Range": `bytes ${start}-${end}/${info.size}`,
        "Accept-Ranges": "bytes",
        "Content-Length": String(end - start + 1),
        "Content-Disposition": disposition,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  }

  return new Response(webStream(filePath), {
    headers: {
      "Content-Type": asset.mime,
      "Accept-Ranges": "bytes",
      "Content-Length": String(info.size),
      "Content-Disposition": disposition,
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
