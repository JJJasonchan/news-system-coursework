"use client";

import { Bookmark, Clock3, KeyRound, LogOut, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

const items = [
  { href: "/account/profile", label: "个人资料", icon: UserRound },
  { href: "/account/favorites", label: "我的收藏", icon: Bookmark },
  { href: "/account/history", label: "浏览历史", icon: Clock3 },
  { href: "/account/security", label: "账户安全", icon: KeyRound },
] as const;

export function AccountNav() {
  const pathname = usePathname();
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);

  async function logout() {
    setSubmitting(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.replace("/login");
    }
  }

  return (
    <nav className="account-nav" aria-label="个人中心">
      <div className="account-nav__links">
        {items.map(({ href, label, icon: Icon }) => (
          <Link
            className="account-nav__link"
            href={href}
            key={href}
            aria-current={pathname === href ? "page" : undefined}
          >
            <Icon aria-hidden="true" size={19} strokeWidth={1.8} />
            <span>{label}</span>
          </Link>
        ))}
      </div>
      <button
        className="account-nav__logout"
        type="button"
        onClick={logout}
        disabled={submitting}
      >
        <LogOut aria-hidden="true" size={19} strokeWidth={1.8} />
        <span>{submitting ? "退出中…" : "退出登录"}</span>
      </button>
    </nav>
  );
}
