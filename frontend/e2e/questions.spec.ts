import { expect, test, type Page } from "@playwright/test";
import type { AgentEvent, Turn, TurnEvent } from "../src/shared/api/generated";

const turnId = "87f83a08-aa65-48b3-8c20-587975161796";
const answerId = "5ac3d106-0358-4a61-941e-efc49ede5199";
const reasonId = "650edd9b-2e91-4999-9fc4-6932c87cc682";
const question = "这段讲解介绍了什么？";

function frame(sequence: number, event: AgentEvent) {
  const value: TurnEvent = {
    turn_id: turnId,
    version: 4,
    sequence,
    event,
  };
  return `id: ${sequence}\nevent: turn_event\ndata: ${JSON.stringify(value)}\n\n`;
}

const started =
  frame(1, {
    type: "turn_started",
    turn: {
      version: 4,
      id: turnId,
      session_id: "8231eab2-571b-4268-9341-c42245378861",
      items: [],
      status: "running",
    },
  }) +
  frame(2, {
    type: "item_updated",
    item: { id: "e9df48f1-14f1-424c-ac6c-b045e128bd62", kind: "user_message", text: question },
  });
const draft = frame(3, {
  type: "item_updated",
  item: { id: answerId, kind: "agent_message", status: "draft", text: "" },
});
const delta = frame(4, {
  type: "item_delta",
  item_id: answerId,
  text: "未经校验的草稿",
});

async function mockAccount(page: Page) {
  await page.route("**/api/v1/qa/sessions/list", (route) =>
    route.fulfill({
      json: { code: "SUCCESS", message: "", data: { items: [], next_cursor: null } },
    }),
  );
  await page.route("**/api/v1/qa/sessions/history", (route) =>
    route.fulfill({
      json: { code: "SUCCESS", message: "", data: { turns: [], next_before: null } },
    }),
  );
  await page.route("**/api/v1/auth/me", (route) =>
    route.fulfill({
      json: {
        code: "SUCCESS",
        message: "",
        data: { id: "0bbdd786-47bd-4aa1-863a-f12ac326ce5e", username: "reader" },
      },
    }),
  );
}

async function openQuestion(page: Page, body: string) {
  await mockAccount(page);
  await page.route("**/api/v1/qa/ask/stream", (route) =>
    route.fulfill({
      contentType: "text/event-stream",
      body: body.replaceAll(turnId, route.request().postDataJSON().turn_id),
    }),
  );
  await page.goto("/workbench/review");
  await page.getByLabel("馆藏问题").fill(question);
  await page.getByRole("button", { name: "提问", exact: true }).click();
}

test("缺失终态时显示中断并撤下未校验草稿", async ({ page }) => {
  await openQuestion(page, started + draft + delta);
  await expect(page.getByRole("alert")).toContainText("连接已中断");
  await expect(page.getByText("未经校验的草稿")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "重新提问" })).toBeEnabled();
});

test("序号跳跃时拒绝残缺的回答", async ({ page }) => {
  await openQuestion(page, started + delta);
  await expect(page.getByRole("alert")).toContainText("问答事件不完整");
});

test("重试后的空回答替换原草稿，后续请求沿用同一会话", async ({ page }) => {
  const empty = frame(5, {
    type: "item_updated",
    item: { kind: "agent_message", id: answerId, status: "completed", text: "" },
  });
  await openQuestion(
    page,
    started + draft + delta + delta + empty + frame(6, { type: "turn_completed" }),
  );
  await expect(page.getByText(/现有视频片段不足/)).toBeVisible();
  await expect(page.getByText("未经校验的草稿")).toHaveCount(0);
  const composer = page.getByLabel("馆藏问题");
  await composer.fill("接着问一个问题");
  await composer.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  await composer.dispatchEvent("keydown", { key: "Enter", keyCode: 229 });
  await expect(composer).toHaveValue("接着问一个问题");
  await composer.press("Shift+Enter");
  await composer.pressSequentially("Q2");
  await expect(composer).toHaveValue("接着问一个问题\nQ2");
  const pending = page.waitForRequest("**/api/v1/qa/ask/stream");
  await composer.press("Enter");
  expect((await pending).postDataJSON()).toMatchObject({
    question: "接着问一个问题\nQ2",
    session_id: "8231eab2-571b-4268-9341-c42245378861",
    turn_id: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-7/),
  });
  await expect(page.getByText(/现有视频片段不足/)).toHaveCount(2);
});

test("思考和正文独立更新，普通回答可以直接完成", async ({ page }) => {
  const thought = frame(3, {
    type: "item_updated",
    item: { id: reasonId, kind: "reasoning", text: "核对", status: "draft" },
  });
  const more = frame(4, { type: "item_delta", item_id: reasonId, text: "问题" });
  const settled = frame(5, {
    type: "item_updated",
    item: { id: reasonId, kind: "reasoning", text: "核对**问题**", status: "completed" },
  });
  const plain = frame(6, {
    type: "item_updated",
    item: {
      id: answerId,
      kind: "agent_message",
      text: "可以按**「画面、展品或讲解」**查找。",
      status: "completed",
    },
  });
  await openQuestion(
    page,
    started + thought + more + settled + plain + frame(7, { type: "turn_completed" }),
  );
  await expect(page.getByRole("strong").filter({ hasText: "画面、展品或讲解" })).toBeVisible();
  await expect(page.getByRole("list", { name: "引用片段" })).toHaveCount(0);
  await page.getByText("模型思考", { exact: true }).click();
  await expect(page.locator("details strong")).toHaveText("问题");
});

