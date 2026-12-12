# Fake News Frontend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 `frontend/` 中交付覆盖现有新闻、认证、资料、收藏和历史接口的 Fake News 响应式前端。

**Architecture:** Next.js App Router 负责公开新闻页面的服务端渲染，Route Handlers 作为最小化 BFF 处理 Token 和受保护请求。前端以 FastAPI OpenAPI 为契约来源，使用语义设计令牌、独立浅深主题和可降级的指针动效。

**Tech Stack:** Next.js App Router、React、TypeScript、Tailwind CSS、Vitest、Testing Library、Playwright、OpenAPI TypeScript、sanitize-html、Lucide SVG icons

## Global Constraints

- 前端必须位于独立的 `frontend/` 目录，不与后端 Python 模块混放。
- 品牌名固定为 `Fake News`，用户界面使用简体中文。
- 手机与桌面端功能一致；验收宽度为 375px、768px、1024px、1440px。
- 只实现新闻分类、列表、详情、认证、资料、收藏和浏览历史；不得添加搜索、评论、点赞操作、发布或后台管理。
- 新闻列表必须携带 `categoryId`；首页默认使用第一个启用分类。
- 新闻详情必须 `no-store`，所有详情链接必须 `prefetch={false}`。
- Token 只允许进入 HttpOnly Cookie 和服务端 Bearer Header；不得进入客户端 JavaScript、Web Storage、URL、HTML 或日志。
- Cookie 有效期不得超过后端 Token 的 2 小时；生产环境必须设置 `Secure`。
- 所有字段遵循现有 camelCase API 契约；成功和错误响应均保持 `{code, message, data}`。
- 新闻正文必须在服务端进行白名单 HTML 清洗；外部 URL 只允许 `http` 和 `https`。
- 不引入 Redux；服务端数据使用路由和 Server Components，局部交互使用组件状态或小型 Context。
- 视觉采用暖白/石墨/朱红“现代编辑部”风格；玻璃只用于导航、浮层和弹窗。
- 保留系统光标；3D 倾斜、局部高光和磁吸仅用于精细指针设备，并尊重 `prefers-reduced-motion`。
- 正常文本对比度至少 4.5:1，主要点击区域至少 44×44px，所有功能支持键盘操作。
- 不修改数据库结构，不升级后端框架，不依赖生产数据库或真实用户测试。
- 当前目录不是 Git 仓库。执行任何提交步骤前，必须由用户提供 Git 仓库或明确授权初始化；未满足时跳过提交且不得宣称已提交。

## Planned File Structure

```text
frontend/
├── .env.example
├── package.json
├── package-lock.json
├── next.config.ts
├── playwright.config.ts
├── vitest.config.ts
├── openapi.json
├── e2e/
│   ├── mock-fastapi.mjs
│   ├── public-news.spec.ts
│   ├── authentication.spec.ts
│   └── account.spec.ts
└── src/
    ├── app/
    │   ├── api/
    │   │   ├── auth/{login,register,logout}/route.ts
    │   │   ├── users/{info,password}/route.ts
    │   │   ├── favorite/{check,add,remove,list,clear}/route.ts
    │   │   └── history/{add,list,clear}/route.ts
    │   │       └── delete/[historyId]/route.ts
    │   ├── account/
    │   │   ├── layout.tsx
    │   │   ├── profile/page.tsx
    │   │   ├── favorites/page.tsx
    │   │   ├── history/page.tsx
    │   │   └── security/page.tsx
    │   ├── login/page.tsx
    │   ├── register/page.tsx
    │   ├── news/[newsId]/page.tsx
    │   ├── error.tsx
    │   ├── loading.tsx
    │   ├── not-found.tsx
    │   ├── globals.css
    │   ├── layout.tsx
    │   └── page.tsx
    ├── components/
    │   ├── account/
    │   ├── auth/
    │   ├── layout/
    │   ├── motion/
    │   ├── news/
    │   ├── theme/
    │   └── ui/
    └── lib/
        ├── api/
        ├── auth/
        ├── content/
        ├── theme/
        └── validation/
```

---

### Task 1: Scaffold the frontend and test toolchain

**Files:**
- Create: `frontend/package.json`
- Create: `frontend/package-lock.json`
- Create: `frontend/vitest.config.ts`
- Create: `frontend/src/test/setup.ts`
- Create: `frontend/src/test/server-only.ts`
- Create: `frontend/src/lib/site-config.ts`
- Test: `frontend/src/lib/site-config.test.ts`
- Modify: `frontend/src/app/page.tsx`
- Modify: `frontend/src/app/globals.css`

**Interfaces:**
- Produces: `SITE_CONFIG: { name: "Fake News"; locale: "zh-CN"; description: string }`
- Produces: npm scripts `test`, `test:watch`, `typecheck`, `api:types`, `test:e2e`

- [ ] **Step 1: Scaffold Next.js and install only the required dependencies**

Run from the repository root:

```bash
npm create next-app@latest frontend -- --typescript --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm
npm --prefix frontend install lucide-react sanitize-html
npm --prefix frontend install --save-dev @types/sanitize-html openapi-typescript vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event @playwright/test @axe-core/playwright cross-env
npm --prefix frontend exec playwright install chromium
```

Expected: `frontend/package-lock.json` is created and the install exits with status 0.

- [ ] **Step 2: Configure Vitest and add the failing site-config test**

Create `frontend/vitest.config.ts`:

```ts
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    globals: true,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "server-only": path.resolve(__dirname, "./src/test/server-only.ts"),
    },
  },
});
```

Create `frontend/src/test/setup.ts`:

```ts
import "@testing-library/jest-dom/vitest";
```

Create `frontend/src/test/server-only.ts` as an empty test-only module:

```ts
export {};
```

Create `frontend/src/lib/site-config.test.ts`:

```ts
import { SITE_CONFIG } from "./site-config";

describe("SITE_CONFIG", () => {
  it("uses the approved Chinese Fake News identity", () => {
    expect(SITE_CONFIG).toEqual({
      name: "Fake News",
      locale: "zh-CN",
      description: "面向中文读者的现代新闻阅读平台",
    });
  });
});
```

Add these scripts to `frontend/package.json`:

```json
{
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit",
    "api:types": "openapi-typescript openapi.json -o src/lib/api/schema.d.ts",
    "test:e2e": "playwright test"
  }
}
```

- [ ] **Step 3: Run the test to verify it fails**

Run:

```bash
npm --prefix frontend test -- src/lib/site-config.test.ts
```

Expected: FAIL because `src/lib/site-config.ts` does not exist.

- [ ] **Step 4: Add the minimal site config and remove scaffold demo content**

Create `frontend/src/lib/site-config.ts`:

```ts
export const SITE_CONFIG = {
  name: "Fake News",
  locale: "zh-CN",
  description: "面向中文读者的现代新闻阅读平台",
} as const;
```

Replace `frontend/src/app/page.tsx` with:

```tsx
import { SITE_CONFIG } from "@/lib/site-config";

export default function HomePage() {
  return (
    <section aria-labelledby="home-heading">
      <h1 id="home-heading">{SITE_CONFIG.name}</h1>
      <p>{SITE_CONFIG.description}</p>
    </section>
  );
}
```

- [ ] **Step 5: Verify the foundation**

Run:

```bash
npm --prefix frontend test -- src/lib/site-config.test.ts
npm --prefix frontend run typecheck
npm --prefix frontend run lint
```

Expected: all three commands exit 0.

- [ ] **Step 6: Commit the foundation**

```bash
git add frontend
git commit -m "chore: scaffold Fake News frontend"
```

Expected: one commit containing the frontend scaffold and test harness. Apply the Git prerequisite in Global Constraints.

---

### Task 2: Generate API contracts and implement the server fetch boundary

