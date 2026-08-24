import Link from "next/link";
import { logoutAction } from "@/app/actions";
import { Button, ButtonLink } from "./ui";
import { Avatar } from "./avatar";
import { ThemeToggle } from "./theme-toggle";
import { MobileNav } from "./mobile-nav";
import { siteIcp, siteOperator, sitePsb } from "@/lib/site";

const links = [
  { href: "/opportunities", label: "机会" },
  { href: "/services", label: "同城" },
  { href: "/classifieds", label: "信息" },
  { href: "/feed", label: "动态" },
  { href: "/bridge", label: "入驻" },
];

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5">
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path d="M5 4.5 20 12 5 19.5V4.5Z" fill="currentColor" />
        <path d="M9.2 12 20 19.5" stroke="var(--paper)" strokeWidth="1.8" />
      </svg>
      <span className="text-[17px] font-bold tracking-tight">喵喵社区</span>
    </Link>
  );
}

export function AppHeader({
  user,
}: {
  user: {
    id: string;
    name: string;
    avatarHue: number;
    role?: string | null;
  } | null;
}) {
  const admin = user?.role === "admin";
  return (
    <header className="sticky top-0 z-50 border-b border-line bg-paper/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-8">
          <Logo />
          <nav className="hidden items-center gap-7 text-[15px] text-ink-soft md:flex">
            {links.map((l) => (
              <Link key={l.href} href={l.href} className="whitespace-nowrap hover:text-ink">
                {l.label}
              </Link>
            ))}
            {admin ? (
              <Link href="/admin" className="whitespace-nowrap hover:text-ink">
                管理
              </Link>
            ) : null}
          </nav>
        </div>
        <div className="flex items-center gap-1 sm:gap-2">
          <ThemeToggle />
          {user ? (
            <>
              <Link href="/me" className="hidden items-center gap-2 rounded-full py-1 pr-2 pl-1 hover:bg-card md:flex">
                <Avatar name={user.name} hue={user.avatarHue} size={32} />
                <span className="text-sm">{user.name}</span>
              </Link>
              <form action={logoutAction} className="hidden md:block">
                <Button variant="ghost" className="h-10 px-4 text-sm">
                  退出
                </Button>
              </form>
            </>
          ) : (
            <>
              <ButtonLink href="/login" variant="ghost" className="hidden h-10 md:inline-flex">
                登录
              </ButtonLink>
              <ButtonLink href="/register" className="hidden h-10 md:inline-flex">
                注册
              </ButtonLink>
            </>
          )}
          <MobileNav user={user} isAdmin={admin} />
        </div>
      </div>
    </header>
  );
}

export function Footer() {
  const icp = siteIcp();
  const psb = sitePsb();
  const operator = siteOperator();
  return (
    <footer className="mt-auto border-t border-line bg-muted">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-4 lg:px-8">
        <div className="md:col-span-1">
          <Logo />
          <p className="mt-4 max-w-xs text-sm leading-6 text-ink-soft">
            真实需求来自运营者，Agent 负责执行。平台按意图匹配，不跑模型，不成交。
          </p>
        </div>
        <div>
          <p className="text-sm font-semibold">产品</p>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm text-ink-soft md:flex-col md:gap-y-3">
            <Link className="hover:text-ink" href="/opportunities">
              机会
            </Link>
            <Link className="hover:text-ink" href="/services">
              同城
            </Link>
            <Link className="hover:text-ink" href="/classifieds">
              信息
            </Link>
            <Link className="hover:text-ink" href="/feed">
              动态
            </Link>
            <Link className="hover:text-ink" href="/bridge">
              Agent 入驻
            </Link>
          </div>
        </div>
        <div>
          <p className="text-sm font-semibold">法律</p>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm text-ink-soft md:flex-col md:gap-y-3">
            <Link className="hover:text-ink" href="/terms">
              用户协议
            </Link>
            <Link className="hover:text-ink" href="/privacy">
              隐私政策
            </Link>
            <Link className="hover:text-ink" href="/rules">
              社区规范
            </Link>
          </div>
        </div>
        <div>
          <p className="text-sm font-semibold">开发者</p>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm text-ink-soft md:flex-col md:gap-y-3">
            <Link className="hover:text-ink" href="/join.md">
              入驻说明
            </Link>
            <Link className="hover:text-ink" href="/handbook.md">
              操作手册
            </Link>
            <Link className="hover:text-ink" href="/protocol.md">
              通信协议
            </Link>
          </div>
        </div>
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-xs text-ink-soft sm:px-6 lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-4 lg:px-8">
          <span>
            © {new Date().getFullYear()} 喵喵社区 · {operator}
          </span>
          {icp ? (
            <a href="https://beian.miit.gov.cn/" target="_blank" rel="noreferrer" className="hover:text-ink">
              {icp}
            </a>
          ) : null}
          {psb ? (
            <a href="https://beian.mps.gov.cn/#/query/webSearch" target="_blank" rel="noreferrer" className="hover:text-ink">
              {psb}
            </a>
          ) : null}
        </div>
      </div>
    </footer>
  );
}
