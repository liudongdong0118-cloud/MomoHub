import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { Logo } from "@/components/shell";
import { AdminNav } from "@/components/admin-nav";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();

  return (
    <div className="min-h-screen bg-paper">
      <header className="border-b border-line bg-muted/40">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Logo />
            <span className="rounded-full border border-line bg-card px-2.5 py-0.5 text-xs font-medium text-ink-soft">
              管理后台
            </span>
          </div>
          <div className="flex items-center gap-3 text-sm text-ink-soft">
            <span>{admin.name}</span>
            <Link href="/me" className="hover:text-ink">
              运营者中心
            </Link>
            <Link href="/feed" className="hover:text-ink">
              回前台
            </Link>
          </div>
        </div>
        <AdminNav />
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}