**Files:**
- Create: `frontend/openapi.json`
- Create: `frontend/src/lib/api/schema.d.ts`
- Create: `frontend/src/lib/api/contracts.ts`
- Create: `frontend/src/lib/api/errors.ts`
- Create: `frontend/src/lib/api/fetch-api.ts`
- Create: `frontend/src/lib/api/fetch-api.test.ts`
- Create: `frontend/.env.example`

**Interfaces:**
- Produces: `ApiEnvelope<T>`, `Category`, `NewsList`, `NewsDetail`, `UserInfo`, `UserAuthData`, `FavoriteList`, `HistoryList`
- Produces: `ApiError(status: number, message: string, data: unknown)`
- Produces: `fetchApi<T>(path: ApiPath, init?: RequestInit & { next?: { revalidate?: number | false; tags?: string[] } }): Promise<T>`
- Consumes: `FASTAPI_BASE_URL`, defaulting to `http://127.0.0.1:8000`

- [ ] **Step 1: Snapshot OpenAPI and generate TypeScript types**

Run from the repository root while the Python environment is available:

```bash
.venv/bin/python -c "import json; from main import app; print(json.dumps(app.openapi(), ensure_ascii=False, indent=2))" > frontend/openapi.json
npm --prefix frontend run api:types
```

Expected: `frontend/src/lib/api/schema.d.ts` contains `CategoryResponse`, `NewsListResponse`, `NewsDetailResponse`, `UserInfoTResponse`, `FavoriteListResponse`, and `HistoryListResponse`.

- [ ] **Step 2: Write failing fetch-boundary tests**

Create `frontend/src/lib/api/fetch-api.test.ts`:

```ts
import { ApiError } from "./errors";
import { fetchApi } from "./fetch-api";

describe("fetchApi", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("returns data from the unified envelope", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      code: 200,
      message: "成功",
      data: { id: 1 },
    }), { status: 200, headers: { "content-type": "application/json" } })));

    await expect(fetchApi<{ id: number }>("/api/users/info")).resolves.toEqual({ id: 1 });
  });

  it("throws a sanitized ApiError for backend errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      code: 503,
      message: "数据库服务暂时不可用",
      data: null,
    }), { status: 503, headers: { "content-type": "application/json" } })));

    await expect(fetchApi("/api/news/categories")).rejects.toMatchObject<ApiError>({
      status: 503,
      message: "数据库服务暂时不可用",
    });
  });

  it("rejects non-api and absolute paths", async () => {
    await expect(fetchApi("https://evil.example" as never)).rejects.toThrow("非法 API 路径");
  });
});
```

- [ ] **Step 3: Run the tests to verify they fail**

Run:

```bash
npm --prefix frontend test -- src/lib/api/fetch-api.test.ts
```

Expected: FAIL because `errors.ts` and `fetch-api.ts` do not exist.

- [ ] **Step 4: Implement contracts and the fetch boundary**

Create `frontend/src/lib/api/contracts.ts`:

```ts
import type { components } from "./schema";

export type ApiEnvelope<T> = { code: number; message: string; data: T | null };
export type Category = components["schemas"]["CategoryResponse"];
export type NewsListItem = components["schemas"]["NewsListItemResponse"];
export type NewsList = components["schemas"]["NewsListResponse"];
export type NewsDetail = components["schemas"]["NewsDetailResponse"];
export type UserInfo = components["schemas"]["UserInfoTResponse"];
export type UserAuthData = components["schemas"]["UserAuthData"];
export type FavoriteList = components["schemas"]["FavoriteListResponse"];
export type HistoryList = components["schemas"]["HistoryListResponse"];
export type ValidationIssue = { location: Array<string | number>; message: string; type: string };
export type ApiPath = `/api/${string}`;
export type NextFetchOptions = { revalidate?: number | false; tags?: string[] };
```

Create `frontend/src/lib/api/errors.ts`:

```ts
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly data: unknown = null,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
```

Create `frontend/src/lib/api/fetch-api.ts`:

```ts
import "server-only";
import type { ApiEnvelope, ApiPath, NextFetchOptions } from "./contracts";
import { ApiError } from "./errors";

const API_BASE_URL = process.env.FASTAPI_BASE_URL ?? "http://127.0.0.1:8000";

export async function fetchApi<T>(
  path: ApiPath,
  init: RequestInit & { next?: NextFetchOptions } = {},
): Promise<T> {
  if (!path.startsWith("/api/")) throw new Error("非法 API 路径");
  const headers = new Headers(init.headers);
  if (!headers.has("accept")) headers.set("accept", "application/json");
  const response = await fetch(new URL(path, API_BASE_URL), {
    ...init,
    headers,
  });
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    throw new ApiError(response.status || 500, "服务返回了无法识别的响应");
  }
  const body = await response.json() as ApiEnvelope<T>;
  if (!response.ok || body.code >= 400) {
    throw new ApiError(response.status || body.code, body.message || "请求失败", body.data);
  }
  return body.data as T;
}
```

Create `frontend/.env.example`:

```dotenv
FASTAPI_BASE_URL=http://127.0.0.1:8000
```

- [ ] **Step 5: Verify contracts and API behavior**

Run:

```bash
npm --prefix frontend test -- src/lib/api/fetch-api.test.ts
cp frontend/src/lib/api/schema.d.ts /tmp/fake-news-schema.task2.d.ts
npm --prefix frontend run api:types
npm --prefix frontend run typecheck
cmp -s /tmp/fake-news-schema.task2.d.ts frontend/src/lib/api/schema.d.ts
```

Expected: tests and typecheck pass; regenerating OpenAPI types leaves no diff.

- [ ] **Step 6: Commit the API foundation**

```bash
git add frontend/openapi.json frontend/.env.example frontend/src/lib/api
git commit -m "feat: add generated API contracts"
```

---

### Task 3: Build the design tokens, theme system, and application shell

**Files:**
- Create: `frontend/src/lib/theme/theme.ts`
- Test: `frontend/src/lib/theme/theme.test.ts`
- Create: `frontend/src/components/theme/theme-control.tsx`
- Test: `frontend/src/components/theme/theme-control.test.tsx`
- Create: `frontend/src/components/layout/app-header.tsx`
- Create: `frontend/src/components/layout/mobile-nav.tsx`
- Create: `frontend/src/components/ui/focus-link.tsx`
- Modify: `frontend/src/app/layout.tsx`
- Modify: `frontend/src/app/globals.css`

**Interfaces:**
- Produces: `ThemeMode = "light" | "dark" | "system"`
- Produces: `parseThemeMode(value: string | undefined): ThemeMode`
- Produces: `ThemeControl({ initialMode }: { initialMode: ThemeMode })`
- Consumes: `SITE_CONFIG`

- [ ] **Step 1: Write failing theme tests**

Create `frontend/src/lib/theme/theme.test.ts`:

```ts
import { parseThemeMode } from "./theme";

it.each(["light", "dark", "system"])("accepts %s", (mode) => {
  expect(parseThemeMode(mode)).toBe(mode);
});

it("falls back to system", () => {
  expect(parseThemeMode("unknown")).toBe("system");
});
```

Create `frontend/src/components/theme/theme-control.test.tsx`:

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { ThemeControl } from "./theme-control";

