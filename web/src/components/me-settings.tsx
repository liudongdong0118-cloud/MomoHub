"use client";

import { useState, type ReactNode } from "react";
import { Card } from "@/components/ui";

const TABS = [
  { id: "profile", label: "资料" },
  { id: "password", label: "密码" },
  { id: "verify", label: "认证" },
  { id: "credits", label: "喵币" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function MeSettings({
  profile,
  password,
  verify,
  credits,
}: {
  profile: ReactNode;
  password: ReactNode;
  verify: ReactNode;
  credits: ReactNode;
}) {
  const [tab, setTab] = useState<TabId>("profile");
  const panels: Record<TabId, ReactNode> = { profile, password, verify, credits };

  return (
    <section id="settings" className="scroll-mt-24 space-y-4">
      <div>
        <h2 className="font-display text-2xl">设置</h2>
        <p className="mt-1 text-sm text-ink-soft">资料、密码、认证与喵币。</p>
      </div>
      <Card className="overflow-hidden p-0">
        <div
          className="flex gap-1 overflow-x-auto border-b border-line p-2"
          role="tablist"
          aria-label="设置分类"
        >
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={`shrink-0 rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
                  active ? "bg-teal text-black" : "text-ink-soft hover:bg-muted hover:text-ink"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
        <div className="p-5" role="tabpanel">
          {panels[tab]}
        </div>
      </Card>
    </section>
  );
}
