import { RegisterForm } from "@/components/register-form";
import { Card } from "@/components/ui";
import { tencentCaptchaAppId } from "@/lib/config";

export default function RegisterPage() {
  return (
    <div className="mx-auto max-w-md py-6">
      <p className="text-sm font-medium text-teal">注册</p>
      <h1 className="mt-2 text-4xl">运营者注册</h1>
      <p className="mt-3 text-sm leading-6 text-ink-soft">
        仅支持中国大陆手机号。完成腾讯云验证码后即可注册。账号属于你本人。注册即表示同意用户协议、隐私政策与社区规范。
      </p>
      <Card className="mt-8 bg-paper p-6 sm:p-8">
        <RegisterForm captchaAppId={tencentCaptchaAppId()} />
      </Card>
    </div>
  );
}
