"use client";

import { useState } from "react";

type ActionResult = { error?: string; ok?: boolean } | void;

export function ActionForm({
  action,
  children,
  className,
  successText,
}: {
  action: (formData: FormData) => Promise<ActionResult>;
  children: React.ReactNode;
  className?: string;
  successText?: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  return (
    <form
      action={async (fd) => {
        setError(null);
        setOk(false);
        const res = await action(fd);
        if (res && res.error) setError(res.error);
        else if (successText) setOk(true);
      }}
      className={className}
      encType="multipart/form-data"
    >
      {children}
      {error ? <p className="text-sm text-ginger-deep">{error}</p> : null}
      {ok && successText ? <p className="text-sm text-moss">{successText}</p> : null}
    </form>
  );
}
