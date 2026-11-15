import type { AskQuestionRequest, QAItemUpdated, QAStreamEvent } from "@/shared/api/generated";
import { http } from "@/shared/api/http";
import { readTurn, type Turn } from "@/shared/agent/turn";

const openStream = http.sse.post<AskQuestionRequest>("/qa/ask/stream");
export type QuestionTurn = Turn<QAItemUpdated["item"]>;

export function requestAnswer(
  request: { body: AskQuestionRequest },
  options: { signal: AbortSignal },
) {
  return readTurn<QAItemUpdated["item"]>(
    openStream(request, options),
    (data) => JSON.parse(data) as QAStreamEvent,
  );
}
