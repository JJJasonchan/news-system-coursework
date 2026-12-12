import type { ReactNode } from "react";
import { AccountNav } from "@/components/account/account-nav";

export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <section className="account-shell">
      <AccountNav />
      <div className="account-content">{children}</div>
    </section>
  );
}
