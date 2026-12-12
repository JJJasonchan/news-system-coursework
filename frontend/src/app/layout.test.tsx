import { render, screen, within } from "@testing-library/react";
import { vi } from "vitest";

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) =>
      name === "fake_news_theme" ? { value: "dark" } : undefined,
  })),
}));

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

import RootLayout, { metadata } from "./layout";

describe("RootLayout", () => {
  it("publishes Chinese Fake News metadata and document language", async () => {
    expect(metadata).toMatchObject({
      title: "Fake News",
      description: "面向中文读者的现代新闻阅读平台",
    });

    const document = await RootLayout({ children: "新闻" });

    expect(document.props.lang).toBe("zh-CN");
  });

  it("applies the saved theme and exposes a keyboard-accessible shell", async () => {
    const document = await RootLayout({ children: "新闻" });

    expect(document.props["data-theme"]).toBe("dark");

    const body = document.props.children;
    render(body.props.children);

    expect(screen.getByRole("link", { name: "跳至主要内容" })).toHaveAttribute(
      "href",
      "#main-content",
    );
    expect(screen.getByRole("main")).toHaveAttribute("id", "main-content");
    expect(screen.getByRole("main")).toHaveAttribute("tabindex", "-1");
    expect(within(screen.getByRole("banner")).getByText("Fake News")).toBeVisible();
    expect(screen.queryByRole("complementary", { name: "主要导航" })).not.toBeInTheDocument();
    expect(within(screen.getByRole("navigation", { name: "主要导航" })).getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("navigation", { name: "移动导航" })).toBeVisible();
  });

  it("links global account entries to the protected account routes", async () => {
    const document = await RootLayout({ children: "新闻" });
    render(document.props.children.props.children);

    for (const link of screen.getAllByRole("link", { name: /^(我的|Account)$/ })) {
      expect(link).toHaveAttribute("href", "/account/profile");
    }
    for (const link of screen.getAllByRole("link", { name: /^(收藏|Saved)$/ })) {
      expect(link).toHaveAttribute("href", "/account/favorites");
    }
    for (const link of screen.getAllByRole("link", { name: "History" })) {
      expect(link).toHaveAttribute("href", "/account/history");
    }
    expect(screen.getByRole("link", { name: "历史" })).toHaveAttribute(
      "href",
      "/account/history",
    );
  });
});
