import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import type { NewsListItem } from "@/lib/api/contracts";
import { RelatedNews } from "./related-news";

const linkCalls = vi.hoisted(
  () => [] as Array<{ href: string; prefetch?: boolean }>,
);

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    prefetch,
  }: {
    children: ReactNode;
    href: string;
    prefetch?: boolean;
  }) => {
    linkCalls.push({ href, prefetch });
    return <a href={href}>{children}</a>;
  },
}));

const relatedNews: NewsListItem[] = Array.from({ length: 10 }, (_, index) => {
  const sequence = index + 1;
  return {
    id: 17 + sequence,
    categoryId: 3,
    title: `相关新闻标题 ${sequence}`,
    summary: `相关新闻摘要 ${sequence}`,
    coverImageUrl: null,
    author: "编辑乙",
    sourceName: "测试媒体",
    publishTime: "2026-08-03T09:00:00+08:00",
    isTop: 0,
    viewCount: 12,
    likeCount: 1,
    favoriteCount: 2,
  };
});

beforeEach(() => {
  linkCalls.length = 0;
});

it("renders ten valid related-news links and disables detail prefetch", () => {
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

  try {
    render(<RelatedNews news={relatedNews} />);

    const heading = screen.getByRole("heading", { name: "相关新闻标题 1" });
    expect(heading).toBeVisible();
    expect(heading.parentElement).toHaveClass("related-news__body");
    expect(heading.parentElement?.tagName).toBe("DIV");
    expect(screen.getAllByText("测试媒体")[0].parentElement).toHaveClass(
      "news-meta",
    );
    expect(screen.getAllByText("测试媒体")[0].parentElement?.tagName).toBe(
      "DIV",
    );
    expect(screen.getAllByRole("link")).toHaveLength(10);
    expect(
      screen.getByRole("link", { name: /^相关新闻标题 1 测试媒体/ }),
    ).toHaveAttribute("href", "/news/18");
    expect(
      screen.getByRole("link", { name: /^相关新闻标题 10 测试媒体/ }),
    ).toHaveAttribute("href", "/news/27");
    expect(linkCalls).toHaveLength(10);
    expect(linkCalls.every((call) => call.prefetch === false)).toBe(true);

    const nestingWarnings = consoleError.mock.calls.filter((call) =>
      call.some(
        (value) =>
          typeof value === "string" &&
          /cannot be a descendant|cannot contain|hydration error/i.test(value),
      ),
    );
    expect(nestingWarnings).toEqual([]);
  } finally {
    consoleError.mockRestore();
  }
});
