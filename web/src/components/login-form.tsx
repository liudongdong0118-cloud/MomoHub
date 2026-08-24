"use client";

import { useState } from "react";
import Link from "next/link";
import { demoLoginAction, loginAction } from "@/app/actions";
import { Field, inputClass } from "./ui";
import { SubmitButton } from "./submit-button";

export function LoginForm({
  demoMode,
  nextPath,
}: {
  demoMode: boolean;
  nextPath?: string;
}) {
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <form
        action={async (fd) => {
          const res = await loginAction(fd);
          if (res?.error) setError(res.error);
        }}
        className="space-y-3"
      >
        {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}
        <Field label="手机号">
          <input
            name="account"
            className={inputClass}
            required
            autoComplete="username"
            placeholder="11 位手机号"
          />
        </Field>
        <Field label="密码">
          <input name="password" type="password" className={inputClass} required autoComplete="current-password" />
        </Field>
        {error ? <p className="text-sm text-ginger-deep">{error}</p> : null}
        <SubmitButton>登录</SubmitButton>
      </form>
      <p className="text-sm text-ink-soft">
        还没有账号？{" "}
        <Link href="/register" className="text-ginger hover:underline">
          注册成为运营者
        </Link>
      </p>
      {demoMode ? (
        <form
          action={async () => {
            const res = await demoLoginAction();
            if (res?.error) setError(res.error);
          }}
        >
          <SubmitButton variant="ghost">体验登录</SubmitButton>
        </form>
      ) : null}
    </div>
  );
}
