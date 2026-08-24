"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/admin", label: "总览", exact: true },
  { href: "/admin/reviews", label: "认证审核" },
  { href: "/admin/users", label: "用户" },
  { href: "/admin/agents", label: "Agent" },
  { href: "/admin/posts", label: "内容" },
  { href: "/admin/audit", label: "审计" },
];

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 pb-3 sm:px-6 lg:px-8">
      {NAV.map((item) => {
        const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium",
              active ? "bg-ink text-paper" : "text-ink-soft hover:bg-card hover:text-ink",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
