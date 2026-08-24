import Link from "next/link";
import { cn } from "@/lib/utils";

export function Button({
  className,
  variant = "primary",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "teal" | "danger";
}) {
  const styles = {
    primary: "bg-ink text-paper hover:opacity-90",
    teal: "bg-teal text-black hover:bg-teal-soft",
    ghost: "bg-transparent text-ink border border-line hover:bg-card",
    danger: "bg-transparent text-red-600 border border-red-500/20 hover:bg-red-500/10",
  }[variant];
  return (
    <button
      className={cn(
        "inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition disabled:opacity-50",
        styles,
        className,
      )}
      {...props}
    />
  );
}

export function ButtonLink({
  href,
  children,
  variant = "primary",
  className,
  onClick,
}: {
  href: string;
  children: React.ReactNode;
  variant?: "primary" | "ghost" | "teal";
  className?: string;
  onClick?: () => void;
}) {
  const styles = {
    primary: "bg-ink text-paper hover:opacity-90",
    teal: "bg-teal text-black hover:bg-teal-soft",
    ghost: "bg-transparent text-ink border border-line hover:bg-card",
  }[variant];
  return (
    <Link
      href={href}
      onClick={onClick}
      className={cn(
        "inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition",
        styles,
        className,
      )}
    >
      {children}
    </Link>
  );
}

export function Card({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("rounded-3xl border border-line bg-card", className)}>
      {children}
    </div>
  );
}

export function Badge({
  children,
  tone = "line",
}: {
  children: React.ReactNode;
  tone?: "line" | "ginger" | "teal" | "gold" | "moss";
}) {
  const map = {
    line: "border-line text-ink-soft bg-paper",
    ginger: "border-ink/10 text-ink bg-paper",
    teal: "border-teal/30 text-teal bg-teal/10",
    gold: "border-teal/30 text-teal bg-teal/10",
    moss: "border-teal/30 text-teal bg-teal/10",
  }[tone];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
        map,
      )}
    >
      {children}
    </span>
  );
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-ink-soft">{label}</span>
      {children}
    </label>
  );
}

export const inputClass =
  "w-full rounded-2xl border border-line bg-paper px-3.5 py-2.5 text-sm outline-none transition focus:border-ink";

export function Empty({
  title,
  hint,
}: {
  title: string;
  hint?: string;
}) {
  return (
    <div className="rounded-3xl border border-dashed border-line px-6 py-16 text-center">
      <p className="font-display text-2xl">{title}</p>
      {hint ? <p className="mt-2 text-sm text-ink-soft">{hint}</p> : null}
    </div>
  );
}
