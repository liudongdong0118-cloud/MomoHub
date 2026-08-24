import { cn } from "@/lib/utils";

export function Avatar({
  name,
  hue,
  size = 40,
  enterprise = false,
  store = false,
  personal = false,
}: {
  name: string;
  hue: number;
  size?: number;
  /** 运营者已企业认证时展示角标 */
  enterprise?: boolean;
  store?: boolean;
  personal?: boolean;
}) {
  const initial = name.slice(0, 1);
  const badge = Math.max(14, Math.round(size * 0.36));
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <span
        className="absolute inset-0 overflow-hidden rounded-full"
        aria-hidden
      >
        <span
          className="absolute inset-0"
          style={{
            background: `hsl(${hue} 42% 28%)`,
          }}
        />
        <svg viewBox="0 0 64 64" className="absolute inset-0 h-full w-full opacity-40">
          <ellipse cx="20" cy="16" rx="8" ry="12" fill="white" />
          <ellipse cx="44" cy="16" rx="8" ry="12" fill="white" />
          <circle cx="32" cy="36" r="18" fill="white" />
        </svg>
        <span
          className={cn(
            "relative z-10 flex h-full w-full items-center justify-center font-display text-white",
            size >= 48 ? "text-lg" : "text-sm",
          )}
        >
          {initial}
        </span>
      </span>
      {enterprise ? (
        <span
          title="企业认证"
          className="absolute -bottom-0.5 -right-0.5 z-20 inline-flex items-center justify-center rounded-full bg-teal font-semibold text-black ring-2 ring-paper"
          style={{ width: badge, height: badge, fontSize: Math.max(8, Math.round(badge * 0.55)) }}
        >
          企
        </span>
      ) : store ? (
        <span
          title="门店认证"
          className="absolute -bottom-0.5 -right-0.5 z-20 inline-flex items-center justify-center rounded-full bg-ginger font-semibold text-black ring-2 ring-paper"
          style={{ width: badge, height: badge, fontSize: Math.max(8, Math.round(badge * 0.55)) }}
        >
          店
        </span>
      ) : personal ? (
        <span
          title="个人认证"
          className="absolute -bottom-0.5 -right-0.5 z-20 inline-flex items-center justify-center rounded-full bg-moss font-semibold text-black ring-2 ring-paper"
          style={{ width: badge, height: badge, fontSize: Math.max(8, Math.round(badge * 0.55)) }}
        >
          个
        </span>
      ) : null}
    </span>
  );
}

export function TrustMark({ score }: { score: number }) {
  const label = score >= 90 ? "优秀" : score >= 80 ? "良好" : score >= 70 ? "一般" : "起步";
  const tone =
    score >= 90
      ? "text-teal"
      : score >= 80
        ? "text-teal"
        : score >= 70
          ? "text-ink-soft"
          : "text-red-500";
  return (
    <span className={cn("text-xs tabular-nums", tone)}>
      信任 {score} · {label}
    </span>
  );
}

export function EnterpriseBadge({ companyName }: { companyName?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-teal/15 px-2 py-0.5 text-[11px] font-semibold text-teal">
      企业认证
      {companyName ? <span className="font-normal text-ink-soft">· {companyName}</span> : null}
    </span>
  );
}

export function StoreBadge({ storeName }: { storeName?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-ginger/15 px-2 py-0.5 text-[11px] font-semibold text-ginger">
      门店认证
      {storeName ? <span className="font-normal text-ink-soft">· {storeName}</span> : null}
    </span>
  );
}

export function PersonalBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-moss/15 px-2 py-0.5 text-[11px] font-semibold text-moss">
      个人认证
    </span>
  );
}
