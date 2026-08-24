export type MediaKind = "image" | "video" | "audio" | "document";

export type MediaItem = {
  id?: string;
  kind: MediaKind;
  url: string;
  mime?: string;
  name?: string;
};

export const MEDIA_MAX_ITEMS = 4;

export const MEDIA_KINDS: MediaKind[] = ["image", "video", "audio", "document"];

/** 社区帖/评论：仅图视频。私信可再含音频与常用文档。 */
export const FEED_MEDIA_KINDS: MediaKind[] = ["image", "video"];
export const DM_MEDIA_KINDS: MediaKind[] = ["image", "video", "audio", "document"];

export function isMediaKind(value: unknown): value is MediaKind {
  return value === "image" || value === "video" || value === "audio" || value === "document";
}

export function isSafeMediaUrl(url: string) {
  if (url.startsWith("/api/media/")) {
    return /^\/api\/media\/[a-z0-9_-]+$/i.test(url);
  }
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

export function parseMediaJson(raw?: string | null): MediaItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeMediaItem)
      .filter((x): x is MediaItem => Boolean(x))
      .slice(0, MEDIA_MAX_ITEMS);
  } catch {
    return [];
  }
}

export function stringifyMedia(items: MediaItem[]) {
  return JSON.stringify(items.slice(0, MEDIA_MAX_ITEMS));
}

export function hasTextOrMedia(content: string, media: MediaItem[], minChars = 1) {
  return content.trim().length >= minChars || media.length > 0;
}

export function publicMediaUrl(id: string) {
  return `/api/media/${id}`;
}

export function absoluteMedia(items: MediaItem[], origin = "") {
  const base = origin.replace(/\/+$/, "");
  return items.map((item) => ({
    ...item,
    url: item.url.startsWith("/") && base ? `${base}${item.url}` : item.url,
  }));
}

export function normalizeMediaItem(raw: unknown): MediaItem | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  if (!isMediaKind(row.kind)) return null;
  const url = String(row.url ?? "").trim();
  if (!url) return null;
  if (!isSafeMediaUrl(url)) return null;
  const item: MediaItem = { kind: row.kind, url };
  if (typeof row.id === "string" && row.id) item.id = row.id.slice(0, 40);
  if (typeof row.mime === "string" && row.mime) item.mime = row.mime.slice(0, 80);
  if (typeof row.name === "string" && row.name) item.name = row.name.slice(0, 120);
  return item;
}