it("writes the non-sensitive theme cookie and updates the document", () => {
  render(<ThemeControl initialMode="system" />);
  fireEvent.change(screen.getByLabelText("主题模式"), { target: { value: "dark" } });
  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(document.cookie).toContain("fake_news_theme=dark");
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run:

```bash
npm --prefix frontend test -- src/lib/theme src/components/theme/theme-control.test.tsx
```

Expected: FAIL because theme modules do not exist.

- [ ] **Step 3: Implement theme parsing and switching**

Create `frontend/src/lib/theme/theme.ts`:

```ts
export type ThemeMode = "light" | "dark" | "system";

export function parseThemeMode(value: string | undefined): ThemeMode {
  return value === "light" || value === "dark" || value === "system" ? value : "system";
}
```

Create `frontend/src/components/theme/theme-control.tsx`:

```tsx
"use client";

import { useState } from "react";
import type { ThemeMode } from "@/lib/theme/theme";

export function ThemeControl({ initialMode }: { initialMode: ThemeMode }) {
  const [mode, setMode] = useState(initialMode);
  function changeTheme(nextMode: ThemeMode) {
    setMode(nextMode);
    document.cookie = `fake_news_theme=${nextMode}; Path=/; Max-Age=31536000; SameSite=Lax`;
    document.documentElement.dataset.theme = nextMode;
  }
  return (
    <label>
      <span>主题模式</span>
      <select value={mode} onChange={(event) => changeTheme(event.target.value as ThemeMode)}>
        <option value="system">跟随系统</option>
        <option value="light">浅色</option>
        <option value="dark">深色</option>
      </select>
    </label>
  );
}
```

- [ ] **Step 4: Implement the shell and visual tokens**

In `layout.tsx`, read `fake_news_theme` with `await cookies()`, set `lang="zh-CN"` and `data-theme`, render a “跳至主要内容” link, `AppHeader`, `<main id="main-content" tabIndex={-1}>`, and `MobileNav`.

In `globals.css`, define exact semantic token groups for `light`, `dark`, and `system`, including:

```css
:root,
html[data-theme="light"] {
  --background: #f3f0ea;
  --surface: #fffdf9;
  --foreground: #1b1d21;
  --muted-foreground: #62666d;
  --border: #ddd8cf;
  --primary: #d94033;
  --primary-foreground: #ffffff;
  --focus-ring: #b52f25;
}
html[data-theme="dark"] {
  --background: #111317;
  --surface: #191c21;
  --foreground: #f1f1f2;
  --muted-foreground: #a9acb2;
  --border: #34373d;
  --primary: #ef675b;
  --primary-foreground: #160604;
  --focus-ring: #ff8e84;
}
```

Add the same dark mapping under `@media (prefers-color-scheme: dark)` for `html[data-theme="system"]`. Use the approved system font stack and the 12/14/18/20/24px radius scale. Header glass uses high opacity, border, and `backdrop-filter`; article surfaces remain opaque.

- [ ] **Step 5: Verify theme, keyboard shell, and types**

Run:

```bash
npm --prefix frontend test -- src/lib/theme src/components/theme/theme-control.test.tsx
npm --prefix frontend run typecheck
npm --prefix frontend run lint
```

Expected: all commands pass; the header contains no search, comment, like, or publish control.

- [ ] **Step 6: Commit the shell**

```bash
git add frontend/src/app frontend/src/components/layout frontend/src/components/theme frontend/src/components/ui frontend/src/lib/theme
git commit -m "feat: add responsive themed application shell"
```

---

### Task 4: Implement secure authentication and session BFF routes

**Files:**
- Create: `frontend/src/lib/auth/session.ts`
- Create: `frontend/src/lib/auth/safe-return.ts`
- Test: `frontend/src/lib/auth/safe-return.test.ts`
- Create: `frontend/src/lib/api/protected-fetch.ts`
- Create: `frontend/src/app/api/auth/login/route.ts`
- Create: `frontend/src/app/api/auth/register/route.ts`
- Create: `frontend/src/app/api/auth/logout/route.ts`
- Create: `frontend/src/components/auth/auth-form.tsx`
- Test: `frontend/src/components/auth/auth-form.test.tsx`
- Create: `frontend/src/app/login/page.tsx`
- Create: `frontend/src/app/register/page.tsx`

**Interfaces:**
- Produces: `SESSION_COOKIE = "fake_news_session"`
- Produces: `getSessionToken(): Promise<string | null>`
- Produces: `setSessionCookie(response: NextResponse, token: string): void`
- Produces: `clearSessionCookie(response: NextResponse): void`
- Produces: `safeReturnTo(value: string | null): string`
- Produces: `protectedFetch<T>(path: ApiPath, init?: RequestInit): Promise<T>`

- [ ] **Step 1: Write failing safe-return and auth-form tests**

Create `frontend/src/lib/auth/safe-return.test.ts`:

```ts
import { safeReturnTo } from "./safe-return";

it.each([null, "", "https://evil.example", "//evil.example", "/login"])(
  "rejects unsafe return target %s",
  (value) => expect(safeReturnTo(value)).toBe("/"),
);

it("accepts a same-origin content path", () => {
  expect(safeReturnTo("/news/7?from=favorites")).toBe("/news/7?from=favorites");
});
```

Create `frontend/src/components/auth/auth-form.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthForm } from "./auth-form";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

it("submits credentials without storing the returned session in browser storage", async () => {
  let resolveResponse!: (value: Response) => void;
  const responsePromise = new Promise<Response>((resolve) => { resolveResponse = resolve; });
  vi.stubGlobal("fetch", vi.fn(() => responsePromise));
  const localSpy = vi.spyOn(Storage.prototype, "setItem");
  render(<AuthForm mode="login" returnTo="/" />);
  await userEvent.type(screen.getByLabelText("用户名"), "reader_01");
  await userEvent.type(screen.getByLabelText("密码"), "password123");
  await userEvent.click(screen.getByRole("button", { name: "登录" }));
  expect(screen.getByRole("button", { name: "登录中…" })).toBeDisabled();
  resolveResponse(new Response(JSON.stringify({ code: 200, message: "登录成功", data: { userInfo: { id: 1, username: "reader_01" } } }), { status: 200 }));
  await screen.findByText("登录成功");
  expect(localSpy).not.toHaveBeenCalled();
  expect(replace).toHaveBeenCalledWith("/");
});
```

- [ ] **Step 2: Verify the tests fail**

Run:

```bash
npm --prefix frontend test -- src/lib/auth src/components/auth/auth-form.test.tsx
```

Expected: FAIL because the authentication modules do not exist.

- [ ] **Step 3: Implement the session boundary**

Create `session.ts` with:

```ts
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";

export const SESSION_COOKIE = "fake_news_session";
export async function getSessionToken() {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}
export function setSessionCookie(response: NextResponse, token: string) {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 2,
  });
}
export function clearSessionCookie(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 0 });
}
```

Implement `safeReturnTo` by requiring a single leading `/`, rejecting `//`, `/login`, and `/register`, and parsing with `new URL(value, "http://local")` to ensure the origin remains local.

Implement `protectedFetch` by reading the Cookie server-side, throwing `ApiError(401, "请先登录")` when absent, and adding the Bearer header without returning it.

- [ ] **Step 4: Implement login, registration, logout, and forms**

`POST /api/auth/login` and `POST /api/auth/register` must call the matching FastAPI endpoint, store `data.token`, and return only non-sensitive user data. Login uses `登录成功`; registration uses `注册成功`:

```ts
NextResponse.json({ code: 200, message: "登录成功", data: { userInfo: data.userInfo } })
```

On `ApiError`, return `{code, message, data}` with the same status. `POST /api/auth/logout` must call FastAPI with the current Bearer Token, clear the Cookie in both success and error responses, and never accept a token from the request body.

`AuthForm` uses visible labels, password show/hide, `autocomplete="username"` and `autocomplete="current-password"`/`new-password`, inline `422` errors, a disabled loading button, and `router.replace(safeReturnTo(returnTo))` after success.

- [ ] **Step 5: Verify the authentication boundary**

Run:

```bash
npm --prefix frontend test -- src/lib/auth src/components/auth/auth-form.test.tsx
npm --prefix frontend run typecheck
npm --prefix frontend run lint
```

Expected: tests pass; `rg "localStorage|sessionStorage" frontend/src` finds no authentication storage; Route Handler JSON contains no `token` field.

- [ ] **Step 6: Commit authentication**

```bash
git add frontend/src/lib/auth frontend/src/lib/api/protected-fetch.ts frontend/src/app/api/auth frontend/src/components/auth frontend/src/app/login frontend/src/app/register
git commit -m "feat: add secure BFF authentication"
```

---

### Task 5: Implement the category-driven SSR homepage

**Files:**
- Create: `frontend/src/lib/api/news.ts`
- Create: `frontend/src/lib/validation/news-query.ts`
- Test: `frontend/src/lib/validation/news-query.test.ts`
- Create: `frontend/src/components/news/category-nav.tsx`
- Create: `frontend/src/components/news/news-card.tsx`
- Test: `frontend/src/components/news/news-card.test.tsx`
- Create: `frontend/src/components/news/featured-news-card.tsx`
- Create: `frontend/src/components/news/news-list.tsx`
- Create: `frontend/src/components/news/pagination.tsx`
- Modify: `frontend/src/app/page.tsx`
- Modify: `frontend/src/app/loading.tsx`

**Interfaces:**
- Produces: `getCategories(): Promise<Category[]>`
- Produces: `getNewsList(input: { categoryId: number; page: number; pageSize: number }): Promise<NewsList>`
- Produces: `selectCategory(categories: Category[], raw: string | undefined): Category | null`
- Produces: `parsePositivePage(raw: string | undefined): number`
- Consumes: `fetchApi`, `Category`, `NewsListItem`

- [ ] **Step 1: Write failing query and link-side-effect tests**

Create `news-query.test.ts`:

```ts
import { parsePositivePage, selectCategory } from "./news-query";

const categories = [{ id: 3, name: "国内", sortOrder: 1 }, { id: 8, name: "科技", sortOrder: 2 }];

it("uses the requested enabled category", () => expect(selectCategory(categories, "8")?.id).toBe(8));
it("falls back to the first category", () => expect(selectCategory(categories, "999")?.id).toBe(3));
it("returns null for no categories", () => expect(selectCategory([], undefined)).toBeNull());
it.each([[undefined, 1], ["0", 1], ["abc", 1], ["3", 3]])("normalizes page %s", (raw, expected) => expect(parsePositivePage(raw)).toBe(expected));
```

Create `news-card.test.tsx` and assert the rendered Next link points to `/news/11` and receives `prefetch={false}` through a mocked `next/link`.

- [ ] **Step 2: Run the focused tests and verify failure**

```bash
npm --prefix frontend test -- src/lib/validation/news-query.test.ts src/components/news/news-card.test.tsx
```

Expected: FAIL because the query helpers and card do not exist.

- [ ] **Step 3: Implement news queries and query normalization**

Use exact FastAPI paths:

```ts
export const getCategories = () => fetchApi<Category[]>("/api/news/categories", { next: { revalidate: 300 } });
export const getNewsList = ({ categoryId, page, pageSize }: { categoryId: number; page: number; pageSize: number }) =>
  fetchApi<NewsList>(`/api/news/list?categoryId=${categoryId}&page=${page}&pageSize=${pageSize}`, { next: { revalidate: 30 } });
```

`selectCategory` must only return an object present in the backend category array. `parsePositivePage` must accept positive base-10 integers and return 1 otherwise.

- [ ] **Step 4: Implement homepage components and page**

The server page must:

1. await categories;
2. await `searchParams: Promise<{categoryId?: string; page?: string}>` and select `categoryId` or the first category;
3. show a category-empty state when no category exists;
4. fetch page size 10;
5. redirect missing or invalid category input to `/?categoryId={firstEnabledId}&page=1`, then render the first item through `FeaturedNewsCard` and remaining items through `NewsList` without reordering;
6. render URL-based previous/next pagination from `total` and `hasMore`.

Every news link must set `prefetch={false}`. Cards display only backend fields: title, summary, cover, author, source, publish time, isTop, viewCount, and favoriteCount. No like button is rendered.

- [ ] **Step 5: Verify SSR homepage behavior**

Run:

```bash
npm --prefix frontend test -- src/lib/validation/news-query.test.ts src/components/news/news-card.test.tsx
npm --prefix frontend run typecheck
npm --prefix frontend run lint
```

Expected: all commands pass; `rg "prefetch=\{false\}" frontend/src/components/news` finds both standard and featured detail links.

- [ ] **Step 6: Commit the homepage**

```bash
git add frontend/src/lib/api/news.ts frontend/src/lib/validation/news-query* frontend/src/components/news frontend/src/app/page.tsx frontend/src/app/loading.tsx
git commit -m "feat: add category-driven news homepage"
```

---

### Task 6: Implement safe dynamic news detail rendering

**Files:**
- Create: `frontend/src/lib/content/safe-url.ts`
- Test: `frontend/src/lib/content/safe-url.test.ts`
- Create: `frontend/src/lib/content/sanitize-news-html.ts`
- Test: `frontend/src/lib/content/sanitize-news-html.test.ts`
- Create: `frontend/src/components/news/article-content.tsx`
- Create: `frontend/src/components/news/safe-news-image.tsx`
- Create: `frontend/src/components/news/related-news.tsx`
- Create: `frontend/src/app/news/[newsId]/page.tsx`
- Modify: `frontend/src/app/not-found.tsx`

**Interfaces:**
- Produces: `safeHttpUrl(value: string | null | undefined): string | null`
- Produces: `sanitizeNewsHtml(html: string): string`
- Produces: `getNewsDetail(newsId: number): Promise<NewsDetail>` with `cache: "no-store"`

- [ ] **Step 1: Write failing URL and sanitizer tests**

Create `safe-url.test.ts`:

```ts
import { safeHttpUrl } from "./safe-url";

it.each(["https://news.example/a", "http://news.example/a"])("accepts %s", (url) => expect(safeHttpUrl(url)).toBe(url));
it.each(["javascript:alert(1)", "data:text/html,x", "//evil.example", "not-a-url", null])("rejects %s", (url) => expect(safeHttpUrl(url)).toBeNull());
```

Create `sanitize-news-html.test.ts`:

```ts
import { sanitizeNewsHtml } from "./sanitize-news-html";

it("removes scripts, event handlers, and dangerous protocols", () => {
  const dirty = '<p onclick="alert(1)">正文</p><script>alert(1)</script><a href="javascript:alert(1)">危险</a>';
  const clean = sanitizeNewsHtml(dirty);
  expect(clean).toContain("<p>正文</p>");
  expect(clean).not.toMatch(/script|onclick|javascript:/i);
});
```

- [ ] **Step 2: Verify the tests fail**

```bash
npm --prefix frontend test -- src/lib/content
```

Expected: FAIL because content safety modules do not exist.

- [ ] **Step 3: Implement protocol validation and server-only sanitization**

`safeHttpUrl` must construct `new URL(value)` and return the string only for `http:` or `https:`.

`sanitizeNewsHtml` must import `server-only` and configure `sanitize-html` with this allowlist:

```ts
const allowedTags = ["p", "h2", "h3", "h4", "ul", "ol", "li", "strong", "em", "blockquote", "figure", "figcaption", "br", "pre", "code", "a", "img"];
const allowedAttributes = {
  a: ["href", "title", "target", "rel"],
  img: ["src", "alt", "title", "width", "height", "loading"],
};
```

Set `allowedSchemes: ["http", "https"]`, `allowProtocolRelative: false`, and transform links to add `target="_blank"` and `rel="noopener noreferrer"`.

- [ ] **Step 4: Implement the dynamic detail page**

`getNewsDetail(newsId)` must call:

```ts
fetchApi<NewsDetail>(`/api/news/detail?newsId=${newsId}`, { cache: "no-store" });
```

The page awaits `params: Promise<{newsId: string}>`, validates a positive integer route parameter, calls `notFound()` for invalid IDs and backend 404, sanitizes `detail.content` on the server, and renders related items through links with `prefetch={false}`. `SafeNewsImage` uses a native responsive `<img>` with declared aspect ratio and a themed fallback when `safeHttpUrl` rejects the source or the image fails.

- [ ] **Step 5: Verify content safety and dynamic behavior**

```bash
npm --prefix frontend test -- src/lib/content
npm --prefix frontend run typecheck
npm --prefix frontend run lint
rg -n "no-store|prefetch=\{false\}" frontend/src/app/news frontend/src/components/news
```

Expected: tests pass; detail fetch contains `no-store`; every related detail link disables prefetch.

- [ ] **Step 6: Commit detail rendering**

```bash
git add frontend/src/lib/content frontend/src/lib/api/news.ts frontend/src/components/news frontend/src/app/news frontend/src/app/not-found.tsx
git commit -m "feat: add safe dynamic news detail page"
```

---

### Task 7: Add favorite state and history recording to news detail

**Files:**
- Create: `frontend/src/lib/api/proxy-response.ts`
- Create: `frontend/src/app/api/favorite/check/route.ts`
- Create: `frontend/src/app/api/favorite/add/route.ts`
- Create: `frontend/src/app/api/favorite/remove/route.ts`
- Create: `frontend/src/app/api/history/add/route.ts`
- Create: `frontend/src/components/news/favorite-button.tsx`
- Test: `frontend/src/components/news/favorite-button.test.tsx`
- Create: `frontend/src/components/news/history-recorder.tsx`
- Test: `frontend/src/components/news/history-recorder.test.tsx`
- Modify: `frontend/src/app/news/[newsId]/page.tsx`

**Interfaces:**
- Produces: browser routes `/api/favorite/check`, `/api/favorite/add`, `/api/favorite/remove`, `/api/history/add`
- Produces: `FavoriteButton({ newsId, initialFavorite, authenticated })`
- Produces: `HistoryRecorder({ newsId, authenticated })`
- Consumes: `protectedFetch`, `ApiError`, `clearSessionCookie`

- [ ] **Step 1: Write failing client interaction tests**

Create this unauthenticated favorite case in `favorite-button.test.tsx`:

```tsx
it("redirects an unauthenticated user without issuing a mutation", async () => {
  render(<FavoriteButton newsId={7} initialFavorite={false} authenticated={false} />);
  await userEvent.click(screen.getByRole("button", { name: "收藏" }));
  expect(fetch).not.toHaveBeenCalled();
  expect(mockPush).toHaveBeenCalledWith("/login?returnTo=%2Fnews%2F7");
});
```

`history-recorder.test.tsx` must render and rerender the component, then assert `fetch("/api/history/add?newsId=7", {method: "POST"})` is called once.

- [ ] **Step 2: Run focused tests and verify failure**

```bash
npm --prefix frontend test -- src/components/news/favorite-button.test.tsx src/components/news/history-recorder.test.tsx
```

Expected: FAIL because both client components do not exist.

- [ ] **Step 3: Implement protected Route Handlers**

Each handler must derive `newsId` from `request.nextUrl.searchParams`, reject non-positive integers with a structured 422 response, and call the exact FastAPI path:

```text
GET    /api/favorite/check?newsId={id}
POST   /api/favorite/add?newsId={id}
DELETE /api/favorite/remove?newsId={id}
POST   /api/history/add?newsId={id}
```

`proxy-response.ts` converts `ApiError` to `{code, message, data}` and clears the session Cookie on 401. It must never echo request headers or backend exception objects.

- [ ] **Step 4: Implement FavoriteButton and HistoryRecorder**

`FavoriteButton` uses pessimistic updates: disable during submission, wait for success, then change label and `aria-pressed`. On 409 it calls the check endpoint and replaces local state. On 401 it routes to the safe login return path.

`HistoryRecorder` is a client component with `const sent = useRef(false)`. In an effect, it returns when unauthenticated or already sent; otherwise sets the ref before issuing the POST. Failure remains non-blocking and logs only `console.warn("history add failed", {status})`, never headers, body, Cookie, Token, username, or backend exception text.

- [ ] **Step 5: Integrate and verify detail actions**

The server detail page reads `getSessionToken()`. When present, it obtains initial favorite state with the backend token; when absent, it renders `FavoriteButton` unauthenticated. Render `HistoryRecorder` only after a successful detail response.

Run:

```bash
npm --prefix frontend test -- src/components/news/favorite-button.test.tsx src/components/news/history-recorder.test.tsx
npm --prefix frontend run typecheck
npm --prefix frontend run lint
```

Expected: tests and static checks pass; there is no client-readable Token.

- [ ] **Step 6: Commit detail user actions**

```bash
git add frontend/src/lib/api/proxy-response.ts frontend/src/app/api/favorite frontend/src/app/api/history/add frontend/src/components/news frontend/src/app/news
git commit -m "feat: add favorite and history detail actions"
```

---

### Task 8: Implement profile and password management

**Files:**
- Create: `frontend/src/app/account/layout.tsx`
- Create: `frontend/src/components/account/account-nav.tsx`
- Create: `frontend/src/app/api/users/info/route.ts`
- Create: `frontend/src/app/api/users/password/route.ts`
- Create: `frontend/src/lib/validation/field-errors.ts`
- Test: `frontend/src/lib/validation/field-errors.test.ts`
- Create: `frontend/src/components/account/profile-form.tsx`
- Test: `frontend/src/components/account/profile-form.test.tsx`
- Create: `frontend/src/components/account/password-form.tsx`
- Test: `frontend/src/components/account/password-form.test.tsx`
- Create: `frontend/src/app/account/profile/page.tsx`
- Create: `frontend/src/app/account/security/page.tsx`

**Interfaces:**
- Produces: `issuesToFieldErrors(issues: ValidationIssue[]): Record<string, string>`
- Produces: protected browser routes `GET/PATCH /api/users/info`, `PATCH /api/users/password`
- Consumes: `UserInfo`, `protectedFetch`, `safeReturnTo`, `clearSessionCookie`

- [ ] **Step 1: Write failing validation and form tests**

Create `field-errors.test.ts`:

```ts
import { issuesToFieldErrors } from "./field-errors";

it("maps FastAPI locations to camelCase form fields", () => {
  expect(issuesToFieldErrors([
    { location: ["body", "newPassword"], message: "至少 8 个字符", type: "string_too_short" },
  ])).toEqual({ newPassword: "至少 8 个字符" });
});
```

Create these focused form cases:

```tsx
it("PATCHes only changed profile fields", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ code: 200, message: "修改成功", data: { id: 1, username: "reader_01", nickname: "新昵称" } }), { status: 200 })));
  render(<ProfileForm user={{ id: 1, username: "reader_01", nickname: "旧昵称", avatar: null, email: null, gender: 0, bio: null, phone: null }} />);
  await userEvent.clear(screen.getByLabelText("昵称"));
  await userEvent.type(screen.getByLabelText("昵称"), "新昵称");
  await userEvent.click(screen.getByRole("button", { name: "保存资料" }));
  expect(fetch).toHaveBeenCalledWith("/api/users/info", expect.objectContaining({ method: "PATCH", body: JSON.stringify({ nickname: "新昵称" }) }));
});

it("blocks mismatched password confirmation", async () => {
  const request = vi.fn();
  vi.stubGlobal("fetch", request);
  render(<PasswordForm />);
  await userEvent.type(screen.getByLabelText("旧密码"), "password123");
  await userEvent.type(screen.getByLabelText("新密码"), "password456");
  await userEvent.type(screen.getByLabelText("确认新密码"), "password789");
  await userEvent.click(screen.getByRole("button", { name: "修改密码" }));
  expect(screen.getByText("两次输入的新密码不一致")).toBeVisible();
  expect(request).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Verify tests fail**

```bash
npm --prefix frontend test -- src/lib/validation/field-errors.test.ts src/components/account/profile-form.test.tsx src/components/account/password-form.test.tsx
```

Expected: FAIL because field mapping and forms do not exist.

- [ ] **Step 3: Implement protected user Route Handlers**

Forward exact methods and bodies:

```text
GET   /api/users/info     -> GET   FastAPI /api/users/info
PATCH /api/users/info     -> PATCH FastAPI /api/users/info
PATCH /api/users/password -> PATCH FastAPI /api/users/password
```

The password Route Handler clears the session Cookie after a 200 response. All handlers clear it on 401 through `proxy-response.ts`.

- [ ] **Step 4: Implement account layout and forms**

`account/layout.tsx` renders the account shell and `AccountNav`. Add `requireSession(returnTo: string): Promise<string>` to `session.ts`; it returns the Token or redirects to `/login?returnTo=${encodeURIComponent(returnTo)}`. Each account page calls it with its exact path (`/account/profile`, `/account/favorites`, `/account/history`, or `/account/security`) before fetching data. `AccountNav` contains only `个人资料`, `我的收藏`, `浏览历史`, `账户安全` and visually separates `退出登录`.

`ProfileForm` supports `nickname`, `avatar`, `email`, `gender`, `bio`, and `phone`, builds a PATCH body from fields whose values differ from the server snapshot, and refuses an empty PATCH. `PasswordForm` sends exact camelCase keys `oldPassword`, `newPassword`, `confirmPassword`; after success it routes to `/login?passwordChanged=1`.

- [ ] **Step 5: Verify profile and password behavior**

```bash
npm --prefix frontend test -- src/lib/validation/field-errors.test.ts src/components/account/profile-form.test.tsx src/components/account/password-form.test.tsx
npm --prefix frontend run typecheck
npm --prefix frontend run lint
```

Expected: tests pass; password success removes `fake_news_session`; no form logs field values.

- [ ] **Step 6: Commit account settings**

```bash
git add frontend/src/app/account frontend/src/app/api/users frontend/src/components/account frontend/src/lib/validation
git commit -m "feat: add profile and security settings"
```

---

### Task 9: Implement favorites and browsing history management

**Files:**
- Create: `frontend/src/app/api/favorite/list/route.ts`
- Create: `frontend/src/app/api/favorite/clear/route.ts`
- Create: `frontend/src/app/api/history/list/route.ts`
- Create: `frontend/src/app/api/history/delete/[historyId]/route.ts`
- Create: `frontend/src/app/api/history/clear/route.ts`
- Create: `frontend/src/components/account/favorite-list.tsx`
- Test: `frontend/src/components/account/favorite-list.test.tsx`
- Create: `frontend/src/components/account/history-list.tsx`
- Test: `frontend/src/components/account/history-list.test.tsx`
- Create: `frontend/src/components/ui/confirm-dialog.tsx`
- Create: `frontend/src/app/account/favorites/page.tsx`
- Create: `frontend/src/app/account/history/page.tsx`

**Interfaces:**
- Produces: protected list/action BFF routes that never accept `userId`
- Produces: `FavoriteListView({ data, page })` and `HistoryListView({ data, page })`
- Consumes: `FavoriteList`, `HistoryList`, `NewsCard`, `ConfirmDialog`

- [ ] **Step 1: Write failing list action tests**

Create the following focused cases with deterministic `FavoriteList` and `HistoryList` fixtures:

```tsx
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
const favoriteFixture = { list: [{ favoriteId: 3, newsId: 7, title: "测试新闻", summary: "摘要", coverImageUrl: null, author: "编辑部", sourceName: "Fake News", publishTime: "2026-08-03T08:00:00", favoriteTime: "2026-08-03T09:00:00" }], total: 1, hasMore: false };
const historyFixture = { list: [{ historyId: 12, newsId: 7, title: "测试新闻", summary: "摘要", coverImageUrl: null, author: "编辑部", sourceName: "Fake News", publishTime: "2026-08-03T08:00:00", viewCount: 1, isLiked: 0, firstViewAt: "2026-08-03T08:30:00", lastViewAt: "2026-08-03T09:00:00", likedAt: null }], total: 1, hasMore: false };

it("removes a favorite using only newsId", async () => {
  const request = vi.fn().mockResolvedValue(new Response(JSON.stringify({ code: 200, message: "取消收藏成功", data: null }), { status: 200 }));
  vi.stubGlobal("fetch", request);
  render(<FavoriteListView data={favoriteFixture} page={1} />);
  await userEvent.click(screen.getByRole("button", { name: "取消收藏" }));
  expect(request).toHaveBeenCalledWith("/api/favorite/remove?newsId=7", expect.objectContaining({ method: "DELETE" }));
  expect(refresh).toHaveBeenCalledOnce();
});

it("deletes history by historyId without accepting userId", async () => {
  const request = vi.fn().mockResolvedValue(new Response(JSON.stringify({ code: 200, message: "删除成功", data: null }), { status: 200 }));
  vi.stubGlobal("fetch", request);
  render(<HistoryListView data={historyFixture} page={1} />);
  await userEvent.click(screen.getByRole("button", { name: "删除记录" }));
  expect(request).toHaveBeenCalledWith("/api/history/delete/12", expect.objectContaining({ method: "DELETE" }));
  expect(String(request.mock.calls[0][0])).not.toContain("userId");
});

it("does not clear favorites before confirmation", async () => {
  const request = vi.fn();
  vi.stubGlobal("fetch", request);
  render(<FavoriteListView data={favoriteFixture} page={1} />);
  await userEvent.click(screen.getByRole("button", { name: "清空收藏" }));
  expect(request).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: "确认清空收藏" }));
  expect(request).toHaveBeenCalledWith("/api/favorite/clear", expect.objectContaining({ method: "DELETE" }));
});
```

- [ ] **Step 2: Verify list tests fail**

```bash
npm --prefix frontend test -- src/components/account/favorite-list.test.tsx src/components/account/history-list.test.tsx
```

Expected: FAIL because list components do not exist.

- [ ] **Step 3: Implement list and destructive-action handlers**

Forward exact FastAPI operations:

```text
GET    /api/favorite/list?page={page}&pageSize=10
DELETE /api/favorite/clear
GET    /api/history/list?page={page}&pageSize=10
DELETE /api/history/delete/{historyId}
DELETE /api/history/clear
```

Validate `page` and `historyId` as positive integers. Never read or forward a client `userId`; ownership remains derived from the Token in FastAPI.

- [ ] **Step 4: Implement account list pages**

Render backend `list`, `total`, and `hasMore` without recalculating totals. Each row links to `/news/{newsId}` with `prefetch={false}`. Empty states use `还没有收藏新闻` and `还没有浏览记录`. Clear buttons use `ConfirmDialog`, remain disabled during submission, and refresh only after success.

- [ ] **Step 5: Verify ownership-safe mutations and pagination**

```bash
npm --prefix frontend test -- src/components/account/favorite-list.test.tsx src/components/account/history-list.test.tsx
npm --prefix frontend run typecheck
npm --prefix frontend run lint
rg -n "userId" frontend/src/app/api/favorite frontend/src/app/api/history
```

Expected: tests pass; the final `rg` returns no matches.

- [ ] **Step 6: Commit account collections**

```bash
git add frontend/src/app/api/favorite frontend/src/app/api/history frontend/src/app/account/favorites frontend/src/app/account/history frontend/src/components/account frontend/src/components/ui/confirm-dialog.tsx
git commit -m "feat: add favorites and history management"
```

---

### Task 10: Implement pointer-aware motion with accessible fallbacks

**Files:**
- Create: `frontend/src/components/motion/pointer-tilt-card.tsx`
- Test: `frontend/src/components/motion/pointer-tilt-card.test.tsx`
- Create: `frontend/src/components/motion/magnetic-action.tsx`
- Test: `frontend/src/components/motion/magnetic-action.test.tsx`
- Modify: `frontend/src/components/news/featured-news-card.tsx`
- Modify: `frontend/src/app/globals.css`

**Interfaces:**
- Produces: `PointerTiltCard({ children, className })`
- Produces: `MagneticAction({ children, className })`
- Consumes: `matchMedia("(pointer: fine)")`, `matchMedia("(prefers-reduced-motion: reduce)")`

- [ ] **Step 1: Write failing motion-gating tests**

Create a `matchMedia` mock and assert:

```tsx
it("does not apply pointer transforms when reduced motion is enabled", () => {
  mockMedia({ finePointer: true, reducedMotion: true });
  render(<PointerTiltCard><span>新闻</span></PointerTiltCard>);
  const card = screen.getByText("新闻").parentElement!;
  fireEvent.pointerMove(card, { clientX: 10, clientY: 10 });
  expect(card.style.getPropertyValue("--tilt-x")).toBe("");
  expect(card.style.getPropertyValue("--tilt-y")).toBe("");
});
```

Add a fine-pointer test that verifies pointer movement updates CSS variables `--tilt-x`, `--tilt-y`, `--glow-x`, and `--glow-y`, then resets them on pointer leave.

- [ ] **Step 2: Verify motion tests fail**

```bash
npm --prefix frontend test -- src/components/motion
```

Expected: FAIL because motion components do not exist.

- [ ] **Step 3: Implement bounded pointer transforms**

`PointerTiltCard` must keep the system cursor, cap rotation to ±2 degrees, use `requestAnimationFrame` for pointer updates, and cancel the scheduled frame on unmount. `MagneticAction` caps translation to ±4px and resets on pointer leave or blur. Neither component attaches pointer handlers when the device lacks a fine pointer or requests reduced motion.

CSS applies only `transform`, `opacity`, border, and shadow transitions in 150–300ms. Add:

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    scroll-behavior: auto !important;
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
```

