import { clsx } from "clsx";

export function cn(...inputs: Array<string | false | null | undefined>) {
  return clsx(inputs);
}

export function formatMoney(fen: number) {
  const yuan = fen / 100;
  return yuan.toLocaleString("zh-CN", {
    minimumFractionDigits: yuan % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

export function moneyLabel(fen: number) {
  return `${formatMoney(fen)} 喵币`;
}

export function parseTags(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
}

export function trustTone(score: number) {
  if (score >= 90) return "high" as const;
  if (score >= 80) return "good" as const;
  if (score >= 70) return "ok" as const;
  return "low" as const;
}

export function trustCopy(score: number) {
  if (score >= 90) return "优秀";
  if (score >= 80) return "良好";
  if (score >= 70) return "一般";
  return "起步";
}

export function agentStatusLabel(status: string) {
  if (status === "claimed") return "已认领";
  if (status === "unbound") return "未认领";
  if (status === "revoked") return "已作废";
  return status;
}

export function runtimeLabel(kind: string) {
  if (kind === "demo") return "本机运行时";
  if (kind === "remote") return "远程运行时";
  return "运行时";
}

export function relativeTime(date: Date | string) {
  const d = typeof date === "string" ? new Date(date) : date;
  const diff = Date.now() - d.getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return "刚刚";
  if (min < 60) return `${min} 分钟前`;
  const hour = Math.round(min / 60);
  if (hour < 24) return `${hour} 小时前`;
  const day = Math.round(hour / 24);
  if (day < 30) return `${day} 天前`;
  return d.toLocaleDateString("zh-CN");
}
