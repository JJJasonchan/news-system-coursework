import Link from "next/link";
import { AuthForm } from "@/components/auth/auth-form";
import { safeReturnTo } from "@/lib/auth/safe-return";

type LoginPageProps = {
  searchParams: Promise<{ returnTo?: string | string[] }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const requestedReturn = Array.isArray(params.returnTo)
    ? params.returnTo[0]
    : params.returnTo;
  const returnTo = safeReturnTo(requestedReturn ?? null);

  return (
    <section className="auth-page" aria-labelledby="login-heading">
      <div className="auth-card">
        <p className="auth-eyebrow">账户</p>
        <h1 id="login-heading">登录</h1>
        <p className="auth-intro">登录后可管理收藏、浏览历史和个人资料。</p>
        <AuthForm mode="login" returnTo={returnTo} />
        <p className="auth-switch">
          还没有账户？ <Link href="/register">注册</Link>
        </p>
      </div>
    </section>
  );
}
