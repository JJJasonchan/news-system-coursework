import { expect, test } from "@playwright/test";
import { desktopOnly, loginAsReader } from "./helpers";

test("profile, collections, and password flows use protected BFF routes", async (
  { page },
  testInfo,
) => {
  test.skip(desktopOnly(testInfo.project.name), "桌面 Chromium 覆盖完整账户流程");

  await loginAsReader(page);
  await page.goto("/account/profile");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("个人资料");
  await page.getByLabel("昵称").fill("新昵称");
  await page.getByRole("button", { name: "保存资料" }).click();
  await expect(page.getByRole("status")).toContainText(/修改.*成功/);

  await page.goto("/account/favorites");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("我的收藏");
  await page.getByRole("button", { name: "取消收藏" }).click();
  await expect(page.getByText("还没有收藏新闻")).toBeVisible();

  await page.goto("/account/history");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("浏览历史");
  await page.getByRole("button", { name: "删除记录" }).first().click();
  await expect(page.getByText("共 1 条记录")).toBeVisible();
  await page.getByRole("button", { name: "清空历史" }).click();
  await page.getByRole("button", { name: "确认清空历史" }).click();
  await expect(page.getByText("还没有浏览记录")).toBeVisible();

  await page.goto("/account/security");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("账户安全");
  await page.getByLabel("旧密码", { exact: true }).fill("password123");
  await page.getByLabel("新密码", { exact: true }).fill("password456");
  await page.getByLabel("确认新密码", { exact: true }).fill("password456");
  await page.getByRole("button", { name: "修改密码" }).click();
  await expect(page).toHaveURL(/\/login\?passwordChanged=1/);
  expect(await page.context().cookies()).not.toEqual(
    expect.arrayContaining([
      expect.objectContaining({ name: "fake_news_session", value: "e2e-token" }),
    ]),
  );
});
