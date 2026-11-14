import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("真实分片中断后刷新，只重传缺片，合并成功后入库", async ({ page }) => {
  test.skip(!process.env.MUSEUM_MULTIPART_E2E_ORIGIN, "需要独立的分片验收环境");
  const origin = process.env.MUSEUM_MULTIPART_E2E_ORIGIN!;
  const data = { username: "parts_" + randomUUID().slice(0, 8), password: randomUUID() };
  expect((await page.request.post(origin + "/api/v1/auth/register", { data })).status()).toBe(200);
  expect((await page.request.post(origin + "/api/v1/auth/login", { data })).status()).toBe(200);
  const file = {
    name: randomUUID() + ".mp4",
    mimeType: "video/mp4",
    buffer: Buffer.alloc(8 * 1024 * 1024 + 33, 31),
  };
  const first = (url: URL) => url.searchParams.get("partNumber") === "1";
  const second = (url: URL) => url.searchParams.get("partNumber") === "2";
  let firstSent = 0;
  let secondAttempts = 0;
  // 真实第一片已收到后，再令第二片连续失败，稳定模拟跨刷新恢复。
  const firstStored = page.waitForResponse(
    (r) => first(new URL(r.url())) && r.request().method() === "PUT" && r.status() === 200,
  );
  await page.route(first, (route) => {
    firstSent++;
    return route.continue();
  });
  await page.route(second, async (route) => {
    await firstStored;
    secondAttempts++;
    await route.fulfill({
      status: 503,
      headers: { "Access-Control-Allow-Origin": origin },
      body: "",
    });
  });
  await page.goto(origin + "/workbench/assets");
  await page.getByRole("button", { name: "上传视频", exact: true }).click();
  await page.getByLabel("视频文件", { exact: true }).setInputFiles(file);
  await page.getByRole("button", { name: "上传并入库" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  expect(secondAttempts).toBe(3);
  await expect(page.getByRole("cell", { name: file.name })).toHaveCount(0);
  await page.reload();
  await page.getByRole("button", { name: "上传视频", exact: true }).click();
  await expect(page.getByText(/未完成的上传/)).toContainText(file.name);
  await page
    .getByLabel("视频文件", { exact: true })
    .setInputFiles({ ...file, buffer: Buffer.alloc(file.buffer.length, 30) });
  await page.getByRole("button", { name: "继续上传" }).click();
  await expect(page.getByRole("alert")).toContainText("文件内容已变化");
  await page.unroute(second);
  await page.getByLabel("视频文件", { exact: true }).setInputFiles(file);
  await page.getByRole("button", { name: "继续上传" }).click();
  await expect(page.getByText("视频已成功入库")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "关闭", exact: true }).click();
  await expect(page.getByRole("cell", { name: file.name })).toBeVisible();
  expect(firstSent).toBe(1);
});
