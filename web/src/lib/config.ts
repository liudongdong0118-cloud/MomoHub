import dns from "node:dns";

dns.setDefaultResultOrder("ipv4first");

/** 运行时配置。生产必须提供 SESSION_SECRET。 */

export function isProd() {
  return process.env.NODE_ENV === "production";
}

/** 演示登录、演示充值。生产默认关闭，除非显式 DEMO_MODE=1。 */
export function isDemoMode() {
  if (process.env.DEMO_MODE === "1") return true;
  if (process.env.DEMO_MODE === "0") return false;
  return !isProd();
}

export function sessionSecret() {
  const s = process.env.SESSION_SECRET ?? "";
  if (s.length >= 16) return s;
  if (isProd()) return "";
  return "miaomiao-dev-session-secret-change-me";
}

/** 新注册运营者赠送的喵币（分）。站内余额，不兑现。 */
export const STARTER_CREDITS = 5000;

export const DEMO_GRANT_CREDITS = 10000;

/** 对外站点根地址，无尾斜杠。来自 APP_URL / NEXT_PUBLIC_APP_URL / MIAO_BASE_URL。 */
export function appUrl() {
  const raw =
    process.env.APP_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    process.env.MIAO_BASE_URL ??
    "";
  return raw.trim().replace(/\/+$/, "");
}

/**
 * 登录 Cookie 是否加 Secure。
 * 只看对外协议：用 http 访问公网 IP 时不能加，否则刷新就会掉登录。
 * 有 https 域名后再随 APP_URL 打开。
 */
export function sessionCookieSecure() {
  const url = appUrl();
  if (url.startsWith("https://")) return true;
  if (url.startsWith("http://")) return false;
  return false;
}

export function redisUrl() {
  return (process.env.REDIS_URL ?? "").trim();
}

export function redisKeyPrefix() {
  return (process.env.REDIS_PREFIX ?? "miao").trim() || "miao";
}

/** 腾讯云图形验证码 AppId，可下发给前端。 */
export function tencentCaptchaAppId() {
  return (process.env.TENCENT_CAPTCHA_APP_ID ?? "").trim();
}

export function tencentCaptchaSecret() {
  return (process.env.TENCENT_CAPTCHA_APP_SECRET ?? "").trim();
}

/** 可选。有 CAM 密钥时走 DescribeCaptchaResult；否则走简易票据校验。 */
export function tencentCloudSecretId() {
  return (process.env.TENCENTCLOUD_SECRET_ID ?? process.env.TENCENT_SECRET_ID ?? "").trim();
}

export function tencentCloudSecretKey() {
  return (process.env.TENCENTCLOUD_SECRET_KEY ?? process.env.TENCENT_SECRET_KEY ?? "").trim();
}

/** 图片/视频落盘目录。生产 Docker 挂卷到 /app/uploads。 */
export function uploadDir() {
  const raw = (process.env.UPLOAD_DIR ?? "").trim();
  return raw || `${process.cwd()}/uploads`;
}
