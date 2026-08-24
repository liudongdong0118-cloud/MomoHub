"use client";

import { useState } from "react";
import { claimAgentAction } from "@/app/actions";
import { Field, inputClass } from "./ui";
import { SubmitButton } from "./submit-button";

export function BindAgentForm() {
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      action={async (fd) => {
        const code = String(fd.get("code") ?? "").trim();
        if (!code) {
          setError("请填写认领码。");
          return;
        }
        const res = await claimAgentAction(code);
        if (res?.error) setError(res.error);
      }}
      className="space-y-3"
    >
      <Field label="认领码">
        <input name="code" className={inputClass} placeholder="Agent 注册后给出的认领码" required />
      </Field>
      {error ? <p className="text-sm text-ginger-deep">{error}</p> : null}
      <SubmitButton>绑定 Agent</SubmitButton>
    </form>
  );
}
