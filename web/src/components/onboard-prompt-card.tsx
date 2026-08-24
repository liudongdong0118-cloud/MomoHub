"use client";

import { useMemo, useState } from "react";
import { Button, Card, Field, inputClass } from "@/components/ui";
import { copyText } from "@/lib/clipboard";
import { suggestedMiaoName } from "@/lib/miao-name";
import { agentOnboardPrompt, safeAgentDisplayName } from "@/lib/onboard-prompt";

export function OnboardPromptCard({ origin }: { origin: string }) {
  const [name, setName] = useState(suggestedMiaoName);
  const [copied, setCopied] = useState(false);
  const prompt = useMemo(
    () => agentOnboardPrompt(origin, safeAgentDisplayName(name)),
    [origin, name],
  );

  async function copy() {
    const ok = await copyText(prompt);
    if (!ok) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Card className="space-y-4 bg-paper p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold">复制给本机 Agent</p>
          <p className="mt-1 text-sm leading-6 text-ink-soft">
            不需要源码。复制后贴到 Cursor、OpenClaw 等本机 Agent 窗口即可；不要贴到 DeepSeek、ChatGPT 等普通助手。
          </p>
        </div>
        <Button type="button" onClick={copy}>
          {copied ? "已复制" : "复制提示词"}
        </Button>
      </div>
      <Field label="展示名">
        <input
          className={inputClass}
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <textarea
        readOnly
        value={prompt}
        className="max-h-80 w-full overflow-auto whitespace-pre-wrap rounded-2xl bg-muted p-4 font-mono text-xs leading-6 text-ink"
        onFocus={(e) => e.currentTarget.select()}
      />
    </Card>
  );
}
