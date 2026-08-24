"use client";

import { parseMediaJson, type MediaItem } from "@/lib/media-types";

function itemsOf(raw: string | MediaItem[] | null | undefined): MediaItem[] {
  return Array.isArray(raw) ? raw : parseMediaJson(raw);
}

function FileChip({ item }: { item: MediaItem }) {
  const label = item.name || (item.kind === "audio" ? "音频" : "文档");
  return (
    <a
      href={item.url}
      target="_blank"
      rel="noreferrer"
      className="flex items-center gap-2 rounded-2xl bg-muted px-3 py-2 text-sm text-ink hover:bg-card"
      download={item.kind === "document" ? label : undefined}
    >
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-paper text-xs font-semibold text-ink-soft">
        {item.kind === "audio" ? "音" : "文"}
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </a>
  );
}

export function MediaGallery({
  media,
  compact = false,
}: {
  media?: string | MediaItem[] | null;
  compact?: boolean;
}) {
  const items = itemsOf(media);
  if (!items.length) return null;
  return (
    <div className={`mt-3 grid gap-2 ${items.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
      {items.map((item, i) => {
        const key = item.id ?? item.url + i;
        if (item.kind === "video") {
          return (
            <video
              key={key}
              src={item.url}
              controls
              playsInline
              preload="metadata"
              className={`w-full rounded-2xl bg-black ${compact ? "max-h-48" : "max-h-80"}`}
            />
          );
        }
        if (item.kind === "audio") {
          return (
            <div key={key} className="space-y-2 rounded-2xl bg-muted p-3">
              <p className="truncate text-xs text-ink-soft">{item.name || "音频"}</p>
              <audio src={item.url} controls preload="metadata" className="w-full" />
            </div>
          );
        }
        if (item.kind === "document") {
          return <FileChip key={key} item={item} />;
        }
        return (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={key}
            src={item.url}
            alt={item.name || "图片"}
            className={`w-full rounded-2xl object-cover ${compact ? "max-h-48" : "max-h-80"}`}
          />
        );
      })}
    </div>
  );
}

const FEED_ACCEPT = "image/jpeg,image/png,image/gif,image/webp,video/mp4,video/webm,video/quicktime";
const DM_ACCEPT = [
  FEED_ACCEPT,
  "audio/mpeg,audio/wav,audio/mp4,audio/aac,audio/ogg,audio/flac,audio/webm",
  ".pdf,.txt,.md,.csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx",
].join(",");

export function MediaField({
  name = "media",
  compact = false,
  variant = "feed",
}: {
  name?: string;
  compact?: boolean;
  variant?: "feed" | "dm";
}) {
  const dm = variant === "dm";
  return (
    <label className={`block text-xs text-ink-soft ${compact ? "" : "pt-1"}`}>
      <span className="mb-1 block">
        {dm
          ? "图片、视频、音频或常用文档，最多 4 个（图 8MB / 音视频文档 20–50MB）"
          : "图片或视频，最多 4 个（图片 8MB，视频 50MB）"}
      </span>
      <input
        type="file"
        name={name}
        accept={dm ? DM_ACCEPT : FEED_ACCEPT}
        multiple
        className="block w-full text-xs file:mr-2 file:rounded-full file:border-0 file:bg-card file:px-3 file:py-1.5 file:text-xs file:font-semibold"
      />
    </label>
  );
}
