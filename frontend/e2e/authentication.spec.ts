import { expect, test } from "@playwright/test";
import { desktopOnly } from "./helpers";

test("Token remains HttpOnly and absent from browser storage", async (
  { page, context },
  testInfo,
) => {
  test.skip(desktopOnly(testInfo.project.name), "桌面 Chromium 覆盖完整认证流程");

  await page.goto("/login");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("登录");
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.getByLabel("用户名").fill("reader_01");
  await page.getByLabel("密码", { exact: true }).fill("password123");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await page.waitForURL(/\/?\?categoryId=1&page=1/);

  const cookie = (await context.cookies()).find(
    (item) => item.name === "fake_news_session",
  );
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.value).toBe("e2e-token");
  expect(
    await page.evaluate(() => ({
      local: localStorage.length,
      session: sessionStorage.length,
    })),
  ).toEqual({ local: 0, session: 0 });
});

test("登录表单可仅用键盘提交", async ({ page }, testInfo) => {
  test.skip(desktopOnly(testInfo.project.name), "桌面 Chromium 覆盖基础键盘操作");

  await page.goto("/login");
  await page.getByLabel("用户名").focus();
  await page.keyboard.type("reader_01");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("密码", { exact: true })).toBeFocused();
  await page.keyboard.type("password123");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/?\?categoryId=1&page=1/);
});
