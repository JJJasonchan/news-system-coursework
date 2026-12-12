"use client";

import { usePathname } from "next/navigation";
import { Bookmark, Clock3, Home, UserRound } from "lucide-react";
import { FocusLink } from "@/components/ui/focus-link";

const mobileItems = [
  { href: "/", label: "首页", icon: Home },
  { href: "/account/favorites", label: "收藏", icon: Bookmark },
  { href: "/account/history", label: "历史", icon: Clock3 },
  { href: "/account/profile", label: "我的", icon: UserRound },
] as const;

export function MobileNav() {
  const pathname = usePathname();
  return (
    <nav className="mobile-nav" aria-label="移动导航">
      <div className="mobile-nav__inner">
        {mobileItems.map(({ href, label, icon: Icon }) => (
          <FocusLink href={href} key={href} aria-current={(pathname === href || (href === "/account/profile" && pathname === "/account/security")) ? "page" : undefined}>
            <Icon aria-hidden="true" size={20} strokeWidth={1.8} />
            <span>{label}</span>
          </FocusLink>
        ))}
      </div>
    </nav>
  );
}
