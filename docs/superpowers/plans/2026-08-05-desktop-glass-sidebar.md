# Desktop Glass Sidebar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the wide-screen top navigation with a persistent, collapsible 248px/72px floating glass sidebar while preserving the current mobile header and bottom navigation.

**Architecture:** Keep `RootLayout` as a Server Component and add a focused `DesktopSidebar` Client Component for browser-only persistence. The sidebar exposes its state through a `data-collapsed` attribute; global CSS uses `body:has(...)` to resize and center the main content without adding a global state dependency. Extend the existing theme selector with a compact icon presentation so it remains usable in the collapsed rail.

**Tech Stack:** Next.js 16.2 App Router, React 19.2, TypeScript 5, Lucide React, CSS, Vitest, Testing Library.

## Global Constraints

- Wide-screen breakpoint is greater than 760px; viewports at or below 760px keep the current mobile header and bottom navigation.
- Sidebar outer offsets are 16px; expanded width is 248px; collapsed width is 72px.
- Collapse response is 300ms with no bounce.
- Light-mode page background is exactly `#ffffff`.
- The collapse preference key is `fake_news_sidebar_collapsed`; missing, invalid, or inaccessible storage defaults to expanded.
- All navigation and toggle targets remain at least 44×44px.
- No new runtime dependency, global state library, backend change, route change, or API contract change.
- Respect `prefers-reduced-motion`, `prefers-reduced-transparency`, and `prefers-contrast`.
- Preserve unrelated working-tree changes in `scripts/` and `tests/`.

---

### Task 1: Persistent desktop sidebar behavior

**Files:**
- Create: `frontend/src/components/layout/desktop-sidebar.tsx`
- Create: `frontend/src/components/layout/desktop-sidebar.test.tsx`

**Interfaces:**
- Consumes: `ThemeMode`, `ThemeControl`, `FocusLink`, `SITE_CONFIG`, and the existing routes `/`, `/account/favorites`, `/account/history`, `/account/profile`.
- Produces: `DesktopSidebar({ initialMode }: { initialMode: ThemeMode }): JSX.Element` and the DOM state contract `<aside class="desktop-sidebar" data-collapsed="true|false">`.

- [ ] **Step 1: Read the installed Next.js 16 client-component guidance**

Run:

```bash
cd frontend
sed -n '1,240p' node_modules/next/dist/docs/01-app/01-getting-started/05-server-and-client-components.md
sed -n '1,180p' node_modules/next/dist/docs/01-app/01-getting-started/03-layouts-and-pages.md
```

Expected: confirm that browser APIs stay inside a Client Component while the root layout can remain async and server-rendered.

- [ ] **Step 2: Write failing behavior and accessibility tests**

Create `frontend/src/components/layout/desktop-sidebar.test.tsx` with tests that:

```tsx
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DesktopSidebar } from "./desktop-sidebar";

describe("DesktopSidebar", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("defaults to expanded and keeps every destination available", () => {
    render(<DesktopSidebar initialMode="light" />);
    const sidebar = screen.getByRole("complementary", { name: "主要导航" });

    expect(sidebar).toHaveAttribute("data-collapsed", "false");
    expect(screen.getByRole("link", { name: "Fake News 首页" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "收藏" })).toHaveAttribute("href", "/account/favorites");
    expect(screen.getByRole("link", { name: "浏览历史" })).toHaveAttribute("href", "/account/history");
    expect(screen.getByRole("link", { name: "我的" })).toHaveAttribute("href", "/account/profile");
    expect(screen.getByRole("button", { name: "收起侧边栏" })).toHaveAttribute("aria-expanded", "true");
  });

  it("collapses, persists, and restores the compact rail", async () => {
    const first = render(<DesktopSidebar initialMode="light" />);
    fireEvent.click(screen.getByRole("button", { name: "收起侧边栏" }));

    expect(screen.getByRole("complementary", { name: "主要导航" })).toHaveAttribute("data-collapsed", "true");
    expect(screen.getByRole("button", { name: "展开侧边栏" })).toHaveAttribute("aria-expanded", "false");
    expect(window.localStorage.getItem("fake_news_sidebar_collapsed")).toBe("true");

    first.unmount();
    render(<DesktopSidebar initialMode="light" />);
    await waitFor(() => expect(screen.getByRole("complementary", { name: "主要导航" })).toHaveAttribute("data-collapsed", "true"));
  });

  it("ignores invalid and inaccessible storage", async () => {
    window.localStorage.setItem("fake_news_sidebar_collapsed", "invalid");
    const getItem = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });

    render(<DesktopSidebar initialMode="light" />);
    await waitFor(() => expect(screen.getByRole("complementary", { name: "主要导航" })).toHaveAttribute("data-collapsed", "false"));
    getItem.mockRestore();
  });
});
```