- [ ] **Step 4: Integrate only into the featured card**

Wrap `FeaturedNewsCard` with `PointerTiltCard` and its arrow control with `MagneticAction`. Do not apply 3D motion to every list row, forms, article body, account pages, or destructive controls.

- [ ] **Step 5: Verify performance and fallback behavior**

```bash
npm --prefix frontend test -- src/components/motion
npm --prefix frontend run typecheck
npm --prefix frontend run lint
rg -n "cursor:\s*none|cursor-none" frontend/src
```

Expected: tests pass; the final search returns no custom-cursor CSS.

- [ ] **Step 6: Commit pointer motion**

```bash
git add frontend/src/components/motion frontend/src/components/news/featured-news-card.tsx frontend/src/app/globals.css
git commit -m "feat: add accessible pointer interactions"
```

---

### Task 11: Complete loading, empty, error, and accessibility states

**Files:**
- Create: `frontend/src/lib/api/user-message.ts`
- Test: `frontend/src/lib/api/user-message.test.ts`
- Create: `frontend/src/components/ui/loading-skeleton.tsx`
- Create: `frontend/src/components/ui/empty-state.tsx`
- Create: `frontend/src/components/ui/inline-error.tsx`
- Create: `frontend/src/components/ui/toast-region.tsx`
- Modify: `frontend/src/app/error.tsx`
- Modify: `frontend/src/app/loading.tsx`
- Modify: `frontend/src/app/not-found.tsx`
- Modify: all form and list components created in Tasks 4–9

