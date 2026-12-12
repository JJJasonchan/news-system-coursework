import { expect, test } from "@playwright/test";
import { desktopOnly, mobileOnly } from "./helpers";

test("宽屏首页展示三块白色圆角信息面板", async ({ page }, testInfo) => {
  test.skip(desktopOnly(testInfo.project.name), "仅桌面 Chromium 运行");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.context().addCookies([{ name: "fake_news_theme", value: "light", domain: "127.0.0.1", path: "/" }]);
  await page.goto("/?categoryId=1&page=1");
  const sidebar = page.getByRole("complementary", { name: "阅读与分类" });
  await expect(sidebar).toBeVisible();
  await expect(sidebar).toHaveCSS("width", "280px");
  await expect(sidebar.locator(".sidebar-panel")).toHaveCount(3);
  for (const panel of await sidebar.locator(".sidebar-panel").all()) {
    await expect(panel).toHaveCSS("border-radius", "24px");
    await expect(panel).toHaveCSS("background-color", "rgb(255, 255, 255)");
  }
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(245, 245, 247)");
  await expect(sidebar.getByRole("heading", { name: "个人信息" })).toBeVisible();
  await expect(sidebar.getByRole("heading", { name: "最近浏览" })).toBeVisible();
  await expect(page.getByRole("button", { name: "收起侧边栏" })).toHaveCount(0);
});

test("顶部主题控件在桌面与移动布局间保持同步", async ({ page }, testInfo) => {
  test.skip(desktopOnly(testInfo.project.name), "仅桌面 Chromium 运行");
  await page.context().addCookies([{ name: "fake_news_theme", value: "light", domain: "127.0.0.1", path: "/" }]);
  await page.goto("/?categoryId=1&page=1");
  const theme = page.getByRole("banner").getByRole("combobox", { name: "主题模式" });
  await theme.selectOption("dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(theme).toBeVisible();
  await expect(theme).toHaveValue("dark");
  await page.reload();
  await expect(theme).toHaveValue("dark");
});

test("平板隐藏首页信息栏并显示顶部分类", async ({ page }, testInfo) => {
  test.skip(desktopOnly(testInfo.project.name), "仅桌面 Chromium 运行");
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("/?categoryId=1&page=1");
  await expect(page.locator(".home-sidebar")).toBeHidden();
  await expect(page.locator(".home-mobile-categories").getByRole("navigation", { name: "新闻分类" })).toBeVisible();
});

test("移动端保留底部导航与可见分类", async ({ page }, testInfo) => {
  test.skip(mobileOnly(testInfo.project.name), "仅移动 Chromium 运行");
  await page.goto("/?categoryId=1&page=1");
  await expect(page.locator(".home-sidebar")).toBeHidden();
  await expect(page.getByRole("banner")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "移动导航" })).toBeVisible();
  await expect(page.locator(".home-mobile-categories").getByRole("navigation", { name: "新闻分类" })).toBeVisible();
});
