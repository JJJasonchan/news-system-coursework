import { expect, test } from "@playwright/test";
import {
  desktopOnly,
  expectNoHorizontalOverflow,
  mobileOnly,
} from "./helpers";

test("分类切换和详情导航不会预取详情", async ({ page }, testInfo) => {
  test.skip(desktopOnly(testInfo.project.name), "桌面 Chromium 覆盖完整公共流程");

  const detailRequests: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/news/11") detailRequests.push(request.url());
  });

  await page.goto("/?categoryId=1&page=1");
  await expect(page.locator("nav[aria-label='新闻分类']:visible")).toBeVisible();
  await page.locator("nav[aria-label='新闻分类']:visible").getByRole("link", { name: "科技", exact: true }).click();
  await expect(page).toHaveURL(/categoryId=2/);
  await expect(page.getByRole("link", { name: "芯片行业进入新周期" })).toBeVisible();

  await page.waitForTimeout(500);
  expect(detailRequests).toEqual([]);

  await page.getByRole("link", { name: "芯片行业进入新周期" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "芯片行业进入新周期",
  );
  expect(detailRequests).toHaveLength(1);
});

test("基础键盘导航和 reduced-motion 保持可用", async ({ page }, testInfo) => {
  test.skip(desktopOnly(testInfo.project.name), "桌面 Chromium 覆盖基础可访问性");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?categoryId=1&page=1");

  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "跳至主要内容" })).toBeFocused();

  const card = page.locator(".featured-news-card");
  await card.hover({ position: { x: 20, y: 20 } });
  await expect(card).toHaveCSS("transform", "none");
  await expect(card).toHaveCSS("animation-name", "none");
  for (const image of await card.locator("img").all()) {
    await expect(image).toHaveCSS("transform", "none");
  }
});

test("375px 首页和移动导航冒烟", async ({ page }, testInfo) => {
  test.skip(mobileOnly(testInfo.project.name), "仅移动 Chromium 运行");

  await page.goto("/?categoryId=1&page=1");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("国内");
  await expect(page.getByRole("navigation", { name: "移动导航" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "移动导航" }).getByRole("link", { name: "首页", exact: true })).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

for (const viewport of [
  { width: 1440, height: 1000 },
  { width: 1024, height: 768 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
  { width: 375, height: 812 },
]) {
  test(`${viewport.width}px 新闻网格无溢出且保留阅读层次`, async ({ page }, testInfo) => {
    test.skip(desktopOnly(testInfo.project.name), "桌面项目覆盖响应式尺寸矩阵");
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.context().addCookies([{ name: "fake_news_theme", value: "light", domain: "127.0.0.1", path: "/" }]);
    await page.goto("/?categoryId=1&page=1");
    await expect(page.locator(".featured-news-card")).toBeVisible();
    await expectNoHorizontalOverflow(page);
    const grid = page.locator(".news-list");
    await expect(grid).toBeVisible();
    const columnCount = await grid.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").length);
    expect(columnCount).toBe(viewport.width < 480 ? 1 : 2);
    if (viewport.width >= 1100) {
      const sidebar = await page.locator(".home-sidebar").boundingBox();
      const content = await page.locator(".home-page").boundingBox();
      expect(sidebar).not.toBeNull();
      expect(content).not.toBeNull();
      expect(content!.x).toBeGreaterThanOrEqual(sidebar!.x + sidebar!.width + 27);
    } else {
      await expect(page.locator(".home-sidebar")).toBeHidden();
      await expect(page.locator("nav[aria-label='新闻分类']:visible")).toBeVisible();
    }
    await page.screenshot({ path: testInfo.outputPath("redesign", `home-${viewport.width}.png`), fullPage: true });
  });
}