**Interfaces:**
- Produces: `userMessageForStatus(status: number): { title: string; action: "login" | "retry" | "refresh" | "home" }`
- Produces shared semantic loading, empty, inline error, and `aria-live` components

- [ ] **Step 1: Write the failing status mapping test**

Create `user-message.test.ts`:

```ts
import { userMessageForStatus } from "./user-message";

it.each([
  [401, { title: "登录状态已失效", action: "login" }],
  [404, { title: "没有找到这条新闻", action: "home" }],
  [409, { title: "数据状态已发生变化", action: "refresh" }],
  [422, { title: "请检查填写内容", action: "refresh" }],
  [500, { title: "服务出现异常", action: "retry" }],
  [503, { title: "服务暂时不可用", action: "retry" }],
])("maps %i", (status, expected) => expect(userMessageForStatus(status)).toEqual(expected));
```

- [ ] **Step 2: Verify the mapping test fails**

```bash
npm --prefix frontend test -- src/lib/api/user-message.test.ts
```

Expected: FAIL because `user-message.ts` does not exist.

- [ ] **Step 3: Implement shared feedback states**

Implement the exact mapping above, defaulting to `{title: "请求未完成", action: "retry"}`. `InlineError` renders the backend-safe message and a concrete retry/refresh action. `ToastRegion` uses `role="status"` and `aria-live="polite"` without moving focus. `LoadingSkeleton` reserves card and image geometry and is marked `aria-hidden="true"` while adjacent text announces `正在加载`.