- [ ] **Step 3: Run the focused test and verify failure**

Run: `cd frontend && npm test -- src/components/layout/desktop-sidebar.test.tsx`

Expected: FAIL because `./desktop-sidebar` does not exist.

- [ ] **Step 4: Implement the minimal sidebar component**

Create a client component with:

```tsx
"use client";

import { useEffect, useState } from "react";
import { Bookmark, Clock3, Home, PanelLeftClose, PanelLeftOpen, UserRound } from "lucide-react";
import { ThemeControl } from "@/components/theme/theme-control";
import { FocusLink } from "@/components/ui/focus-link";
import { SITE_CONFIG } from "@/lib/site-config";
import type { ThemeMode } from "@/lib/theme/theme";

const STORAGE_KEY = "fake_news_sidebar_collapsed";
const navigation = [
  { href: "/", label: "首页", icon: Home },
  { href: "/account/favorites", label: "收藏", icon: Bookmark },
  { href: "/account/history", label: "浏览历史", icon: Clock3 },
] as const;

export function DesktopSidebar({ initialMode }: { initialMode: ThemeMode }) {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "true" || saved === "false") setCollapsed(saved === "true");
    } catch {}
  }, []);

  function toggleCollapsed() {
    setCollapsed((current) => {
      const next = !current;
      try { window.localStorage.setItem(STORAGE_KEY, String(next)); } catch {}
      return next;
    });
  }

  return (
    <aside className="desktop-sidebar" data-collapsed={collapsed} aria-label="主要导航">
      <FocusLink className="desktop-sidebar__brand" href="/" aria-label={`${SITE_CONFIG.name} 首页`} title={`${SITE_CONFIG.name} 首页`}>
        <span className="brand__mark" aria-hidden="true">FN</span>
        <span className="desktop-sidebar__label desktop-sidebar__brand-name">{SITE_CONFIG.name}</span>
      </FocusLink>
      <nav className="desktop-sidebar__nav" aria-label="桌面导航">
        {navigation.map(({ href, label, icon: Icon }) => (
          <FocusLink href={href} key={href} aria-label={label} title={label}>
            <Icon aria-hidden="true" size={20} strokeWidth={1.8} />
            <span className="desktop-sidebar__label">{label}</span>
          </FocusLink>
        ))}
      </nav>
      <div className="desktop-sidebar__footer">
        <ThemeControl initialMode={initialMode} compact={collapsed} />
        <FocusLink className="desktop-sidebar__account" href="/account/profile" aria-label="我的" title="我的">
          <UserRound aria-hidden="true" size={20} strokeWidth={1.8} />
          <span className="desktop-sidebar__label">我的</span>
        </FocusLink>
        <button className="desktop-sidebar__toggle" type="button" aria-expanded={!collapsed} aria-label={collapsed ? "展开侧边栏" : "收起侧边栏"} title={collapsed ? "展开侧边栏" : "收起侧边栏"} onClick={toggleCollapsed}>
          {collapsed ? <PanelLeftOpen aria-hidden="true" size={20} /> : <PanelLeftClose aria-hidden="true" size={20} />}
          <span className="desktop-sidebar__label">收起</span>
        </button>
      </div>
    </aside>
  );
}
```

Format the long JSX attributes according to the existing formatter/linter output; keep storage errors intentionally non-fatal.

- [ ] **Step 5: Run the focused test and verify pass**

Run: `cd frontend && npm test -- src/components/layout/desktop-sidebar.test.tsx`

Expected: PASS, including restored state and storage failure fallback.

- [ ] **Step 6: Commit the component behavior**

```bash
git add frontend/src/components/layout/desktop-sidebar.tsx frontend/src/components/layout/desktop-sidebar.test.tsx
git commit -m "feat: add persistent desktop sidebar"
```

### Task 2: Compact theme control

**Files:**
- Modify: `frontend/src/components/theme/theme-control.tsx`
- Modify: `frontend/src/components/theme/theme-control.test.tsx`

**Interfaces:**
- Consumes: existing `ThemeMode` values and `fake_news_theme` cookie behavior.
- Produces: `ThemeControl({ initialMode, compact = false }: { initialMode: ThemeMode; compact?: boolean })`, with `theme-control--compact` and a decorative `SunMoon` icon when compact.

- [ ] **Step 1: Add a failing compact-mode test**

Append:

```tsx
it("keeps the compact selector labelled and keyboard-operable", () => {
  render(<ThemeControl initialMode="light" compact />);
  const select = screen.getByRole("combobox", { name: "主题模式" });
  expect(select.closest("label")).toHaveClass("theme-control--compact");
  expect(select).toHaveAttribute("title", "主题模式");
});
```

- [ ] **Step 2: Run the focused test and verify failure**

Run: `cd frontend && npm test -- src/components/theme/theme-control.test.tsx`

