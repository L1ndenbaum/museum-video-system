import { expect, test, type Page, type Route } from "@playwright/test";
import type { UIMessage, UIMessageChunk } from "ai";
import type { AskQuestionRequest, RunMetadata } from "../src/shared/api/generated";

const sessionId = "01938ab2-571b-7268-9341-c42245378861";
const question = "这段讲解介绍了什么？";

function frame(chunk: UIMessageChunk) {
  return "data: " + JSON.stringify(chunk) + "\n\n";
}

const started = frame({ type: "start", messageId: "run-id" }) + frame({ type: "start-step" });
const finished = frame({ type: "finish-step" }) + frame({ type: "finish" }) + "data: [DONE]\n\n";
function text(value: string) {
  return (
    frame({ type: "text-start", id: "answer" }) +
    frame({ type: "text-delta", id: "answer", delta: value }) +
    frame({ type: "text-end", id: "answer" })
  );
}

function stream(route: Route, content: string) {
  const { run_id } = route.request().postDataJSON() as AskQuestionRequest;
  return route.fulfill({
    contentType: "text/event-stream",
    headers: { "X-Session-Id": sessionId, "x-vercel-ai-ui-message-stream": "v1" },
    body: content.replaceAll("run-id", run_id),
  });
}

type Message = UIMessage<RunMetadata>;

function pair(
  body: AskQuestionRequest,
  parts: Message["parts"],
  metadata: RunMetadata = { status: "completed" },
): Message[] {
  return [
    {
      id: "user-" + body.run_id,
      role: "user",
      metadata,
      parts: [{ type: "text", text: body.question }],
    },
    { id: body.run_id, role: "assistant", metadata, parts },
  ];
}

async function mockAccount(page: Page, messages: Message[] = []) {
  await page.route("**/api/v1/qa/sessions/list", (route) =>
    route.fulfill({
      json: { code: "SUCCESS", message: "", data: { items: [], next_cursor: null } },
    }),
  );
  await page.route("**/api/v1/qa/sessions/history", (route) =>
    route.fulfill({
      json: { code: "SUCCESS", message: "", data: { messages, next_before: null } },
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

async function openQuestion(page: Page) {
  await page.goto("/workbench/review");
  await page.getByLabel("馆藏问题").fill(question);
  await page.getByRole("button", { name: "提问", exact: true }).click();
}

test("断流后撤下草稿并通过同一标识恢复已提交的问题", async ({ page }) => {
  const messages: Message[] = [];
  await mockAccount(page, messages);
  await page.route("**/api/v1/qa/ask/stream", (route) =>
    stream(route, started + text("未经校验的草稿")),
  );
  const pending = page.waitForRequest("**/api/v1/qa/ask/stream");
  await openQuestion(page);
  const body = (await pending).postDataJSON();
  await expect(page.getByRole("alert")).toContainText("连接已中断");
  await expect(page.getByText("未经校验的草稿")).toHaveCount(0);
  messages.push(...pair(body, [{ type: "text", text: "已保存的回答" }]));
  await page.route("**/api/v1/qa/ask/stream", (route) => stream(route, "data: [DONE]\n\n"));
  const retry = page.waitForRequest("**/api/v1/qa/ask/stream");
  await page.getByRole("button", { name: "重新提问" }).click();
  expect((await retry).postDataJSON()).toEqual(body);
  await expect(page.getByText("已保存的回答")).toBeVisible();
  await expect(page.getByLabel("我的提问")).toHaveCount(1);
});

test("重试后的空回答替换原草稿，后续请求沿用同一会话", async ({ page }) => {
  const messages: Message[] = [];
  await mockAccount(page, messages);
  await page.route("**/api/v1/qa/ask/stream", (route) => {
    messages.push(...pair(route.request().postDataJSON(), [{ type: "text", text: "" }]));
    return stream(
      route,
      started +
        text("未经校验的草稿") +
        frame({ type: "data-model-response-rejected", data: { outcome: "retried" } }) +
        frame({ type: "finish-step" }) +
        frame({ type: "start-step" }) +
        finished,
    );
  });
  await openQuestion(page);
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
  expect((await pending).postDataJSON()).toEqual({
    question: "接着问一个问题\nQ2",
    session_id: sessionId,
    run_id: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-7/),
  });
  await expect(page.getByText(/现有视频片段不足/)).toHaveCount(2);
});

test("思考和正文独立更新，服务端确认前仅显示草稿", async ({ page }) => {
  const thought = "核对**问题**";
  const answer = "请说明**画面、展品或讲解**。";
  const messages: Message[] = [];
  await mockAccount(page, messages);
  let release!: () => void;
  const saved = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/v1/qa/sessions/history", async (route) => {
    await saved;
    await route.fallback();
  });
  await page.route("**/api/v1/qa/ask/stream", (route) => {
    messages.push(
      ...pair(route.request().postDataJSON(), [
        { type: "reasoning", text: thought },
        { type: "text", text: answer },
      ]),
    );
    return stream(
      route,
      started +
        frame({ type: "reasoning-start", id: "r" }) +
        frame({ type: "reasoning-delta", id: "r", delta: thought }) +
        frame({ type: "reasoning-end", id: "r" }) +
        text(answer) +
        finished,
    );
  });
  await openQuestion(page);
  await expect(page.getByText("正在整理回答")).toBeVisible();
  await expect(page.getByRole("strong").filter({ hasText: "画面、展品或讲解" })).toBeVisible();
  await page.getByText("模型思考", { exact: true }).click();
  await expect(page.locator("details strong")).toHaveText("问题");
  release();
  await expect(page.getByText("馆藏回答", { exact: true })).toBeVisible();
});

test("刷新中断的流时保留检索和未完成正文，撤下重试废稿且不激活引用", async ({ page }) => {
  const body = { question, run_id: "01938ab2-571b-7268-9341-c42245378863", session_id: sessionId };
  const toolCallId = "search";
  const input = { query: "青铜器" };
  const output = [
    {
      source: 1,
      segment_id: "sample",
      filename: "讲解.mp4",
      start_ms: 0,
      end_ms: 12000,
      category: "馆藏",
      summary: "青铜器讲解",
      transcript: "讲解",
    },
  ];
  const messages = pair(
    body,
    [{ type: "tool-search_segments", state: "output-available", toolCallId, input, output }],
    { status: "interrupted", error: { code: "QA_INTERRUPTED", message: "回答已中断" } },
  );
  const streamChunks: UIMessageChunk[] = [
    { type: "start", messageId: body.run_id },
    { type: "start-step" },
    { type: "tool-input-available", toolName: "search_segments", toolCallId, input },
    { type: "tool-output-available", toolCallId, output },
    { type: "finish-step" },
    { type: "start-step" },
    { type: "text-start", id: "old" },
    { type: "text-delta", id: "old", delta: "错误草稿" },
    { type: "text-end", id: "old" },
    { type: "data-model-response-rejected", data: { outcome: "retried" } },
    { type: "finish-step" },
    { type: "start-step" },
    { type: "text-start", id: "new" },
    { type: "text-delta", id: "new", delta: "已保存的" },
    { type: "text-delta", id: "new", delta: "部分回答[来源](#source-1)" },
  ];
  await mockAccount(page, [messages[0], Object.assign(messages[1], { streamChunks })]);
  await page.goto("/workbench/review?session=" + sessionId);
  await expect(page.getByText("未完成的回答（未经校验）")).toBeVisible();
  await expect(page.getByText(/已保存的部分回答/)).toBeVisible();
  await expect(page.getByText("错误草稿")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /找到 1 个候选片段/ })).toHaveCount(1);
  await expect(page.getByRole("button", { name: /讲解.mp4/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "重新提问" })).toBeEnabled();
});

