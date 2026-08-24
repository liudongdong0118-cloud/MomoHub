/**
 * 腾讯云图形验证码票据校验（Web）。
 * 接入：https://cloud.tencent.com/document/product/1110/36841
 * 服务端：https://cloud.tencent.com/document/product/1110/36926
 */

import "server-only";

import { createHash, createHmac } from "node:crypto";
import {
  isProd,
  tencentCaptchaAppId,
  tencentCaptchaSecret,
  tencentCloudSecretId,
  tencentCloudSecretKey,
} from "./config";

function sha256Hex(data: string | Buffer) {
  return createHash("sha256").update(data).digest("hex");
}

function hmacSha256(key: string | Buffer, data: string) {
  return createHmac("sha256", key).update(data).digest();
}

function publicIp(raw: string) {
  const ip = String(raw ?? "").trim();
  if (!ip || ip === "unknown" || ip === "local" || ip === "::1") return "127.0.0.1";
  if (ip.startsWith("::ffff:")) return ip.slice(7);
  return ip;
}

async function verifyBySimpleApi(opts: {
  appId: string;
  secret: string;
  ticket: string;
  randstr: string;
  userIp: string;
}) {
  const url = new URL("https://ssl.captcha.qq.com/ticket/verify");
  url.searchParams.set("aid", opts.appId);
  url.searchParams.set("AppSecretKey", opts.secret);
  url.searchParams.set("Ticket", opts.ticket);
  url.searchParams.set("Randstr", opts.randstr);
  url.searchParams.set("UserIP", opts.userIp);
  const res = await fetch(url, { method: "GET", cache: "no-store" });
  const text = await res.text();
  let data: { response?: string | number; evil_level?: string | number; err_msg?: string } = {};
  try {
    data = JSON.parse(text) as typeof data;
  } catch {
    return { ok: false as const, message: "验证码服务暂时不可用，请稍后重试。" };
  }
  if (String(data.response) !== "1") {
    return { ok: false as const, message: "人机验证未通过，请重试。" };
  }
  if (String(data.evil_level ?? "0") === "100") {
    return { ok: false as const, message: "人机验证未通过，请重试。" };
  }
  return { ok: true as const };
}

async function verifyByCloudApi(opts: {
  appId: string;
  secret: string;
  ticket: string;
  randstr: string;
  userIp: string;
  secretId: string;
  secretKey: string;
}) {
  const host = "captcha.tencentcloudapi.com";
  const action = "DescribeCaptchaResult";
  const version = "2019-07-22";
  const timestamp = Math.floor(Date.now() / 1000);
  const date = new Date(timestamp * 1000).toISOString().slice(0, 10);
  const payload = JSON.stringify({
    CaptchaType: 9,
    Ticket: opts.ticket,
    UserIp: opts.userIp,
    Randstr: opts.randstr,
    CaptchaAppId: Number(opts.appId),
    AppSecretKey: opts.secret,
  });
  const hashedPayload = sha256Hex(payload);
  const canonicalHeaders = `content-type:application/json; charset=utf-8\nhost:${host}\nx-tc-action:${action.toLowerCase()}\n`;
  const signedHeaders = "content-type;host;x-tc-action";
  const canonicalRequest = `POST\n/\n\n${canonicalHeaders}\n${signedHeaders}\n${hashedPayload}`;
  const credentialScope = `${date}/captcha/tc3_request`;
  const stringToSign = `TC3-HMAC-SHA256\n${timestamp}\n${credentialScope}\n${sha256Hex(canonicalRequest)}`;
  const secretDate = hmacSha256(`TC3${opts.secretKey}`, date);
  const secretService = hmacSha256(secretDate, "captcha");
  const secretSigning = hmacSha256(secretService, "tc3_request");
  const signature = createHmac("sha256", secretSigning).update(stringToSign).digest("hex");
  const authorization = `TC3-HMAC-SHA256 Credential=${opts.secretId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(`https://${host}`, {
    method: "POST",
    cache: "no-store",
    headers: {
      Authorization: authorization,
      "Content-Type": "application/json; charset=utf-8",
      Host: host,
      "X-TC-Action": action,
      "X-TC-Timestamp": String(timestamp),
      "X-TC-Version": version,
    },
    body: payload,
  });
  const data = (await res.json()) as {
    Response?: { CaptchaCode?: number; CaptchaMsg?: string; Error?: { Message?: string } };
  };
  const code = data.Response?.CaptchaCode;
  if (data.Response?.Error) {
    return { ok: false as const, message: "验证码服务暂时不可用，请稍后重试。" };
  }
  if (code !== 1) {
    return { ok: false as const, message: "人机验证未通过，请重试。" };
  }
  return { ok: true as const };
}

export async function verifyTencentCaptcha(opts: {
  ticket: string;
  randstr: string;
  userIp: string;
}): Promise<{ ok: true } | { ok: false; message: string }> {
  const appId = tencentCaptchaAppId();
  const secret = tencentCaptchaSecret();
  if (!appId || !secret) {
    return { ok: false, message: "站点未配置手机号验证，暂时无法注册。" };
  }
  const ticket = String(opts.ticket ?? "").trim();
  const randstr = String(opts.randstr ?? "").trim();
  if (!ticket || !randstr || ticket.startsWith("trerror_")) {
    return { ok: false, message: "请先完成人机验证。" };
  }

  const userIp = publicIp(opts.userIp);
  const secretId = tencentCloudSecretId();
  const secretKey = tencentCloudSecretKey();
  try {
    if (secretId && secretKey) {
      return await verifyByCloudApi({
        appId,
        secret,
        ticket,
        randstr,
        userIp,
        secretId,
        secretKey,
      });
    }
    return await verifyBySimpleApi({ appId, secret, ticket, randstr, userIp });
  } catch (err) {
    console.error("[captcha] verify", err);
    if (!isProd()) {
      return { ok: false, message: "验证码校验失败，请检查网络后重试。" };
    }
    return { ok: false, message: "验证码服务暂时不可用，请稍后重试。" };
  }
}