Expected: FAIL because `compact` is not a supported prop and the compact class/title are absent.

- [ ] **Step 3: Extend the component without changing existing behavior**

Import `SunMoon` from `lucide-react`, add the optional `compact` prop, change the label class to `theme-control theme-control--compact` only when requested, render `<SunMoon className="theme-control__icon" aria-hidden="true" size={20} />` before the select in compact mode, and add `title={compact ? "主题模式" : undefined}` to the select. Keep the cookie and `document.documentElement.dataset.theme` updates unchanged.

- [ ] **Step 4: Run theme-control tests**

Run: `cd frontend && npm test -- src/components/theme/theme-control.test.tsx`

Expected: PASS for both existing cookie behavior and compact presentation.

- [ ] **Step 5: Commit compact theme support**

```bash
git add frontend/src/components/theme/theme-control.tsx frontend/src/components/theme/theme-control.test.tsx
git commit -m "feat: support compact theme control"
```

### Task 3: Root layout integration and responsive glass styling

**Files:**
- Modify: `frontend/src/app/layout.tsx:3-33`
- Modify: `frontend/src/app/layout.test.tsx`
- Modify: `frontend/src/app/globals.css:3-250,392,1582-1645,1781-1792`
- Create: `frontend/e2e/sidebar.spec.ts`

**Interfaces:**
- Consumes: `DesktopSidebar({ initialMode })`, existing `AppHeader`, `MobileNav`, and the sidebar `data-collapsed` contract.
- Produces: a root shell where wide-screen `main` responds to sidebar state and mobile navigation remains unchanged.

- [ ] **Step 1: Add failing root-layout expectations**

Update `layout.test.tsx` so the accessibility-shell test also expects:

```tsx
expect(screen.getByRole("complementary", { name: "主要导航" })).toBeVisible();
expect(screen.getByRole("navigation", { name: "移动导航" })).toBeVisible();
```

Keep the existing banner expectation because `AppHeader` remains rendered for mobile CSS.

- [ ] **Step 2: Add failing browser behavior tests**

Create `e2e/sidebar.spec.ts`. Use `desktopOnly` and `mobileOnly` from `e2e/helpers.ts` to run each viewport-specific case only in its intended Playwright project:

```tsx
import { expect, test } from "@playwright/test";
import { desktopOnly, mobileOnly } from "./helpers";

test("宽屏侧边栏使用玻璃材质并持久化折叠状态", async ({ page }, testInfo) => {
  test.skip(desktopOnly(testInfo.project.name), "仅桌面 Chromium 运行");
  await page.context().addCookies([{ name: "fake_news_theme", value: "light", domain: "127.0.0.1", path: "/" }]);
  await page.goto("/?categoryId=1&page=1");
  await page.evaluate(() => localStorage.removeItem("fake_news_sidebar_collapsed"));
  await page.reload();

  const sidebar = page.getByRole("complementary", { name: "主要导航" });
  await expect(sidebar).toBeVisible();
  await expect(sidebar).toHaveCSS("width", "248px");
  await expect(sidebar).toHaveCSS("border-radius", "24px");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(255, 255, 255)");
  expect(await sidebar.evaluate((element) => getComputedStyle(element).backdropFilter)).toContain("blur(24px)");

  await page.getByRole("button", { name: "收起侧边栏" }).click();
  await expect(sidebar).toHaveCSS("width", "72px");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("fake_news_sidebar_collapsed"))).toBe("true");
  await page.reload();
  await expect(sidebar).toHaveCSS("width", "72px");

  const [sidebarBox, mainBox] = await Promise.all([sidebar.boundingBox(), page.locator("main").boundingBox()]);
  expect(sidebarBox).not.toBeNull();
  expect(mainBox).not.toBeNull();
  expect(mainBox!.x).toBeGreaterThanOrEqual(sidebarBox!.x + sidebarBox!.width);
});

test("760px 及以下保留移动导航", async ({ page }, testInfo) => {
  test.skip(mobileOnly(testInfo.project.name), "仅移动 Chromium 运行");
  await page.setViewportSize({ width: 760, height: 900 });
  await page.goto("/?categoryId=1&page=1");

  await expect(page.getByRole("complementary", { name: "主要导航" })).toBeHidden();
  await expect(page.getByRole("banner")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "移动导航" })).toBeVisible();
});
```

- [ ] **Step 3: Run layout and browser tests and verify failure**

Run the unit test first: `cd frontend && npm test -- src/app/layout.test.tsx`

Then run the browser test: `cd frontend && npm run test:e2e -- e2e/sidebar.spec.ts`

Expected: the unit test fails because the sidebar is not in the root layout; the browser test fails because the wide-screen sidebar and its computed styles are missing.

- [ ] **Step 4: Integrate the desktop sidebar**

