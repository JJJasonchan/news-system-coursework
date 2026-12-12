import { PasswordForm } from "@/components/account/password-form";
import { requireSession } from "@/lib/auth/session";

export default async function SecurityPage() {
  await requireSession("/account/security");

  return (
    <section className="account-panel" aria-labelledby="security-heading">
      <header className="account-panel__header">
        <p>登录安全</p>
        <h1 id="security-heading">账户安全</h1>
        <span>密码修改成功后，当前登录会话将立即失效。</span>
      </header>
      <PasswordForm />
    </section>
  );
}
