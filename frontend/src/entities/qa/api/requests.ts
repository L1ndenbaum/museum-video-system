import {
  DefaultChatTransport,
  readUIMessageStream,
  type ToolUIPart,
  type UIMessage,
  type UIMessageChunk,
} from "ai";
import type {
  RunMetadata,
  HistoryMessage,
  ListSessionsRequest,
  SessionList,
  SessionHistoryRequest,
  SessionHistory,
  StopRunRequest,
  SessionRequest,
} from "@/shared/api/generated";
import { http, streamFetch } from "@/shared/api/http";

export function questionTransport(onSession: (id: string) => void) {
  return new DefaultChatTransport<UIMessage<RunMetadata>>({
    api: "/api/v1/qa/ask/stream",
    // 检索结果与过往消息只从服务端恢复，浏览器只提交本次提问和标识。
    prepareSendMessagesRequest: ({ body }) => ({ body: body ?? {} }),
    fetch: async (input, init) => {
      const response = await streamFetch(input, init);
      const id = response.headers.get("X-Session-Id");
      if (!id) throw new Error("缺少问答会话标识");
      if (!init?.signal?.aborted) onSession(id);
      return response;
    },
  });
}

export const requestSessions = http.post<ListSessionsRequest, SessionList>("/qa/sessions/list");
const fetchHistory = http.post<SessionHistoryRequest, SessionHistory>("/qa/sessions/history");

async function restoreMessage({
  streamChunks,
  ...message
}: HistoryMessage): Promise<UIMessage<RunMetadata>> {
  // OpenAPI 无法表达 SDK 的 tool- 模板字面量。协议类型只在 API 边界收窄。
  const stored = message as UIMessage<RunMetadata>;
  if (!streamChunks?.length || message.metadata.status === "completed") return stored;

  const stream = new ReadableStream<UIMessageChunk>({
    start(controller) {
      for (const chunk of streamChunks) controller.enqueue(chunk as UIMessageChunk);
      controller.close();
    },
  });
  // 暂存是从第一帧开始的完整前缀，使用 SDK 重建一次，不能拼接到相同步骤的正式消息上。
  let latest: UIMessage | undefined;
  for await (const snapshot of readUIMessageStream({ stream, terminateOnError: true }))
    latest = snapshot;
  if (!latest?.parts.length) return stored;
  // 断开时模型可能已完成检索，工具输出帧却还没提交。按调用 ID 补齐结果，不覆盖已发布的草稿。
  const results = new Map<string, ToolUIPart>();
  for (const part of stored.parts) {
    if (part.type === "tool-search_segments" && part.state === "output-available")
      results.set(part.toolCallId, part);
  }
  const parts = latest.parts.map((part) => {
    if (part.type !== "tool-search_segments") return part;
    const result = results.get(part.toolCallId);
    results.delete(part.toolCallId);
    return result ?? part;
  });
  return { ...stored, parts: [...parts, ...results.values()] };
}

export async function requestHistory(...args: Parameters<typeof fetchHistory>) {
  const page = await fetchHistory(...args);
  return { ...page, messages: await Promise.all(page.messages.map(restoreMessage)) };
}

export const requestStop = http.post<StopRunRequest, null>("/qa/runs/stop");
export const requestDeleteSession = http.post<SessionRequest, null>("/qa/sessions/delete");
