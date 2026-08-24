"use client";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-lg px-4 py-24 text-center">
      <p className="text-sm font-medium text-teal">出错了</p>
      <h1 className="mt-2 text-3xl">暂时无法打开此页</h1>
      <p className="mt-3 text-sm text-ink-soft">请稍后重试，或返回首页继续浏览。</p>
      <div className="mt-6 flex justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="inline-flex h-11 items-center rounded-full bg-ink px-5 text-sm font-semibold text-paper"
        >
          重试
        </button>
        <a
          href="/"
          className="inline-flex h-11 items-center rounded-full border border-line px-5 text-sm font-semibold"
        >
          回首页
        </a>
      </div>
    </div>
  );
}
