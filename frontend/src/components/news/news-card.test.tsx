import { render, screen } from "@testing-library/react";
import type { ComponentProps, ReactNode } from "react";
import type Link from "next/link";
import type { NewsListItem } from "@/lib/api/contracts";
import { FeaturedNewsCard } from "./featured-news-card";
import { NewsCard } from "./news-card";

const linkCalls = vi.hoisted(() => [] as Array<ComponentProps<typeof Link>>);

vi.mock("next/link", () => ({
  default: ({ children, ...props }: { children: ReactNode; href: string; prefetch?: boolean }) => {
    linkCalls.push({ children, ...props });
    return <a href={props.href}>{children}</a>;
  },
}));

const news: NewsListItem = {
  id: 11,
  categoryId: 3,
  title: "测试新闻标题",
  summary: "测试新闻摘要",
  coverImageUrl: "https://example.com/cover.jpg",
  author: "编辑甲",
  sourceName: "测试媒体",
  publishTime: "2026-08-03T10:00:00+08:00",
  isTop: 1,
  viewCount: 123,
  likeCount: 9,
  favoriteCount: 7,
};

beforeEach(() => {
  linkCalls.length = 0;
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === "(pointer: fine)",
    media: query,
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

it("links to the detail page without prefetching it", () => {
  render(<NewsCard news={news} />);

  expect(screen.getByRole("heading", { name: "测试新闻标题" })).toBeVisible();
  expect(screen.getByRole("link", { name: /测试新闻标题/ })).toHaveAttribute(
    "href",
    "/news/11",
  );
  expect(linkCalls).toHaveLength(1);
  expect(linkCalls[0]?.prefetch).toBe(false);
});

it("does not render a cover with an untrusted protocol", () => {
  render(<NewsCard news={{ ...news, coverImageUrl: "javascript:alert(1)" }} />);

  expect(screen.queryByRole("img")).not.toBeInTheDocument();
});

it("omits metrics that protected collection responses do not provide", () => {
  const { container } = render(
    <NewsCard
      news={{
        id: 11,
        title: "收藏新闻",
        summary: "收藏摘要",
        coverImageUrl: null,
        author: "编辑甲",
        sourceName: "测试媒体",
        publishTime: "2026-08-03T10:00:00+08:00",
      }}
    />,
  );

  expect(container.querySelectorAll(".news-meta__metric")).toHaveLength(0);
});

it("uses a semantic heading in the featured card", () => {
  const { container } = render(<FeaturedNewsCard news={news} />);

  expect(screen.getByRole("heading", { name: "测试新闻标题" })).toBeVisible();
  expect(linkCalls[0]?.prefetch).toBe(false);
  expect(container.querySelector(".featured-news-card .image-card__blur")).not.toBeNull();
  expect(container.querySelector(".featured-news-card__arrow")).not.toBeNull();
  expect(container.querySelector(".pointer-tilt-card, .magnetic-action")).toBeNull();
});
