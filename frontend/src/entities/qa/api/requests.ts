import { DefaultChatTransport, type UIMessage } from "ai";
import type {
  RunMetadata,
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
export const requestHistory = http.post<SessionHistoryRequest, SessionHistory>(
  "/qa/sessions/history",
);
export const requestStop = http.post<StopRunRequest, null>("/qa/runs/stop");
export const requestDeleteSession = http.post<SessionRequest, null>("/qa/sessions/delete");
