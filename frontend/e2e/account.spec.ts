import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("注册后登录回到原工作台，退出后深链重新要求登录", async ({ page }) => {
  test.skip(!process.env.MUSEUM_AUTH_E2E_ORIGIN, "使用独立 Compose 测试环境");
  const origin = process.env.MUSEUM_AUTH_E2E_ORIGIN!;
  const username = "curator_" + randomUUID().slice(0, 8);
  const password = randomUUID();
  await page.goto(origin + "/workbench/assets");
  await expect(page.getByRole("heading", { name: "登录工作台" })).toBeVisible();
  await page.getByRole("link", { name: "注册账号" }).click();
  await expect(page.getByRole("heading", { name: "注册账号" })).toBeVisible();
  await page.getByLabel(/^用户名/).fill(username);
  await page.getByLabel("密码", { exact: true }).fill(password);
  await page.getByRole("button", { name: "创建账号" }).click();
  await expect(page.getByText("账号已创建，请输入密码登录。")).toBeVisible();
  await page.getByLabel("密码", { exact: true }).fill(password);
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page).toHaveURL(origin + "/workbench/assets");
  await expect(page.getByRole("heading", { name: "媒资库" })).toBeVisible();
  await page.reload();
  await expect(page.getByText(username, { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "退出登录" }).click();
  await expect(page).toHaveURL(origin + "/login");
  await page.goto(origin + "/workbench/assets");
  await expect(page.getByRole("heading", { name: "登录工作台" })).toBeVisible();
});

test("同一账号第 4 次登录淘汰最早会话，退出只撤销当前会话", async ({ playwright }) => {
  test.skip(!process.env.MUSEUM_AUTH_E2E_ORIGIN, "使用独立 Compose 测试环境");
  const options = { baseURL: process.env.MUSEUM_AUTH_E2E_ORIGIN! };
  const first = await playwright.request.newContext(options);
  const second = await playwright.request.newContext(options);
  const third = await playwright.request.newContext(options);
  const fourth = await playwright.request.newContext(options);
  const data = { username: "quota_" + randomUUID().slice(0, 8), password: randomUUID() };
  try {
    expect((await first.post("/api/v1/auth/register", { data })).status()).toBe(200);
    expect((await first.post("/api/v1/auth/login", { data })).status()).toBe(200);
    expect((await second.post("/api/v1/auth/login", { data })).status()).toBe(200);
    expect((await third.post("/api/v1/auth/login", { data })).status()).toBe(200);
    expect((await fourth.post("/api/v1/auth/login", { data })).status()).toBe(200);
    expect((await first.post("/api/v1/auth/me")).status()).toBe(401);
    expect((await fourth.post("/api/v1/auth/logout")).status()).toBe(200);
    expect((await fourth.post("/api/v1/auth/me")).status()).toBe(401);
    expect((await second.post("/api/v1/auth/me")).status()).toBe(200);
    expect((await third.post("/api/v1/auth/me")).status()).toBe(200);
  } finally {
    await Promise.all([first.dispose(), second.dispose(), third.dispose(), fourth.dispose()]);
  }
});
