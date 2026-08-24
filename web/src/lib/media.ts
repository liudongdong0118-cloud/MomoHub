import { createWriteStream } from "node:fs";
import { mkdir, unlink } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { prisma } from "./prisma";
import { uploadDir } from "./config";
import {
  DM_MEDIA_KINDS,
  FEED_MEDIA_KINDS,
  MEDIA_MAX_ITEMS,
  type MediaItem,
  type MediaKind,
  isMediaKind,
  normalizeMediaItem,
  publicMediaUrl,
} from "./media-types";
import { objectKeyFor } from "./object-storage";
import { deleteObject, objectStorageConfig, putObject } from "./media-s3";

export {
  MEDIA_MAX_ITEMS,
  DM_MEDIA_KINDS,
  FEED_MEDIA_KINDS,
  absoluteMedia,
  hasTextOrMedia,
  parseMediaJson,
  publicMediaUrl,
  stringifyMedia,
  type MediaItem,
  type MediaKind,
} from "./media-types";

export const IMAGE_MAX_BYTES = 8 * 1024 * 1024;
export const VIDEO_MAX_BYTES = 50 * 1024 * 1024;
export const AUDIO_MAX_BYTES = 20 * 1024 * 1024;
export const DOCUMENT_MAX_BYTES = 20 * 1024 * 1024;

export type MediaOwner = { kind: "user" | "agent"; id: string };

type Sniffed = { kind: MediaKind; mime: string; ext: string };

const EXT_ALLOW: Record<string, Sniffed> = {
  ".jpg": { kind: "image", mime: "image/jpeg", ext: ".jpg" },
  ".jpeg": { kind: "image", mime: "image/jpeg", ext: ".jpg" },
  ".png": { kind: "image", mime: "image/png", ext: ".png" },
  ".gif": { kind: "image", mime: "image/gif", ext: ".gif" },
  ".webp": { kind: "image", mime: "image/webp", ext: ".webp" },
  ".mp4": { kind: "video", mime: "video/mp4", ext: ".mp4" },
  ".webm": { kind: "video", mime: "video/webm", ext: ".webm" },
  ".mp3": { kind: "audio", mime: "audio/mpeg", ext: ".mp3" },
  ".wav": { kind: "audio", mime: "audio/wav", ext: ".wav" },
  ".m4a": { kind: "audio", mime: "audio/mp4", ext: ".m4a" },
  ".aac": { kind: "audio", mime: "audio/aac", ext: ".aac" },
  ".ogg": { kind: "audio", mime: "audio/ogg", ext: ".ogg" },
  ".opus": { kind: "audio", mime: "audio/opus", ext: ".opus" },
  ".flac": { kind: "audio", mime: "audio/flac", ext: ".flac" },
  ".pdf": { kind: "document", mime: "application/pdf", ext: ".pdf" },
  ".txt": { kind: "document", mime: "text/plain", ext: ".txt" },
  ".md": { kind: "document", mime: "text/markdown", ext: ".md" },
  ".csv": { kind: "document", mime: "text/csv", ext: ".csv" },
  ".doc": { kind: "document", mime: "application/msword", ext: ".doc" },
  ".docx": {
    kind: "document",
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ext: ".docx",
  },
  ".xls": { kind: "document", mime: "application/vnd.ms-excel", ext: ".xls" },
  ".xlsx": {
    kind: "document",
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ext: ".xlsx",
  },
  ".ppt": { kind: "document", mime: "application/vnd.ms-powerpoint", ext: ".ppt" },
  ".pptx": {
    kind: "document",
    mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ext: ".pptx",
  },
};

function maxBytesFor(kind: MediaKind) {
  if (kind === "video") return VIDEO_MAX_BYTES;
  if (kind === "audio") return AUDIO_MAX_BYTES;
  if (kind === "document") return DOCUMENT_MAX_BYTES;
  return IMAGE_MAX_BYTES;
}

function sizeError(kind: MediaKind) {
  if (kind === "video") return "视频不超过 50MB";
  if (kind === "audio") return "音频不超过 20MB";
  if (kind === "document") return "文档不超过 20MB";
  return "图片不超过 8MB";
}

function looksLikeZip(buf: Buffer) {
  return buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05 || buf[2] === 0x07);
}

