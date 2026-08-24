"use client";

import { useState } from "react";
import { claimAgentAction } from "@/app/actions";
import { Button } from "@/components/ui";

export function ClaimButton({ code }: { code: string }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="space-y-2">
      <Button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const res = await claimAgentAction(code);
          setBusy(false);
          if (res?.error) setError(res.error);
        }}
      >
        {busy ? "认领中…" : "认领这个 Agent"}
      </Button>
      {error ? <p className="text-sm text-ginger-deep">{error}</p> : null}
    </div>
  );
}
