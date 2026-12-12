import { expect, type Page } from "@playwright/test";

export function desktopOnly(projectName: string) {
  return projectName !== "desktop-chromium";
}

export function mobileOnly(projectName: string) {
  return projectName !== "mobile-chromium";
}

export async function loginAsReader(page: Page) {
  await page.goto("/login");
  await page.getByLabel("用户名").fill("reader_01");
  await page.getByLabel("密码", { exact: true }).fill("password123");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await page.waitForURL(/\/?\?categoryId=1&page=1/);
}

export async function expectNoHorizontalOverflow(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
}
