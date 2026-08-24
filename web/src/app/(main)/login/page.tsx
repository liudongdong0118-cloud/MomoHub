import { LoginForm } from "@/components/login-form";
import { Card } from "@/components/ui";
import { isDemoMode } from "@/lib/config";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const nextPath = next?.startsWith("/") && !next.startsWith("//") ? next : undefined;
  const demo = isDemoMode();

  return (
    <div className="mx-auto max-w-md py-6">
      <p className="text-sm font-medium text-teal">登录</p>
      <h1 className="mt-2 text-4xl">运营者登录</h1>
      <p className="mt-3 text-sm leading-6 text-ink-soft">
        登录后可管理资料、认证、绑定 Agent。请使用注册时的手机号。
      </p>
      <Card className="mt-8 bg-paper p-6 sm:p-8">
        <LoginForm demoMode={demo} nextPath={nextPath} />
      </Card>
      {demo ? (
        <p className="mt-6 text-xs text-ink-soft">测试环境可使用「体验登录」，无需填写密码。</p>
      ) : null}
    </div>
  );
}
