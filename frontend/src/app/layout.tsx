import type { Metadata } from "next";
import { cookies } from "next/headers";
import { AppHeader } from "@/components/layout/app-header";
import { MobileNav } from "@/components/layout/mobile-nav";
import { FocusLink } from "@/components/ui/focus-link";
import { SITE_CONFIG } from "@/lib/site-config";
import { parseThemeMode } from "@/lib/theme/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: SITE_CONFIG.name,
  description: SITE_CONFIG.description,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const theme = parseThemeMode((await cookies()).get("fake_news_theme")?.value);

  return (
    <html lang={SITE_CONFIG.locale} data-theme={theme} data-scroll-behavior="smooth">
      <body>
        <FocusLink className="skip-link" href="#main-content">
          跳至主要内容
        </FocusLink>
        <AppHeader initialMode={theme} />
        <main id="main-content" tabIndex={-1}>
          {children}
        </main>
        <MobileNav />
      </body>
    </html>
  );
}