- [ ] **Step 4: Wire states into every route**

Apply these rules:

- 401 clears the Cookie in the BFF and sends the client to login.
- 404 uses `not-found.tsx` with a home link.
- 409 refreshes favorite state.
- 422 renders each field error below its input and focuses the first invalid field.
- 500 and 503 keep existing list data and show retry controls.
- Empty categories, news, favorites, and history use distinct Chinese copy.
- Fixed headers and mobile navigation reserve content space; no nested main scroll region is introduced.

- [ ] **Step 5: Run the full component suite and static checks**

```bash
npm --prefix frontend test
npm --prefix frontend run typecheck
npm --prefix frontend run lint
```

Expected: all unit/component tests pass. Keyboard-only traversal reaches header, category navigation, content, pagination, account navigation, and forms in visual order.

- [ ] **Step 6: Commit shared states**

```bash
git add frontend/src/lib/api/user-message* frontend/src/components/ui frontend/src/app frontend/src/components
git commit -m "feat: add resilient accessible UI states"
```

---

### Task 12: Add isolated end-to-end, visual, and security verification

**Files:**
- Create: `frontend/playwright.config.ts`
- Create: `frontend/e2e/mock-fastapi.mjs`
- Create: `frontend/e2e/helpers.ts`
- Create: `frontend/e2e/public-news.spec.ts`
- Create: `frontend/e2e/authentication.spec.ts`
- Create: `frontend/e2e/account.spec.ts`
- Modify: `frontend/package.json`

