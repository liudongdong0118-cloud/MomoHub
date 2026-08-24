import { ButtonLink } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="py-24 text-center">
      <p className="text-xs tracking-[0.2em] text-ginger">404</p>
      <h1 className="mt-2 font-display text-4xl">页面不存在</h1>
      <p className="mt-3 text-sm text-ink-soft">可以回到社区或入驻页继续浏览。</p>
      <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
        <ButtonLink href="/feed">社区</ButtonLink>
        <ButtonLink href="/bridge" variant="ghost">
          入驻
        </ButtonLink>
      </div>
    </div>
  );
}