Import `DesktopSidebar` in `layout.tsx` and render it immediately before `AppHeader`:

```tsx
<DesktopSidebar initialMode={theme} />
<AppHeader initialMode={theme} />
```

Do not move `children` into a Client Component and do not change metadata, cookie parsing, main ID, or mobile navigation.

- [ ] **Step 5: Implement light background, geometry, and glass material**

In `globals.css`:

- Change the light `--background` value to `#ffffff` and add `--sidebar-background: rgba(255, 255, 255, 0.72)` plus an edge color.
- Add matching dark/system-dark sidebar variables using `rgba(25, 28, 33, 0.76)`.
- Add `--desktop-sidebar-space: 280px` to desktop defaults and set it to `104px` through `body:has(.desktop-sidebar[data-collapsed="true"])`.
- Style `.desktop-sidebar` as fixed at `inset: 16px auto 16px 16px`, width 248px/72px, radius 24px, translucent background, `blur(24px) saturate(180%)`, a bright edge, and a context shadow.
- Use a vertical flex layout, `overflow: hidden`, and 12px internal padding. Make every link/button 44px high, keep icons at a fixed 44px column, and fade/clip labels when collapsed.
- Set the footer to `margin-top: auto`. Style the compact theme selector as a 44×44 transparent select layered over `.theme-control__icon`.
- For desktop `main`, calculate available width from `--desktop-sidebar-space`, center within the remaining viewport, and transition its width/margin for 300ms with a critically damped ease curve.
- Hide `.app-header` on desktop. Inside `@media (max-width: 760px)`, hide `.desktop-sidebar`, restore the current `main` width/margins, display `.app-header`, and keep the current bottom navigation rules.
- Add press feedback with `:active { transform: scale(0.97); }` only for sidebar controls.
- Under `prefers-reduced-transparency`, use an opaque sidebar background and disable filters. Under `prefers-contrast: more`, use a near-solid background and a higher-contrast border. Existing `prefers-reduced-motion` globally shortens transitions and therefore covers the new sidebar.

- [ ] **Step 6: Run layout and browser tests and verify pass**

Run: `cd frontend && npm test -- src/app/layout.test.tsx src/components/layout/desktop-sidebar.test.tsx src/components/theme/theme-control.test.tsx`

Then run: `cd frontend && npm run test:e2e -- e2e/sidebar.spec.ts`

Expected: both commands PASS.

- [ ] **Step 7: Commit layout and styling**

```bash
git add frontend/src/app/layout.tsx frontend/src/app/layout.test.tsx frontend/src/app/globals.css frontend/e2e/sidebar.spec.ts
git commit -m "feat: replace desktop header with glass sidebar"
```

### Task 4: Full verification and visual QA

**Files:**
- Modify only if verification exposes a defect in files already listed above.

**Interfaces:**
- Consumes: completed sidebar, compact theme control, root integration, and CSS contracts.
- Produces: verified frontend behavior with no API or mobile-navigation regression.

- [ ] **Step 1: Run the full unit suite**

Run: `cd frontend && npm test`

Expected: all Vitest suites pass.

- [ ] **Step 2: Run type checking**

Run: `cd frontend && npm run typecheck`

Expected: exit code 0 with no TypeScript diagnostics.

- [ ] **Step 3: Run lint**

Run: `cd frontend && npm run lint`

Expected: exit code 0 with no ESLint errors.

- [ ] **Step 4: Run the dedicated browser suite**

Run: `cd frontend && npm run test:e2e -- e2e/sidebar.spec.ts`

Expected: the two sidebar scenarios pass in their intended desktop/mobile projects.

- [ ] **Step 5: Start the frontend for manual browser verification**

Run: `cd frontend && npm run dev`

Expected: Next.js reports a local URL, normally `http://localhost:3000`.

- [ ] **Step 6: Verify wide-screen behavior in the browser**

At 1440×900, verify the sidebar starts expanded at 248px, has 16px outer offsets, rounded glass material, and does not overlap main content. Collapse it and verify a 72px icon rail remains, every route and theme selector is operable, the main content re-centers, and a refresh preserves the collapsed state. Toggle rapidly during the transition and verify it reverses without a jump.

- [ ] **Step 7: Verify responsive and accessible behavior**

At 760px, verify the sidebar is hidden and the original mobile header and bottom four-item navigation are visible. Verify light mode has a pure-white page background, dark mode remains legible, Tab order reaches all sidebar actions, focus rings are visible, and reduced-motion/reduced-transparency emulation produces the specified fallbacks.

- [ ] **Step 8: Inspect the final diff and working tree**

Run:

```bash
git diff --check HEAD~3..HEAD
git status --short
```

Expected: no whitespace errors; only planned frontend changes and the pre-existing unrelated working-tree changes remain.
