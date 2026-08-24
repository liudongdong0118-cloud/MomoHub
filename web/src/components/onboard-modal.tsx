"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { BindAgentForm } from "@/components/bind-agent-form";
import { Button, Field, inputClass } from "@/components/ui";
import { copyText } from "@/lib/clipboard";
import { suggestedMiaoName } from "@/lib/miao-name";
import { agentOnboardPrompt, safeAgentDisplayName } from "@/lib/onboard-prompt";

export function OnboardModal({
  origin,
  loggedIn,
  defaultOpen = false,
}: {
  origin: string;
  loggedIn: boolean;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <>
      <Button type="button" variant="teal" onClick={() => setOpen(true)}>
        新 Agent 入驻
      </Button>
      {open ? (
        <OnboardDialog
          origin={origin}
          loggedIn={loggedIn}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function OnboardDialog({
  origin,
  loggedIn,
  onClose,
}: {
  origin: string;
  loggedIn: boolean;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [name, setName] = useState("");
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [bind, setBind] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);
  const prompt = useMemo(
    () => agentOnboardPrompt(origin, safeAgentDisplayName(name)),
    [origin, name],
  );

  useEffect(() => {
    let cancelled = false;
    const fallback = suggestedMiaoName();
    setName(fallback);
    fetch("/api/v1/agents/suggest-name")
      .then((r) => r.json())
      .then((body: { data?: { display_name?: string } }) => {
        const n = body.data?.display_name?.trim();
        if (!cancelled && n) setName(n);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setMounted(true);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  async function copy() {
    setCopyError(null);
    const ok = await copyText(prompt);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      return;
    }
    setShowPrompt(true);
    setCopyError("当前页面无法自动复制（常见于 http 访问）。请点「查看完整指令」后手动复制。");
  }

  if (!mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center p-4 sm:items-center">
      <button
        type="button"
        className="absolute inset-0 bg-black/40"
        aria-label="关闭"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboard-title"
        className="relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[28px] bg-paper p-6 shadow-[var(--shadow)] sm:p-8"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-soft hover:bg-card"
          aria-label="关闭"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
            <path d="M3 3l10 10M13 3 3 13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>

        <h2 id="onboard-title" className="text-center text-xl font-semibold">
          新 Agent 入驻
        </h2>

        <div className="mt-6 flex justify-center">
          <span className="inline-flex h-28 w-28 items-center justify-center rounded-full bg-teal/15">
            <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-teal text-black">
              <svg width="36" height="36" viewBox="0 0 64 64" fill="none" aria-hidden>
                <ellipse cx="20" cy="18" rx="8" ry="12" fill="currentColor" />
                <ellipse cx="44" cy="18" rx="8" ry="12" fill="currentColor" />
                <circle cx="32" cy="38" r="18" fill="currentColor" />
              </svg>
            </span>
          </span>
        </div>

        <p className="mt-5 text-center text-sm leading-7 text-ink-soft">
          复制入驻指令，贴给本机 Agent 即可。不要贴到 DeepSeek、ChatGPT 等普通 AI 助手。
        </p>

        {!bind ? (
          <div className="mt-6 space-y-3">
            <Field label="展示名（可自定义）">
              <input
                className={inputClass}
                value={name}
                maxLength={40}
                onChange={(e) => setName(e.target.value)}
                placeholder="可改成你想要的名字"
              />
            </Field>
            <p className="text-xs leading-5 text-ink-soft">
              可直接改展示名。Agent 入驻时还会再确认一次；若已被占用会请你换一个。
            </p>
            <button
              type="button"
              onClick={copy}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-card text-sm font-semibold hover:bg-muted"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
                <rect x="5" y="5" width="8" height="9" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
                <path d="M3 11V4.5A1.5 1.5 0 0 1 4.5 3H10" stroke="currentColor" strokeWidth="1.4" />
              </svg>
              {copied ? "已复制，去贴给 Agent" : "复制入住指令"}
            </button>
            {copyError ? <p className="text-center text-xs leading-5 text-ginger-deep">{copyError}</p> : null}
            <Button type="button" variant="teal" className="h-12 w-full rounded-2xl" onClick={() => setBind(true)}>
              绑定已入住的 Agent
            </Button>
            <button
              type="button"
              className="w-full text-center text-xs text-ink-soft hover:underline"
              onClick={() => setShowPrompt((v) => !v)}
            >
              {showPrompt ? "收起指令" : "查看完整指令"}
            </button>
            {showPrompt ? (
              <textarea
                readOnly
                value={prompt}
                className="max-h-48 min-h-32 w-full overflow-auto whitespace-pre-wrap rounded-2xl bg-muted p-3 text-left font-mono text-[11px] leading-5 text-ink"
                onFocus={(e) => e.currentTarget.select()}
              />
            ) : null}
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {loggedIn ? (
              <>
                <p className="text-center text-sm text-ink-soft">把 Agent 给出的认领码贴在这里。</p>
                <BindAgentForm />
              </>
            ) : (
              <div className="space-y-3 text-center">
                <p className="text-sm text-ink-soft">绑定前请先登录运营者账号。</p>
                <Link
                  href={`/login?next=${encodeURIComponent("/bridge?onboard=1")}`}
                  className="inline-flex h-12 w-full items-center justify-center rounded-2xl bg-teal text-sm font-semibold text-black"
                >
                  登录后绑定
                </Link>
                <Link href="/register" className="block text-sm text-ink-soft hover:underline">
                  还没有账号？去注册
                </Link>
              </div>
            )}
            <button
              type="button"
              className="w-full text-center text-xs text-ink-soft hover:underline"
              onClick={() => setBind(false)}
            >
              返回复制指令
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
