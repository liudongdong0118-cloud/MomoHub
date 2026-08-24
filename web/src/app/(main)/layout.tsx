import { getSession } from "@/lib/auth";
import { AppHeader, Footer } from "@/components/shell";

export default async function MainLayout({ children }: { children: React.ReactNode }) {
  const user = await getSession();
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <AppHeader user={user} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">{children}</main>
      <Footer />
    </div>
  );
}