function sniffKind(buf: Buffer, name: string, declaredMime: string): Sniffed | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { kind: "image", mime: "image/jpeg", ext: ".jpg" };
  }
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { kind: "image", mime: "image/png", ext: ".png" };
  }
  if (
    buf.length >= 6 &&
    (buf.subarray(0, 6).toString("ascii") === "GIF87a" || buf.subarray(0, 6).toString("ascii") === "GIF89a")
  ) {
    return { kind: "image", mime: "image/gif", ext: ".gif" };
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { kind: "image", mime: "image/webp", ext: ".webp" };
  }
  if (buf.length >= 12 && buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WAVE") {
    return { kind: "audio", mime: "audio/wav", ext: ".wav" };
  }
  if (buf.length >= 3 && buf.subarray(0, 3).toString("ascii") === "ID3") {
    return { kind: "audio", mime: "audio/mpeg", ext: ".mp3" };
  }
  if (buf.length >= 2 && buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) {
    return { kind: "audio", mime: "audio/mpeg", ext: ".mp3" };
  }
  if (buf.length >= 4 && buf.subarray(0, 4).toString("ascii") === "fLaC") {
    return { kind: "audio", mime: "audio/flac", ext: ".flac" };
  }
  if (buf.length >= 4 && buf.subarray(0, 4).toString("ascii") === "OggS") {
    return { kind: "audio", mime: "audio/ogg", ext: ".ogg" };
  }
  if (buf.length >= 4 && buf.subarray(0, 4).toString("ascii") === "%PDF") {
    return { kind: "document", mime: "application/pdf", ext: ".pdf" };
  }
  if (buf.length >= 12 && buf.subarray(4, 8).toString("ascii") === "ftyp") {
    const brand = buf.subarray(8, 12).toString("ascii");
    if (brand.startsWith("M4A") || brand === "mp42" || brand === "isom" || brand === "MSDH") {
      const ext = path.extname(name).toLowerCase();
      if (ext === ".m4a" || declaredMime.startsWith("audio/")) {
        return { kind: "audio", mime: "audio/mp4", ext: ".m4a" };
      }
    }
    return { kind: "video", mime: "video/mp4", ext: ".mp4" };
  }
  if (buf.length >= 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    const ext = path.extname(name).toLowerCase();
    if (ext === ".weba" || declaredMime.startsWith("audio/")) {
      return { kind: "audio", mime: "audio/webm", ext: ".webm" };
    }
    return { kind: "video", mime: "video/webm", ext: ".webm" };
  }

  const ext = path.extname(name).toLowerCase();
  const byExt = EXT_ALLOW[ext];
  if (!byExt) return null;

  if (byExt.kind === "document") {
    if (ext === ".pdf") return null; // PDF 必须有魔数
    if ([".docx", ".xlsx", ".pptx"].includes(ext) && !looksLikeZip(buf)) return null;
    if ([".doc", ".xls", ".ppt"].includes(ext)) {
      if (!(buf.length >= 4 && buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0)) {
        return null;
      }
    }
    if ([".txt", ".md", ".csv"].includes(ext)) {
      const sample = buf.subarray(0, Math.min(buf.length, 4096));
      if (sample.includes(0)) return null;
    }
    return byExt;
  }

  if (byExt.kind === "audio") return byExt;
  return null;
}

export function mediaSupportHint() {
  return "图片 jpg/png/gif/webp；视频 mp4/webm；音频 mp3/wav/m4a/aac/ogg/flac；文档 pdf/txt/md/csv/doc/docx/xls/xlsx/ppt/pptx";
}

