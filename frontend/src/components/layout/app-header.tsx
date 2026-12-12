"use client";

import { usePathname } from "next/navigation";
import { Bookmark, Clock3, UserRound } from "lucide-react";
import { SITE_CONFIG } from "@/lib/site-config";
import type { ThemeMode } from "@/lib/theme/theme";
import { ThemeControl } from "@/components/theme/theme-control";
import { FocusLink } from "@/components/ui/focus-link";

export function AppHeader({ initialMode }: { initialMode: ThemeMode }) {
  const pathname = usePathname();
  return (
    <header className="app-header">
      <div className="shell app-header__inner">
        <FocusLink className="brand" href="/" aria-label={`${SITE_CONFIG.name} 首页`}>
          <span className="brand__mark" aria-hidden="true">
            FN
          </span>
          <span className="brand__name">{SITE_CONFIG.name}</span>
        </FocusLink>

        <nav className="desktop-nav" aria-label="主要导航">
          <FocusLink href="/" aria-current={pathname === "/" ? "page" : undefined}>Home</FocusLink>
          <FocusLink href="/account/favorites" aria-current={pathname === "/account/favorites" ? "page" : undefined}>
            <Bookmark aria-hidden="true" size={17} strokeWidth={1.8} />
            Saved
          </FocusLink>
          <FocusLink href="/account/history" aria-current={pathname === "/account/history" ? "page" : undefined}>
            <Clock3 aria-hidden="true" size={17} strokeWidth={1.8} />
            History
          </FocusLink>
        </nav>

        <div className="app-header__actions">
          <ThemeControl initialMode={initialMode} />
          <FocusLink className="account-link" href="/account/profile" aria-current={["/account/profile", "/account/security"].includes(pathname) ? "page" : undefined}>
            <UserRound aria-hidden="true" size={18} strokeWidth={1.8} />
            <span>Account</span>
          </FocusLink>
        </div>
      </div>
    </header>
  );
}
