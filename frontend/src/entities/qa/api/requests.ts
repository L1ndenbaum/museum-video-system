import type {
  AskQuestionRequest,
  ListSessionsRequest,
  SessionList,
  SessionHistoryRequest,
  SessionHistory,
  StopTurnRequest,
  Turn,
  SessionRequest,
} from "@/shared/api/generated";
import { http } from "@/shared/api/http";
import { readTurn } from "@/shared/agent/turn";

const openStream = http.sse.post<AskQuestionRequest>("/qa/ask/stream");

export function requestAnswer(
  request: { body: AskQuestionRequest },
  options: { signal: AbortSignal },
) {
  return readTurn(openStream(request, options));
}

export const requestSessions = http.post<ListSessionsRequest, SessionList>("/qa/sessions/list");
export const requestHistory = http.post<SessionHistoryRequest, SessionHistory>(
  "/qa/sessions/history",
);
export const requestStop = http.post<StopTurnRequest, Turn>("/qa/turns/stop");
export const requestDeleteSession = http.post<SessionRequest, null>("/qa/sessions/delete");
