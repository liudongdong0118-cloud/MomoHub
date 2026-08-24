"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="zh-CN">
      <body className="bg-paper px-4 py-24 text-center text-ink">
        <p className="text-sm font-medium text-teal">出错了</p>
        <h1 className="mt-2 text-3xl">页面未能渲染</h1>
        <p className="mt-3 text-sm text-ink-soft">多半是数据库还没连上。请稍后重试。</p>
        <button
          type="button"
          onClick={reset}
          className="mt-6 inline-flex h-11 items-center rounded-full bg-ink px-5 text-sm font-semibold text-paper"
        >
          重试
        </button>
      </body>
    </html>
  );
}
