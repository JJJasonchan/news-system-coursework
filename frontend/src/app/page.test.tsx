import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiError } from "@/lib/api/errors";

const api = vi.hoisted(() => ({
  getCategories: vi.fn(),
  getNewsList: vi.fn(),
}));
const navigation = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("@/lib/api/news", () => api);
vi.mock("@/components/layout/home-sidebar", () => ({ HomeSidebar: () => <aside>阅读与分类</aside> }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  useRouter: () => ({ refresh: navigation.refresh }),
}));

import HomePage from "./page";

beforeEach(() => {
  api.getCategories.mockReset();
  api.getNewsList.mockReset();
  navigation.refresh.mockReset();
  api.getCategories.mockResolvedValue([
    { id: 1, name: "国内", sortOrder: 1 },
  ]);
  api.getNewsList.mockResolvedValue({
    list: [],
    total: 11,
    hasMore: false,
  });
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: media === "(pointer: fine)",
    media,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it("renders multiple news items from one category with a ten-item page size", async () => {
  api.getNewsList.mockResolvedValue({
    list: [
      {
        id: 10,
        categoryId: 1,
        title: "分类头条新闻",
        summary: "头条摘要",
        coverImageUrl: null,
        author: "编辑甲",
        sourceName: "测试媒体",
        publishTime: "2026-08-03T10:00:00+08:00",
        isTop: 1,
        viewCount: 10,
        likeCount: 0,
        favoriteCount: 1,
      },
      {
        id: 11,
        categoryId: 1,
        title: "分类新闻二",
        summary: "新闻二摘要",
        coverImageUrl: null,
        author: "编辑乙",
        sourceName: "测试媒体",
        publishTime: "2026-08-03T09:00:00+08:00",
        isTop: 0,
        viewCount: 9,
        likeCount: 0,
        favoriteCount: 0,
      },
      {
        id: 12,
        categoryId: 1,
        title: "分类新闻三",
        summary: "新闻三摘要",
        coverImageUrl: null,
        author: "编辑丙",
        sourceName: "测试媒体",
        publishTime: "2026-08-03T08:00:00+08:00",
        isTop: 0,
        viewCount: 8,
        likeCount: 0,
        favoriteCount: 0,
      },
    ],
    total: 3,
    hasMore: false,
  });

  render(
    await HomePage({
      searchParams: Promise.resolve({ categoryId: "1", page: "1" }),
    }),
  );

  expect(screen.getByRole("heading", { name: "分类头条新闻" })).toBeVisible();
  expect(screen.getByRole("heading", { name: "分类新闻二" })).toBeVisible();
  expect(screen.getByRole("heading", { name: "分类新闻三" })).toBeVisible();
  expect(screen.getAllByRole("heading", { name: "分类头条新闻" })).toHaveLength(1);
  expect(screen.getByText("本栏推荐")).toBeVisible();
  expect(api.getNewsList).toHaveBeenCalledWith({
    categoryId: 1,
    page: 1,
    pageSize: 10,
  });
});

it("offers the previous page when a later page has no news", async () => {
  const page = await HomePage({
    searchParams: Promise.resolve({ categoryId: "1", page: "2" }),
  });

  render(page);

  expect(screen.getByRole("link", { name: /上一页/ })).toHaveAttribute(
    "href",
    "/?categoryId=1&page=1",
  );
});

it("does not offer a meaningless previous page when the first page is empty", async () => {
  const page = await HomePage({
    searchParams: Promise.resolve({ categoryId: "1", page: "1" }),
  });

  render(page);

  expect(screen.getByRole("heading", { name: "本页暂无新闻" })).toBeVisible();
  expect(screen.getByRole("region", { name: "本页暂无新闻" })).toBeVisible();
  expect(screen.queryByRole("link", { name: /上一页/ })).not.toBeInTheDocument();
});

it("uses a distinct semantic empty state when no category is available", async () => {
  api.getCategories.mockResolvedValue([]);

  const page = await HomePage({ searchParams: Promise.resolve({}) });
  render(page);

  expect(
    screen.getByRole("region", { name: "暂无可用新闻分类" }),
  ).toBeVisible();
  expect(api.getNewsList).not.toHaveBeenCalled();
});

it("renders a safe retry page when category loading returns 503", async () => {
  api.getCategories.mockRejectedValue(
    new ApiError(503, "database password backend-secret"),
  );

  render(await HomePage({ searchParams: Promise.resolve({}) }));

  expect(
    screen.getByRole("heading", { name: "服务暂时不可用" }),
  ).toBeVisible();
  expect(screen.queryByText(/backend-secret/)).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "重试" }));
  expect(navigation.refresh).toHaveBeenCalledOnce();
});

it("renders a safe retry page when news list loading returns 503", async () => {
  api.getNewsList.mockRejectedValue(new ApiError(503, "private service detail"));

  render(
    await HomePage({
      searchParams: Promise.resolve({ categoryId: "1", page: "1" }),
    }),
  );

  expect(
    screen.getByRole("heading", { name: "服务暂时不可用" }),
  ).toBeVisible();
  expect(screen.queryByText("private service detail")).not.toBeInTheDocument();
});

it("renders later pages entirely as a grid without repeating a featured story", async () => {
  api.getNewsList.mockResolvedValue({ list: [{ id: 99, title: "第二页新闻", sourceName: "测试", publishTime: "2026-08-03T10:00:00+08:00", coverImageUrl: null }], total: 11, hasMore: false });
  const { container } = render(await HomePage({ searchParams: Promise.resolve({ categoryId: "1", page: "2" }) }));
  expect(screen.queryByText("本栏推荐")).not.toBeInTheDocument();
  expect(container.querySelectorAll(".news-list .news-card")).toHaveLength(1);
  expect(screen.getAllByRole("heading", { name: "第二页新闻" })).toHaveLength(1);
});