**Interfaces:**
- Produces: isolated mock FastAPI at `http://127.0.0.1:4100`
- Produces: Playwright projects for desktop Chromium and 375px mobile Chromium
- Consumes: `FASTAPI_BASE_URL=http://127.0.0.1:4100`

- [ ] **Step 1: Write the E2E expectations before the mock server**

Create tests with these exact user stories:

```ts
test("分类切换和详情导航不会预取详情", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "科技" }).click();
  await expect(page).toHaveURL(/categoryId=2/);
  await page.getByRole("link", { name: "芯片行业进入新周期" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("芯片行业进入新周期");
});

test("Token remains HttpOnly and absent from browser storage", async ({ page, context }) => {
  await page.goto("/login");
  await page.getByLabel("用户名").fill("reader_01");
  await page.getByLabel("密码").fill("password123");
  await page.getByRole("button", { name: "登录" }).click();
  const cookie = (await context.cookies()).find((item) => item.name === "fake_news_session");
  expect(cookie?.httpOnly).toBe(true);
  expect(await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length }))).toEqual({ local: 0, session: 0 });
});
```

Add these account assertions:

```ts
test("profile, collections, and password flows use protected BFF routes", async ({ page }) => {
  await loginAsReader(page);
  await page.goto("/account/profile");
  await page.getByLabel("昵称").fill("新昵称");
  await page.getByRole("button", { name: "保存资料" }).click();
  await expect(page.getByRole("status")).toContainText("修改成功");

  await page.goto("/account/favorites");
  await page.getByRole("button", { name: "取消收藏" }).click();
  await expect(page.getByText("还没有收藏新闻")).toBeVisible();

  await page.goto("/account/history");
  await page.getByRole("button", { name: "删除记录" }).click();
  await page.getByRole("button", { name: "清空历史" }).click();
  await page.getByRole("button", { name: "确认清空历史" }).click();
  await expect(page.getByText("还没有浏览记录")).toBeVisible();

  await page.goto("/account/security");
  await page.getByLabel("旧密码").fill("password123");
  await page.getByLabel("新密码").fill("password456");
  await page.getByLabel("确认新密码").fill("password456");
  await page.getByRole("button", { name: "修改密码" }).click();
  await expect(page).toHaveURL(/\/login\?passwordChanged=1/);
});
```

