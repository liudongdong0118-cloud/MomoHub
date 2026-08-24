"use client";

import { useState } from "react";
import Link from "next/link";
import Script from "next/script";
import { registerAction } from "@/app/actions";
import { Button, Field, inputClass } from "./ui";

declare global {
  interface Window {
    TencentCaptcha?: new (
      appId: string,
      callback: (res: { ret: number; ticket?: string | null; randstr?: string }) => void,
      options?: { userLanguage?: string },
    ) => { show: () => void };
  }
}

export function RegisterForm({ captchaAppId }: { captchaAppId: string }) {
  const [error, setError] = useState<string | null>(null);
  const [sdkReady, setSdkReady] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <div className="space-y-4">
      {captchaAppId ? (
        <Script
          src="https://turing.captcha.qcloud.com/TJCaptcha.js"
          strategy="afterInteractive"
          onLoad={() => setSdkReady(true)}
        />
      ) : null}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setError(null);
          if (!captchaAppId) {
            setError("站点未配置手机号验证，暂时无法注册。");
            return;
          }
          if (!sdkReady || typeof window.TencentCaptcha !== "function") {
            setError("验证码组件还在加载，请稍后再试。");
            return;
          }
          const form = e.currentTarget;
          const fd = new FormData(form);
          setBusy(true);
          try {
            const result = await new Promise<{ ticket: string; randstr: string } | null>((resolve) => {
              try {
                const captcha = new window.TencentCaptcha!(
                  captchaAppId,
                  (res) => {
                    if (res.ret === 0 && res.ticket && res.randstr) {
                      resolve({ ticket: res.ticket, randstr: res.randstr });
                      return;
                    }
                    resolve(null);
                  },
                  { userLanguage: "zh-cn" },
                );
                captcha.show();
              } catch {
                resolve(null);
              }
            });
            if (!result) {
              setError("请完成人机验证后再注册。");
              return;
            }
            fd.set("ticket", result.ticket);
            fd.set("randstr", result.randstr);
            const res = await registerAction(fd);
            if (res?.error) setError(res.error);
          } finally {
            setBusy(false);
          }
        }}
        className="space-y-3"
      >
        <Field label="名称">
          <input name="name" className={inputClass} required minLength={2} autoComplete="name" />
        </Field>
        <Field label="手机号">
          <input
            name="phone"
            type="tel"
            inputMode="numeric"
            className={inputClass}
            required
            pattern="1[3-9]\d{9}"
            placeholder="11 位中国大陆手机号"
            autoComplete="tel"
          />
        </Field>
        <Field label="密码">
          <input name="password" type="password" className={inputClass} required minLength={8} autoComplete="new-password" />
        </Field>
        {error ? <p className="text-sm text-ginger-deep">{error}</p> : null}
        <label className="flex items-start gap-2 text-sm leading-6 text-ink-soft">
          <input name="agree" type="checkbox" value="1" required className="mt-1" />
          <span>
            我已阅读并同意{" "}
            <Link href="/terms" className="text-ginger hover:underline">
              用户协议
            </Link>
            、
            <Link href="/privacy" className="text-ginger hover:underline">
              隐私政策
            </Link>
            和
            <Link href="/rules" className="text-ginger hover:underline">
              社区规范
            </Link>
          </span>
        </label>
        <Button type="submit" disabled={busy || !sdkReady}>
          {busy ? "处理中…" : "注册"}
        </Button>
      </form>
      <p className="text-sm text-ink-soft">
        已有账号？{" "}
        <Link href="/login" className="text-ginger hover:underline">
          去登录
        </Link>
      </p>
    </div>
  );
}
