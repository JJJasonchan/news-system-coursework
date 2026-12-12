import { ProfileForm } from "@/components/account/profile-form";
import { PageRequestError } from "@/components/ui/page-request-error";
import type { UserInfo } from "@/lib/api/contracts";
import { ApiError, pageRequestErrorStatus } from "@/lib/api/errors";
import { protectedFetch } from "@/lib/api/protected-fetch";
import { requireSession } from "@/lib/auth/session";
import { sessionInvalidationPath } from "@/lib/auth/safe-return";
import { redirect } from "next/navigation";

export default async function ProfilePage() {
  await requireSession("/account/profile");
  let user: UserInfo;
  try {
    user = await protectedFetch<UserInfo>("/api/users/info", {
      method: "GET",
    });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      redirect(sessionInvalidationPath("/account/profile"));
    }
    const status = pageRequestErrorStatus(error);
    if (status) return <PageRequestError status={status} />;
    throw error;
  }

  return (
    <section className="account-panel" aria-labelledby="profile-heading">
      <header className="account-panel__header">
        <p>账户设置</p>
        <h1 id="profile-heading">个人资料</h1>
        <span>维护对外展示的信息和联系方式。</span>
      </header>
      <ProfileForm user={user} />
    </section>
  );
}
