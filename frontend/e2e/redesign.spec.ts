import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { expectNoHorizontalOverflow, loginAsReader } from "./helpers";

test.beforeEach(async ({ request }) => {
  await request.post("http://127.0.0.1:4100/__reset");
});

test("推荐去重、分页与返回位置", async ({ page }) => {
  await page.goto("/?categoryId=1&page=1");
  await expect(page.locator(".featured-news-card")).toHaveCount(1);
  await expect(page.locator(".news-list .news-card")).toHaveCount(9);
  const hrefs = await page.locator(".news-feed .image-card > a").evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  expect(new Set(hrefs).size).toBe(10);
  await page.getByRole("link", { name: /下一页/ }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.locator(".featured-news-card")).toHaveCount(0);
  await expect(page.locator(".news-list .news-card")).toHaveCount(2);
  await page.getByRole("link", { name: /上一页/ }).click();
  const target = page.locator(".news-list .news-card a").nth(5);
  await target.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => scrollY);
  await target.click();
  await expect(page).toHaveURL(/\/news\//);
  await page.goBack();
  await expect(page).toHaveURL(/categoryId=1&page=1/);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before - 100);
  await expectNoHorizontalOverflow(page);
});

test("首页登录过期保持新闻并清除个人数据", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "桌面覆盖侧栏状态");
  await loginAsReader(page);
  await expect(page.locator(".sidebar-profile")).toContainText("欢迎回来");
  await page.context().addCookies([{ name: "fake_news_session", value: "expired", domain: "127.0.0.1", path: "/" }]);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.locator(".sidebar-profile")).toContainText("登录账号");
  await expect(page.locator(".sidebar-history")).toContainText("登录后");
  await expect(page).toHaveURL(/categoryId=1/);
  await expect(page.locator(".featured-news-card")).toBeVisible();
  await expect.poll(async () => (await page.context().cookies()).some((cookie) => cookie.name === "fake_news_session" && cookie.value)).toBe(false);
});

test("全站样式与可访问性截图", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?categoryId=1&page=1");
  const check = async (name: string) => {
    await expectNoHorizontalOverflow(page);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(results.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) }))).toEqual([]);
    await page.screenshot({ path: testInfo.outputPath("redesign", `${name}.png`), fullPage: false });
  };
  await check("home-light");
  await page.getByRole("combobox", { name: "主题模式" }).selectOption("dark");
  await check("home-dark");
  await page.getByRole("combobox", { name: "主题模式" }).selectOption("light");
  await page.goto("/news/10");
  await check("detail");
  await page.goto("/login");
  await check("login");
  await loginAsReader(page);
  await page.goto("/account/profile");
  await check("profile");
  await page.goto("/account/history");
  await page.getByRole("button", { name: "清空历史" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await check("history-dialog");
  await page.getByRole("button", { name: "取消", exact: true }).click();
  expect(errors).toEqual([]);
});

test("短高窗口与亮色封面的模糊降级", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "桌面补充边界验证");
  const client = await page.context().newCDPSession(page);
  await client.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "no-preference" }] });
  await page.setViewportSize({ width: 1440, height: 600 });
  await page.route("**/fixture-image.svg*", (route) => route.fulfill({
    contentType: "image/svg+xml",
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><rect width="1200" height="900" fill="white"/><path d="M0 100H1200M0 300H1200M0 500H1200M0 700H1200" stroke="black" stroke-width="12"/></svg>',
  }));
  await loginAsReader(page);
  await expect(page.locator(".sidebar-history")).toContainText("查看全部历史");
  await expect(page.locator(".home-sidebar")).toHaveAttribute("data-sticky", "false");
  await expectNoHorizontalOverflow(page);
  await expect(page.locator(".featured-news-card .image-card__blur")).toHaveCSS("backdrop-filter", "blur(12px)");
  const protection = await page.locator(".featured-news-card").evaluate((card) => {
    const shade = card.querySelector(".image-card__shade")!.getBoundingClientRect();
    const title = card.querySelector("h2")!.getBoundingClientRect();
    return title.top - shade.top;
  });
  // Full-opacity part of the dark gradient begins 64px below the shade's top.
  expect(protection).toBeGreaterThanOrEqual(64);
  await page.screenshot({ path: testInfo.outputPath("redesign", "bright-cover-short.png") });
  await client.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
  await expect(page.locator(".featured-news-card .image-card__blur")).toHaveCSS("backdrop-filter", "none");
  await expect(page.locator(".featured-news-card h2")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("redesign", "blur-fallback.png") });
});