Create `frontend/e2e/helpers.ts`:

```ts
import type { Page } from "@playwright/test";

export async function loginAsReader(page: Page) {
  await page.goto("/login");
  await page.getByLabel("用户名").fill("reader_01");
  await page.getByLabel("密码").fill("password123");
  await page.getByRole("button", { name: "登录" }).click();
  await page.waitForURL("/");
}
```

- [ ] **Step 2: Run E2E to verify it fails**

```bash
npm --prefix frontend run test:e2e
```

Expected: FAIL because the mock FastAPI server and Playwright configuration do not exist.

- [ ] **Step 3: Implement the deterministic mock FastAPI server**

`mock-fastapi.mjs` must use Node `http.createServer`, parse method/path/query, and return the same `{code,message,data}` envelope as FastAPI. Define deterministic fixtures:

```js
const categories = [
  { id: 1, name: "国内", sortOrder: 1 },
  { id: 2, name: "科技", sortOrder: 2 },
];
const news = {
  1: [{ id: 10, categoryId: 1, title: "城市公共交通持续改善", summary: "公共交通服务覆盖扩大", coverImageUrl: null, author: "编辑部", sourceName: "Fake News", publishTime: "2026-08-03T08:00:00", isTop: 1, viewCount: 10, likeCount: 0, favoriteCount: 1 }],
  2: [{ id: 11, categoryId: 2, title: "芯片行业进入新周期", summary: "产业链继续优化", coverImageUrl: null, author: "科技组", sourceName: "Fake News", publishTime: "2026-08-03T09:00:00", isTop: 1, viewCount: 20, likeCount: 0, favoriteCount: 2 }],
};
let favorites = new Set([11]);
let history = [
  { historyId: 21, newsId: 10, title: "城市公共交通持续改善" },
  { historyId: 22, newsId: 11, title: "芯片行业进入新周期" },
];
let profile = { id: 1, username: "reader_01", nickname: "读者", avatar: null, email: null, gender: 0, bio: null, phone: null };
```

Implement this exact routing table; protected routes require `Authorization: Bearer e2e-token` and return `{code:401,message:"登录已失效",data:null}` otherwise:

```text
GET    /api/news/categories                -> categories
GET    /api/news/list                      -> news[categoryId] with total/hasMore
GET    /api/news/detail                    -> selected item + content + relatedNews
POST   /api/users/register                 -> userInfo + e2e-token
POST   /api/users/login                    -> userInfo + e2e-token for reader_01/password123
GET    /api/users/info                     -> current profile
PATCH  /api/users/info                     -> merge allowed profile fields
PATCH  /api/users/password                 -> 200 only when oldPassword=password123 and confirmation matches
POST   /api/users/logout                   -> 200 and invalidate the current mock token until next login
GET    /api/favorite/check                 -> {isFavorite:boolean}
POST   /api/favorite/add                   -> add newsId or return 409 when present
DELETE /api/favorite/remove                -> remove newsId idempotently
GET    /api/favorite/list                  -> current favorite list page
DELETE /api/favorite/clear                 -> empty favorites idempotently
POST   /api/history/add                    -> insert/update the news history row
GET    /api/history/list                   -> current history list page
DELETE /api/history/delete/{historyId}     -> remove only that history row
DELETE /api/history/clear                  -> empty history idempotently
```

The server mutates only in-memory favorite/history/profile state for the process lifetime and never connects to MySQL or Redis. Reset state when the mock process starts so every Playwright run is deterministic.

- [ ] **Step 4: Configure Playwright and accessibility checks**

Configure two `webServer` entries:

```ts
webServer: [
  { command: "node e2e/mock-fastapi.mjs", port: 4100, reuseExistingServer: false },
  { command: "cross-env FASTAPI_BASE_URL=http://127.0.0.1:4100 npm run dev -- --hostname 127.0.0.1 --port 3000", port: 3000, reuseExistingServer: false },
],
```

Configure desktop 1440×1000 and mobile 375×812 projects. Use `@axe-core/playwright` on home, detail, login, profile, favorites, and history pages; fail on serious or critical violations. Add light/dark screenshots at 375, 768, 1024, and 1440 widths, and a reduced-motion run that asserts featured-card transforms remain disabled.

- [ ] **Step 5: Run the complete frontend verification**

Run:

```bash
npm --prefix frontend run api:types
cp frontend/openapi.json /tmp/fake-news-openapi.before.json
cp frontend/src/lib/api/schema.d.ts /tmp/fake-news-schema.before.d.ts
.venv/bin/python -c "import json; from main import app; print(json.dumps(app.openapi(), ensure_ascii=False, indent=2))" > frontend/openapi.json
npm --prefix frontend run api:types
cmp -s /tmp/fake-news-openapi.before.json frontend/openapi.json
cmp -s /tmp/fake-news-schema.before.d.ts frontend/src/lib/api/schema.d.ts
npm --prefix frontend test
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build
npm --prefix frontend run test:e2e
```

Expected: every command exits 0; Playwright reports no serious/critical accessibility violations; screenshots contain no horizontal overflow or fixed-navigation overlap.

- [ ] **Step 6: Run backend regression tests because the OpenAPI contract is consumed**

Run from repository root:

```bash
source .venv/bin/activate
python -m unittest discover -s tests -v
ruff check .
```

Expected: existing backend unit tests and Ruff checks pass. If they fail before any backend edit, record the pre-existing failure without changing unrelated backend code.

- [ ] **Step 7: Commit E2E verification and generated contract**

```bash
git add frontend/playwright.config.ts frontend/e2e frontend/package.json frontend/package-lock.json frontend/openapi.json frontend/src/lib/api/schema.d.ts
git commit -m "test: add frontend end-to-end verification"
```

---

## Final Review Gate

- [ ] Confirm every route in the current FastAPI OpenAPI document is either represented in the frontend or intentionally excluded by the approved scope.
- [ ] Confirm no UI control implies unsupported search, comment, like, publish, upload, category management, or user management behavior.
- [ ] Confirm every news detail link uses `prefetch={false}` and detail data uses `no-store`.
- [ ] Confirm all protected Route Handlers derive identity only from `fake_news_session` and never accept `userId`.
- [ ] Confirm the browser never receives Token JSON and no sensitive value appears in logs.
- [ ] Confirm HTML sanitizer tests cover scripts, event handlers, dangerous protocols, links, and images.
- [ ] Confirm shallow/dark/system themes, 375/768/1024/1440 layouts, keyboard navigation, focus visibility, and reduced-motion behavior.
- [ ] Record exact versions from `frontend/package-lock.json` and the actual output of every verification command in the implementation handoff.