test("刷新后可以停止仍在运行的回答", async ({ page }) => {
  const body = { question, run_id: "01938ab2-571b-7268-9341-c42245378862", session_id: sessionId };
  const messages = pair(body, [], { status: "running" });
  await mockAccount(page, messages);
  await page.route("**/api/v1/qa/runs/stop", (route) => {
    messages.splice(0, 2, ...pair(body, [], { status: "stopped" }));
    return route.fulfill({ json: { code: "SUCCESS", message: "", data: null } });
  });
  await page.goto("/workbench/review?session=" + sessionId);
  const pending = page.waitForRequest("**/api/v1/qa/runs/stop");
  await page.getByRole("button", { name: "停止回答" }).click();
  expect((await pending).postDataJSON()).toEqual({ run_id: body.run_id, session_id: sessionId });
  await expect(page.getByText("已停止回答")).toBeVisible();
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
  const output = [
    {
      ...hit,
      source: 1,
      segment_id: "a94d71b9-8cec-40f5-af85-3da801bcee24",
      filename: "未引用.mp4",
    },
    hit,
  ];
  const input = { query: "制作蜡模" };
  const toolCallId = "call-search";
  const messages: Message[] = [];
  await mockAccount(page, messages);
  const answerText = [
    "### 片段说明",
    "- **蜡模**见[制作蜡模](#source-2)。",
    "代码里的引用示例：`[示例](#source-2)`。",
    "[未知来源](#source-99) · [外部说明](https://example.org/) · ![展品配图](https://example.org/example.png)",
    '<button type="button">原始 HTML</button>',
  ].join("\n\n");
  await page.route("**/api/v1/segments/playback", (route) =>
    route.fulfill({
      json: {
        code: "SUCCESS",
        message: "",
        data: { url: "/fixture.mp4", start_ms: 30000, end_ms: 46000 },
      },
    }),
  );
  await page.route("**/api/v1/qa/ask/stream", (route) => {
    messages.push(
      ...pair(route.request().postDataJSON(), [
        { type: "tool-search_segments", state: "output-available", toolCallId, input, output },
        { type: "text", text: answerText },
      ]),
    );
    return stream(
      route,
      started +
        frame({ type: "tool-input-available", toolName: "search_segments", toolCallId, input }) +
        frame({ type: "tool-output-available", toolCallId, output }) +
        frame({ type: "finish-step" }) +
        frame({ type: "start-step" }) +
        text(answerText) +
        finished,
    );
  });
  await openQuestion(page);
  await expect(page.getByText("馆藏回答", { exact: true })).toBeVisible();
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
