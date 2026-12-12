import { render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { ApiError } from "@/lib/api/errors";

const api = vi.hoisted(() => ({ getNewsDetail: vi.fn() }));
const protectedApi = vi.hoisted(() => ({ protectedFetch: vi.fn() }));
const session = vi.hoisted(() => ({ getSessionToken: vi.fn() }));
const navigation = vi.hoisted(() => ({
  notFound: vi.fn((): never => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  push: vi.fn(),
}));
const linkCalls = vi.hoisted(() => [] as Array<{ href: string; prefetch?: boolean }>);

vi.mock("@/lib/api/news", () => api);
vi.mock("@/lib/api/protected-fetch", () => protectedApi);
vi.mock("@/lib/auth/session", () => session);
vi.mock("next/navigation", () => ({
  notFound: navigation.notFound,
  useRouter: () => ({ push: navigation.push }),
}));
vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    prefetch,
    ...props
  }: {
    children: ReactNode;
    href: string;
    prefetch?: boolean;
  }) => {
    linkCalls.push({ href, prefetch });
    return (
      <a href={href} {...props}>
        {children}
      </a>
    );
  },
}));

import NewsDetailPage from "./page";

const detailResponse = {
  detail: {
    id: 17,
    categoryId: 3,
    title: "安全新闻详情",
    summary: "详情摘要",
    coverImageUrl: "https://news.example/cover.jpg",
    author: "编辑甲",
    sourceName: "测试媒体",
    publishTime: "2026-08-03T10:00:00+08:00",
    isTop: 0,
    viewCount: 123,
    likeCount: 9,
    favoriteCount: 7,
    content: '<p onclick="alert(1)">正文</p><script>alert(1)</script>',
    sourceUrl: "javascript:alert(1)",
  },
  relatedNews: [
    {
      id: 18,
      categoryId: 3,
      title: "相关新闻",
      summary: "相关新闻摘要",
      coverImageUrl: null,
      author: "编辑乙",
      sourceName: "测试媒体",
      publishTime: "2026-08-03T09:00:00+08:00",
      isTop: 0,
      viewCount: 12,
      likeCount: 1,
      favoriteCount: 2,
    },
  ],
};

beforeEach(() => {
  api.getNewsDetail.mockReset();
  protectedApi.protectedFetch.mockReset();
  session.getSessionToken.mockReset();
  session.getSessionToken.mockResolvedValue(null);
  navigation.notFound.mockClear();
  navigation.push.mockClear();
  linkCalls.length = 0;
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it.each(["0", "-1", "1.5", "1e2", "abc"])(
  "uses notFound for invalid news id %s",
  async (newsId) => {
    await expect(
      NewsDetailPage({ params: Promise.resolve({ newsId }) }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(api.getNewsDetail).not.toHaveBeenCalled();
    expect(navigation.notFound).toHaveBeenCalledOnce();
  },
);

it("uses notFound when the backend returns 404", async () => {
  api.getNewsDetail.mockRejectedValue(new ApiError(404, "新闻不存在"));

  await expect(
    NewsDetailPage({ params: Promise.resolve({ newsId: "17" }) }),
  ).rejects.toThrow("NEXT_NOT_FOUND");
  expect(navigation.notFound).toHaveBeenCalledOnce();
});

it("renders sanitized content, rejects unsafe source URLs, and disables related prefetch", async () => {
  api.getNewsDetail.mockResolvedValue(detailResponse);

  render(
    await NewsDetailPage({ params: Promise.resolve({ newsId: "17" }) }),
  );

  expect(screen.getByRole("heading", { name: "安全新闻详情" })).toBeVisible();
  expect(screen.getByText("正文")).not.toHaveAttribute("onclick");
  expect(document.querySelector("script")).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /查看原文/ })).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: /相关新闻/ })).toHaveAttribute(
    "href",
    "/news/18",
  );
  expect(linkCalls).toContainEqual({ href: "/news/18", prefetch: false });
});

it("renders an unauthenticated favorite action without checking protected state", async () => {
  api.getNewsDetail.mockResolvedValue(detailResponse);

  render(
    await NewsDetailPage({ params: Promise.resolve({ newsId: "17" }) }),
  );

  expect(screen.getByRole("button", { name: "收藏" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  expect(protectedApi.protectedFetch).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});

it("loads initial favorite state and records history for an authenticated detail view", async () => {
  api.getNewsDetail.mockResolvedValue(detailResponse);
  session.getSessionToken.mockResolvedValue("cookie-token");
  protectedApi.protectedFetch.mockResolvedValue({ isFavorite: true });
  const historyRequest = vi.fn().mockResolvedValue(new Response(null));
  vi.stubGlobal("fetch", historyRequest);

  render(
    await NewsDetailPage({ params: Promise.resolve({ newsId: "17" }) }),
  );

  expect(protectedApi.protectedFetch).toHaveBeenCalledWith(
    "/api/favorite/check?newsId=17",
    { method: "GET" },
  );
  expect(
    screen.getByRole("button", { name: "已收藏" }),
  ).toHaveAttribute("aria-pressed", "true");
  await waitFor(() => {
    expect(historyRequest).toHaveBeenCalledWith(
      "/api/history/add?newsId=17",
      { method: "POST" },
    );
  });
});

it("keeps a public detail readable when the stored session is stale", async () => {
  api.getNewsDetail.mockResolvedValue(detailResponse);
  session.getSessionToken.mockResolvedValue("stale-cookie-token");
  protectedApi.protectedFetch.mockRejectedValue(
    new ApiError(401, "登录已失效"),
  );
  const invalidationRequest = vi.fn().mockResolvedValue(new Response(null));
  vi.stubGlobal("fetch", invalidationRequest);

  render(
    await NewsDetailPage({ params: Promise.resolve({ newsId: "17" }) }),
  );

  expect(screen.getByRole("heading", { name: "安全新闻详情" })).toBeVisible();
  expect(screen.getByRole("button", { name: "收藏" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await waitFor(() => {
    expect(invalidationRequest).toHaveBeenCalledExactlyOnceWith(
      "/api/auth/session?returnTo=%2Fnews%2F17",
      { method: "GET", redirect: "manual" },
    );
  });
  expect(api.getNewsDetail).toHaveBeenCalledOnce();
});