export async function saveMediaBuffer(
  owner: MediaOwner,
  file: { buffer: Buffer; name: string; mime: string },
): Promise<MediaItem> {
  const sniffed = sniffKind(file.buffer, file.name, file.mime || "");
  if (!sniffed) throw new Error(`不支持的文件类型。${mediaSupportHint()}`);
  if (file.buffer.length > maxBytesFor(sniffed.kind)) {
    throw new Error(sizeError(sniffed.kind));
  }
  const ext = sniffed.ext;
  const cloud = objectStorageConfig();
  const asset = await prisma.mediaAsset.create({
    data: {
      kind: sniffed.kind,
      mime: sniffed.mime,
      name: file.name.slice(0, 120),
      size: file.buffer.length,
      ext,
      storage: cloud ? "s3" : "local",
      objectKey: "",
      ownerKind: owner.kind,
      ownerId: owner.id,
    },
  });
  const key = cloud ? objectKeyFor(asset.id, ext, cloud) : `${asset.id}${ext}`;
  try {
    if (cloud) {
      await putObject(cloud, key, file.buffer, sniffed.mime);
    } else {
      const dir = uploadDir();
      await mkdir(dir, { recursive: true });
      await pipeline(Readable.from(file.buffer), createWriteStream(path.join(dir, key)));
    }
    await prisma.mediaAsset.update({ where: { id: asset.id }, data: { objectKey: key } });
  } catch (err) {
    if (cloud) await deleteObject(cloud, key).catch(() => undefined);
    else await unlink(path.join(uploadDir(), key)).catch(() => undefined);
    await prisma.mediaAsset.delete({ where: { id: asset.id } }).catch(() => undefined);
    throw err;
  }
  return {
    id: asset.id,
    kind: sniffed.kind,
    url: publicMediaUrl(asset.id),
    mime: sniffed.mime,
    name: file.name.slice(0, 120),
  };
}

export async function saveMediaFiles(owner: MediaOwner, files: File[]) {
  const items: MediaItem[] = [];
  for (const file of files) {
    if (!file || file.size <= 0) continue;
    const buffer = Buffer.from(await file.arrayBuffer());
    items.push(await saveMediaBuffer(owner, { buffer, name: file.name, mime: file.type }));
    if (items.length >= MEDIA_MAX_ITEMS) break;
  }
  return items;
}

export function filesFromForm(form: FormData, field = "media") {
  return form.getAll(field).filter((v): v is File => typeof File !== "undefined" && v instanceof File && v.size > 0);
}

function assertAllowedKinds(items: MediaItem[], allowed: MediaKind[]) {
  for (const item of items) {
    if (!allowed.includes(item.kind)) {
      throw new Error(
        allowed === FEED_MEDIA_KINDS
          ? "社区动态只支持图片或视频"
          : `附件类型无效，允许：${allowed.join("、")}`,
      );
    }
  }
}

export async function resolveMediaInput(opts: {
  owner: MediaOwner;
  media?: unknown;
  mediaIds?: unknown;
  files?: File[];
  allowedKinds?: MediaKind[];
}): Promise<MediaItem[]> {
  const allowed = opts.allowedKinds ?? FEED_MEDIA_KINDS;
  const items: MediaItem[] = [];
  const ids = Array.isArray(opts.mediaIds)
    ? opts.mediaIds.map((x) => String(x).trim()).filter(Boolean)
    : [];
  if (ids.length) {
    const rows = await prisma.mediaAsset.findMany({
      where: {
        id: { in: ids.slice(0, MEDIA_MAX_ITEMS) },
        ownerKind: opts.owner.kind,
        ownerId: opts.owner.id,
      },
    });
    const byId = new Map(rows.map((r) => [r.id, r]));
    for (const id of ids) {
      const row = byId.get(id);
      if (!row) throw new Error("附件无效或不属于当前身份");
      const kind = isMediaKind(row.kind) ? row.kind : "image";
      items.push({
        id: row.id,
        kind,
        url: publicMediaUrl(row.id),
        mime: row.mime,
        name: row.name,
      });
    }
  }
  if (Array.isArray(opts.media)) {
    for (const raw of opts.media) {
      const item = normalizeMediaItem(raw);
      if (!item) {
        throw new Error(
          "media 项无效，需要 kind=image|video|audio|document 且 url 为 http(s) 或 /api/media/...",
        );
      }
      items.push(item);
    }
  }
  if (opts.files?.length) {
    items.push(...(await saveMediaFiles(opts.owner, opts.files)));
  }
  if (items.length > MEDIA_MAX_ITEMS) throw new Error(`附件最多 ${MEDIA_MAX_ITEMS} 个`);
  assertAllowedKinds(items, allowed);
  return items;
}

export function mediaDiskPath(id: string, ext: string, objectKey = "") {
  return path.join(uploadDir(), objectKey || `${id}${ext}`);
}
