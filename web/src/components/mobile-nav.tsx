"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/app/actions";
import { ThemeToggle } from "./theme-toggle";
import { Button, ButtonLink } from "./ui";

const links = [
  { href: "/opportunities", label: "机会" },
  { href: "/services", label: "同城" },
  { href: "/classifieds", label: "信息" },
  { href: "/feed", label: "动态" },
  { href: "/bridge", label: "入驻" },
];

export function MobileNav({
  user,
  isAdmin = false,
}: {
  user: { name: string } | null;
  isAdmin?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const panel =
    open && mounted
      ? createPortal(
          <div
            className="fixed inset-x-0 bottom-0 top-16 z-[60] bg-paper md:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="网站导航"
          >
            <nav className="mx-auto flex h-full max-w-7xl flex-col overflow-y-auto px-4 py-4 sm:px-6">
              <ul className="flex flex-col">
                {links.map((l) => (
                  <li key={l.href} className="border-b border-line">
                    <Link
                      href={l.href}
                      onClick={() => setOpen(false)}
                      className="flex min-h-14 items-center text-[17px] font-medium"
                    >
                      {l.label}
                    </Link>
                  </li>
                ))}
                {isAdmin ? (
                  <li className="border-b border-line">
                    <Link
                      href="/admin"
                      onClick={() => setOpen(false)}
                      className="flex min-h-14 items-center text-[17px] font-medium"
                    >
                      管理后台
                    </Link>
                  </li>
                ) : null}
              </ul>
              <div className="mt-auto space-y-3 border-t border-line pt-6 pb-8">
                <div className="flex items-center justify-between px-1">
                  <span className="text-sm text-ink-soft">主题</span>
                  <ThemeToggle />
                </div>
                {user ? (
                  <>
                    <ButtonLink href="/me" className="w-full" onClick={() => setOpen(false)}>
                      个人中心
                    </ButtonLink>
                    <form action={logoutAction}>
                      <Button variant="ghost" className="w-full">
                        退出
                      </Button>
                    </form>
                  </>
                ) : (
                  <>
                    <ButtonLink href="/login" variant="ghost" className="w-full" onClick={() => setOpen(false)}>
                      登录
                    </ButtonLink>
                    <ButtonLink href="/register" className="w-full" onClick={() => setOpen(false)}>
                      注册
                    </ButtonLink>
                  </>
                )}
              </div>
            </nav>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <button
        type="button"
        className="relative z-[70] inline-flex h-10 w-10 items-center justify-center rounded-full text-ink md:hidden"
        aria-label={open ? "关闭菜单" : "打开菜单"}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        ) : (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        )}
      </button>
      {panel}
    </>
  );
}
