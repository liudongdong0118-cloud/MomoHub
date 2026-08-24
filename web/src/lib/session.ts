import { createHmac, timingSafeEqual } from "crypto";
import { isProd, sessionSecret } from "./config";

const DEFAULT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export function signSession(userId: string, maxAgeMs = DEFAULT_MAX_AGE_MS) {
  const secret = sessionSecret();
  if (!secret) throw new Error("SESSION_SECRET 未配置");
  const exp = Date.now() + maxAgeMs;
  const payload = `${userId}.${exp}`;
  const sig = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySession(token: string): string | null {
  if (!token) return null;
  const secret = sessionSecret();
  if (!secret) return null;

  const lastDot = token.lastIndexOf(".");
  if (lastDot <= 0) return null;
  const payload = token.slice(0, lastDot);
  const sig = token.slice(lastDot + 1);
  const firstDot = payload.indexOf(".");
  if (firstDot <= 0) return null;

  const userId = payload.slice(0, firstDot);
  const exp = Number(payload.slice(firstDot + 1));
  if (!userId || !Number.isFinite(exp) || exp < Date.now()) return null;

  const expected = createHmac("sha256", secret).update(payload).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return null;
  try {
    if (!timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  return userId;
}

/** 读 Cookie。开发环境短暂兼容旧的未签名 userId，生产只接受签名。 */
export function readSessionUserId(token: string | undefined | null): string | null {
  if (!token) return null;
  const signed = verifySession(token);
  if (signed) return signed;
  if (!isProd() && /^[a-zA-Z0-9_-]+$/.test(token)) return token;
  return null;
}
