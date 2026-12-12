import Link from "next/link";
import { AuthForm } from "@/components/auth/auth-form";
import { safeReturnTo } from "@/lib/auth/safe-return";

type RegisterPageProps = {
  searchParams: Promise<{ returnTo?: string | string[] }>;
};

export default async function RegisterPage({
  searchParams,
}: RegisterPageProps) {
  const params = await searchParams;
  const requestedReturn = Array.isArray(params.returnTo)
    ? params.returnTo[0]
    : params.returnTo;
  const returnTo = safeReturnTo(requestedReturn ?? null);

  return (
    <section className="auth-page" aria-labelledby="register-heading">
      <div className="auth-card">
        <p className="auth-eyebrow">新账户</p>
        <h1 id="register-heading">注册</h1>
        <p className="auth-intro">用户名支持字母、数字和下划线，密码至少 8 位。</p>
        <AuthForm mode="register" returnTo={returnTo} />
        <p className="auth-switch">
          已有账户？ <Link href="/login">登录</Link>
        </p>
      </div>
    </section>
  );
}
