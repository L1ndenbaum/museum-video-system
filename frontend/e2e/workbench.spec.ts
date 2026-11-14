import { expect, test, type Page } from "@playwright/test";
import type { components } from "../src/shared/api/schema";

async function mockAccount(page: Page) {
  await page.route("**/api/v1/auth/me", (route) =>
    route.fulfill({
      json: {
        code: "SUCCESS",
        message: "操作成功",
        data: { id: "00000000-0000-0000-0000-000000000001", username: "curator" },
      },
    }),
  );
}

const pages = [
  ["/", "让每一帧影像"],
  ["/workbench", "工作台概览"],
  ["/workbench/assets", "媒资库"],
  ["/workbench/review", "AI 编目工作台"],
  ["/workbench/knowledge", "知识体系"],
  ["/workbench/graph", "知识图谱"],
  ["/workbench/market", "应用市场"],
  ["/workbench/developer", "开发者中心"],
];

test("正式页面只显示接口数据或明确空态，错误不回退到演示数据", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/api/v1/**", (route) => {
    if (route.request().url().endsWith("/system/info"))
      return route.fulfill({
        json: {
          code: "SUCCESS",
          message: "操作成功",
          data: {
            name: "测试",
            version: "0.1.0",
            upload_max_bytes: 2147483648,
            analysis_enabled: false,
          },
        },
      });
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).not.toHaveProperty("body");
    return route.fulfill({
      json: { code: "SUCCESS", message: "操作成功", data: { items: [], total: 0 } },
    });
  });
  await mockAccount(page);
  for (const [url, title] of pages) {
    await page.goto(url);
    await expect(page.locator("h1")).toContainText(title);
    await expect(page.getByText("演示用户", { exact: true })).toHaveCount(0);
  }
  await page.goto("/workbench/assets");
  await expect(page.getByText("开始建立馆藏媒资库")).toBeVisible();
  await page.route("**/api/v1/videos/list", (route) =>
    route.fulfill({
      status: 503,
      json: { code: "SERVICE_UNAVAILABLE", message: "资料服务暂不可用", data: null },
    }),
  );
  await page.getByRole("button", { name: "刷新列表", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("资料服务暂不可用");
  await expect(page.getByText("青铜文明十二讲", { exact: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("演示页面完整可访问且不调用业务 API", async ({ page }) => {
  const calls: string[] = [];
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/api/v1/**", (route) => {
    calls.push(route.request().url());
    return route.abort();
  });
  for (const [url, title] of pages) {
    await page.goto("/demo" + url);
    if (url === "/workbench") await expect(page.locator("h1")).toBeVisible();
    else await expect(page.locator("h1")).toContainText(title);
    await expect(page.getByText(/刷新后重置/)).toBeVisible();
  }
  expect(calls).toEqual([]);
  expect(errors).toEqual([]);
  await page.goto("/demo/unknown");
  await expect(page.getByRole("heading", { name: "这一页暂未收录" })).toBeVisible();
  await page.getByRole("link", { name: "返回工作台" }).click();
  await expect(page).toHaveURL(/\/demo\/workbench$/);
});

test("演示素材可新增编辑删除，弹窗管理焦点并支持 Esc", async ({ page }) => {
  await page.goto("/demo/workbench/assets");
  const trigger = page.getByRole("button", { name: "新增素材", exact: true });
  await trigger.click();
  const modal = page.getByRole("dialog", { name: "新增讲座素材", exact: true });
  await expect(modal).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(modal).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await modal.getByLabel("本讲标题").fill("FSD 交互验收素材");
  await modal.getByLabel(/时长/).fill("2");
  await modal.getByRole("button", { name: "确认入库", exact: true }).click();
  await page.getByRole("searchbox", { name: "搜索素材", exact: true }).fill("FSD 交互验收素材");
  await expect(page.getByRole("link", { name: "FSD 交互验收素材", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "编辑 FSD 交互验收素材", exact: true }).click();
  const edit = page.getByRole("dialog", { name: "编辑编目信息", exact: true });
  await expect(edit.getByLabel("本讲标题")).toHaveValue("FSD 交互验收素材");
  await edit.getByLabel("本讲标题").fill("FSD 交互验收素材已修改");
  await edit.getByRole("button", { name: "保存修改", exact: true }).click();
  await page.getByRole("button", { name: "删除 FSD 交互验收素材已修改", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "确认删除", exact: true }).click();
  await expect(page.getByRole("link", { name: "FSD 交互验收素材已修改", exact: true })).toHaveCount(
    0,
  );
});

test("当前素材审校不跳转，逐字稿可操作且刷新重置演示状态", async ({ page }) => {
  await page.goto("/demo/workbench/review");
  await page.getByRole("button", { name: "确认摘要", exact: true }).click();
  await expect(page.getByText("摘要已确认", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "打开逐字稿", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(page.getByRole("button", { name: "打开逐字稿", exact: true })).toBeFocused();
  await page.reload();
  await expect(page.getByRole("button", { name: "确认摘要", exact: true })).toBeVisible();
});

test("图谱节点不重叠，移动导航可用且页面无横向溢出", async ({ page }) => {
  await page.goto("/demo/workbench/graph");
  await expect(page.getByRole("heading", { name: "知识图谱", exact: true })).toBeVisible();
  const overlap = await page.locator("button[title]").evaluateAll((nodes) => {
    const rects = nodes.map((node) => node.getBoundingClientRect());
    return rects.some((a, i) =>
      rects.some(
        (b, j) =>
          j > i &&
          Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
          Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1,
      ),
    );
  });
  expect(overlap).toBe(false);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const url of [
    "/",
    "/workbench/assets",
    "/demo/workbench/review",
    "/demo/workbench/knowledge",
    "/demo/workbench/graph",
  ]) {
    await page.goto(url);
    await expect(page.locator("h1")).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  }
  await page.getByRole("button", { name: "打开菜单", exact: true }).click();
  await page
    .getByRole("dialog", { name: "工作台导航" })
    .getByRole("link", { name: "媒资库", exact: true })
    .click();
  await expect(page).toHaveURL(/\/demo\/workbench\/assets$/);
  await expect(page.getByRole("dialog")).not.toBeVisible();
});

test("演示知识点与片段关联可跨页面查看，应用启停仅在会话中生效", async ({ page }) => {
  await page.goto("/demo/workbench/knowledge");
  await page.getByRole("button", { name: "新建知识点", exact: true }).click();
  const modal = page.getByRole("dialog", { name: "新建知识点", exact: true });
  await modal.getByLabel("知识点名称").fill("FSD 知识验收点");
  await modal.getByLabel(/定义/).fill("用于验证知识点与影像片段在演示会话中的关联。");
  await modal.getByRole("button", { name: "创建知识点", exact: true }).click();
  await page.getByRole("searchbox", { name: "搜索知识点", exact: true }).fill("FSD 知识验收点");
  await page.getByRole("button", { name: "绑定第一段影像", exact: true }).click();
  await page
    .getByRole("dialog", { name: "绑定影像片段", exact: true })
    .getByRole("button", { name: "确认绑定", exact: true })
    .click();
  await expect(page.getByRole("button", { name: "解绑片段", exact: true })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "内容生产导航", exact: true });
  await nav.getByRole("link", { name: "知识图谱", exact: true }).click();
  await page.getByRole("button", { name: "FSD 知识验收点", exact: true }).click();
  await expect(page.getByRole("heading", { name: "FSD 知识验收点", exact: true })).toBeVisible();
  await page
    .getByRole("navigation", { name: "应用与生态导航", exact: true })
    .getByRole("link", { name: /应用市场/ })
    .click();
  const card = page.locator("article").first();
  await expect(card.getByRole("button", { name: "停用", exact: true })).toBeVisible();
  await card.getByRole("button", { name: "停用", exact: true }).click();
  await expect(card.getByRole("button", { name: "启用", exact: true })).toBeVisible();
  await page.reload();
  await expect(
    page.locator("article").first().getByRole("button", { name: "停用", exact: true }),
  ).toBeVisible();
});

test("确认失败后可关闭弹窗，重开只重试确认而不重复上传", async ({ page }) => {
  let created = 0,
    uploaded = 0,
    completed = 0;
  await page.route("**/api/v1/**", (route) => {
    const url = route.request().url();
    if (url.endsWith("/system/info"))
      return route.fulfill({
        json: {
          code: "SUCCESS",
          message: "操作成功",
          data: { name: "测试", version: "0.1.0", upload_max_bytes: 1024, analysis_enabled: false },
        },
      });
    if (url.endsWith("/uploads/create")) {
      created++;
      return route.fulfill({
        json: {
          code: "SUCCESS",
          message: "操作成功",
          data: {
            video_id: "00000000-0000-0000-0000-000000000001",
            upload_url: "http://localhost:5173/e2e-objects/video",
            headers: { "Content-Type": "video/mp4" },
            method: "PUT",
            expires_at: "2099-01-01T00:00:00Z",
          },
        },
      });
    }
    if (url.endsWith("/uploads/complete")) {
      completed++;
      return completed === 1
        ? route.fulfill({
            status: 503,
            json: { code: "STORAGE_UNAVAILABLE", message: "确认暂不可用", data: null },
          })
        : route.fulfill({
            json: {
              code: "SUCCESS",
              message: "操作成功",
              data: {
                id: "00000000-0000-0000-0000-000000000001",
                filename: "retry.mp4",
                content_type: "video/mp4",
                size_bytes: 7,
                status: "uploaded",
                created_at: "2026-11-12T00:00:00Z",
                uploaded_at: "2026-11-12T00:00:00Z",
              },
            },
          });
    }
    return route.fulfill({
      json: { code: "SUCCESS", message: "操作成功", data: { items: [], total: 0 } },
    });
  });
  await mockAccount(page);
  await page.route("**/e2e-objects/video", (route) => {
    uploaded++;
    return route.fulfill({ status: 200, body: "" });
  });
  await page.goto("/workbench/assets");
  await page.getByRole("button", { name: "上传视频", exact: true }).click();
  await page
    .getByLabel("视频文件", { exact: true })
    .setInputFiles({ name: "retry.mp4", mimeType: "video/mp4", buffer: Buffer.from("fixture") });
  await page.getByRole("button", { name: "上传并入库", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("确认暂不可用");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await page.getByRole("button", { name: "上传视频", exact: true }).click();
  await page.getByRole("button", { name: "重试入库确认", exact: true }).click();
  await expect(page.getByText("视频已成功入库", { exact: true })).toBeVisible();
  expect([created, uploaded, completed]).toEqual([1, 1, 2]);
});

test("真实上传：新媒资页接通预签名 PUT 和确认入库", async ({ page }) => {
  test.skip(
    !process.env.MUSEUM_E2E_VIDEO,
    "设置 MUSEUM_E2E_VIDEO 为小型 MP4 的绝对路径后执行真实链路验收",
  );
  const login = await page.request.post("/api/v1/auth/login", {
    data: {
      username: process.env.MUSEUM_SMOKE_USERNAME,
      password: process.env.MUSEUM_SMOKE_PASSWORD,
    },
  });
  expect(login.ok()).toBe(true);
  await page.goto("/workbench/assets");
  await page.getByRole("button", { name: "上传视频", exact: true }).click();
  await page.getByLabel("视频文件", { exact: true }).setInputFiles(process.env.MUSEUM_E2E_VIDEO!);
  const completed = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/v1/uploads/complete") && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "上传并入库", exact: true }).click();
  const response = await completed;
  const envelope = (await response.json()) as components["schemas"]["ApiEnvelope_VideoResponse_"];
  expect(envelope.code).toBe("SUCCESS");
  await expect(page.getByText("视频已成功入库", { exact: true })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "关闭", exact: true }).click();
  await expect(page.getByText(envelope.data.filename, { exact: true }).first()).toBeVisible();
});
