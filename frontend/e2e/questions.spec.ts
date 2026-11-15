import { expect, test, type Page } from "@playwright/test";
import type { QAEvent, QAStreamEvent } from "../src/shared/api/generated";

const question = "这段讲解介绍了什么？";

function frame(sequence: number, event: QAEvent) {
  const value: QAStreamEvent = {
    turn_id: "87f83a08-aa65-48b3-8c20-587975161796",
    version: 2,
    sequence,
    event,
  };
  return `id: ${sequence}\nevent: turn_event\ndata: ${JSON.stringify(value)}\n\n`;
}

const started = frame(1, {
  type: "turn_started",
  user: { id: "question", kind: "user_message", text: question },
});
const draft = frame(2, {
  type: "item_updated",
  item: { id: "answer", kind: "agent_message", status: "draft", text: "" },
});
const delta = frame(3, {
  type: "item_delta",
  item_id: "answer",
  text: "未经校验的草稿",
});

async function openQuestion(page: Page, body: string) {
  await page.route("**/api/v1/auth/me", (route) =>
    route.fulfill({
      json: {
        code: "SUCCESS",
        message: "",
        data: { id: "0bbdd786-47bd-4aa1-863a-f12ac326ce5e", username: "reader" },
      },
    }),
  );
  await page.route("**/api/v1/qa/ask/stream", (route) =>
    route.fulfill({ contentType: "text/event-stream", body }),
  );
  await page.goto("/workbench/review?mode=qa");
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

test("重试后的空回答替换原草稿，用户可继续独立提问", async ({ page }) => {
  const empty = frame(4, {
    type: "item_updated",
    item: { kind: "agent_message", id: "answer", status: "completed", text: "", paragraphs: [] },
  });
  await openQuestion(
    page,
    started + draft + delta + delta + empty + frame(5, { type: "turn_completed" }),
  );
  await expect(page.getByText(/现有视频片段不足/)).toBeVisible();
  await expect(page.getByText("未经校验的草稿")).toHaveCount(0);
  await page.getByLabel("馆藏问题").fill("下一个独立问题");
  const pending = page.waitForRequest("**/api/v1/qa/ask/stream");
  await page.getByRole("button", { name: "提问", exact: true }).click();
  expect((await pending).postDataJSON()).toEqual({ question: "下一个独立问题" });
  await expect(page.getByText(/现有视频片段不足/)).toHaveCount(2);
});

test("思考和正文独立更新，普通回答可以直接完成", async ({ page }) => {
  const thought = frame(2, {
    type: "item_updated",
    item: { id: "reason", kind: "reasoning", text: "核对", status: "draft" },
  });
  const more = frame(3, { type: "item_delta", item_id: "reason", text: "问题" });
  const settled = frame(4, {
    type: "item_updated",
    item: { id: "reason", kind: "reasoning", text: "核对问题", status: "completed" },
  });
  const plain = frame(5, {
    type: "item_updated",
    item: {
      id: "answer",
      kind: "agent_message",
      text: "可以按画面、展品或讲解查找。",
      status: "completed",
    },
  });
  await openQuestion(
    page,
    started + thought + more + settled + plain + frame(6, { type: "turn_completed" }),
  );
  await expect(page.getByText("可以按画面、展品或讲解查找。")).toBeVisible();
  await expect(page.getByRole("list", { name: "引用片段" })).toHaveCount(0);
  await page.getByText("模型思考", { exact: true }).click();
  await expect(page.getByText("核对问题", { exact: true })).toBeVisible();
});