test("检索步骤读取工具结果，点击引用按片段 ID 请求播放", async ({ page }) => {
  const hit = {
    segment_id: "57e25a6e-0939-4939-a13b-6509a8b91ab2",
    source: 2,
    filename: "铸造.mp4",
    start_ms: 30000,
    end_ms: 46000,
    category: "工艺",
    tags: [],
    transcript: "讲解蜡模",
    summary: "制作蜡模",
  };
  const tool = {
    id: "02c3024c-abb8-49b3-b087-8684d68cf444",
    kind: "tool_call",
    name: "search_segments",
    tool_call_id: "call-search",
    arguments: { query: "制作蜡模" },
  } as const;
  const searching = frame(3, { type: "item_updated", item: { ...tool, status: "running" } });
  const found = frame(4, {
    type: "item_updated",
    item: {
      ...tool,
      status: "completed",
      result_text: JSON.stringify([
        {
          ...hit,
          source: 1,
          segment_id: "a94d71b9-8cec-40f5-af85-3da801bcee24",
          filename: "未引用.mp4",
        },
        hit,
      ]),
    },
  });
  const answerText = [
    "### 片段说明",
    "- **蜡模**见[制作蜡模](#source-2)。",
    "代码里的引用示例：`[示例](#source-2)`。",
    "[未知来源](#source-99) · [外部说明](https://example.org/) · ![展品配图](https://example.org/example.png)",
    '<button type="button">原始 HTML</button>',
  ].join("\n\n");
  const answer = frame(5, {
    type: "item_updated",
    item: { id: answerId, kind: "agent_message", status: "completed", text: answerText },
  });
  await page.route("**/api/v1/segments/playback", (route) =>
    route.fulfill({
      json: {
        code: "SUCCESS",
        message: "",
        data: { url: "/fixture.mp4", start_ms: 30000, end_ms: 46000 },
      },
    }),
  );
  await openQuestion(
    page,
    started + searching + found + answer + frame(6, { type: "turn_completed" }),
  );
  await page.getByRole("button", { name: "找到 2 个候选片段" }).click();
  const candidates = page.getByRole("list", { name: "候选片段" });
  await expect(candidates.getByRole("button")).toHaveCount(2);
  const candidatePlayback = page.waitForRequest("**/api/v1/segments/playback");
  await candidates.getByRole("button", { name: /未引用.mp4/ }).click();
  expect((await candidatePlayback).postDataJSON()).toEqual({
    segment_id: "a94d71b9-8cec-40f5-af85-3da801bcee24",
  });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "找到 2 个候选片段" }).click();
  await expect(page.getByRole("button", { name: /未引用.mp4/ })).toHaveCount(0);
  const sessionId = new URL(page.url()).searchParams.get("session");
  const turn: Turn = {
    id: turnId,
    session_id: sessionId!,
    version: 4,
    status: "running",
    items: [
      { id: "user-item", kind: "user_message", text: question },
      { ...tool, status: "completed", result_text: JSON.stringify([hit]) },
      { id: answerId, kind: "agent_message", status: "draft", text: answerText },
    ],
  };
  await page.route("**/api/v1/qa/sessions/history", (route) =>
    route.fulfill({
      json: { code: "SUCCESS", message: "", data: { next_before: null, turns: [turn] } },
    }),
  );
  await page.reload();
  await expect(page.getByRole("heading", { name: "片段说明" })).toBeVisible();
  await expect(page.getByText("正在整理回答")).toBeVisible();
  await expect(page.getByRole("button", { name: /铸造.mp4/ })).toHaveCount(0);

  turn.status = "completed";
  turn.items[2] = { id: answerId, kind: "agent_message", status: "completed", text: answerText };
  await page.reload();
  await expect(page.getByLabel("我的提问")).toHaveText(question);
  await expect(page.getByRole("heading", { name: "片段说明" })).toBeVisible();
  await expect(page.locator("article li strong")).toHaveText("蜡模");
  await expect(page.locator("article code")).toHaveText("[示例](#source-2)");
  await expect(page.getByRole("button", { name: "未知来源" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "外部说明" })).toHaveCount(0);
  await expect(page.getByRole("img", { name: "展品配图" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "原始 HTML" })).toHaveCount(0);
  const playback = page.waitForRequest("**/api/v1/segments/playback");
  await page.getByRole("button", { name: "铸造.mp4 0:30 – 0:46" }).click();
  expect((await playback).postDataJSON()).toEqual({ segment_id: hit.segment_id });
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("全局搜索和旧问答链接均打开同一个提问框", async ({ page }) => {
  await mockAccount(page);
  const asks: string[] = [];
  page.on("request", (request) => asks.push(request.url()));
  await page.goto("/workbench/review?mode=qa");
  await expect(page.getByRole("heading", { level: 1, name: "馆藏问答" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "馆藏问题" })).toBeEditable();
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  await page.goto("/workbench/knowledge");
  const search = page.getByRole("searchbox", { name: "全局搜索" });
  await search.fill("制作蜡模");
  await search.press("Enter");
  await expect(page.getByRole("textbox", { name: "馆藏问题" })).toHaveValue("制作蜡模");
  expect(
    asks.filter((url) => url.endsWith("/segments/search") || url.endsWith("/qa/ask/stream")),
  ).toEqual([]);
});
