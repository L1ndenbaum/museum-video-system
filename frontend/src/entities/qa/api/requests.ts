import type { AskQuestionRequest, QAStreamEvent, QATurn } from "@/shared/api/generated";
import { http } from "@/shared/api/http";
import { readTurn } from "@/shared/agent/turn";

const openStream = http.sse.post<AskQuestionRequest>("/qa/ask/stream");
export type QuestionTurn = QATurn;

export function requestAnswer(
  request: { body: AskQuestionRequest },
  options: { signal: AbortSignal },
) {
  return readTurn<QATurn>(
    openStream(request, options),
    (data) => JSON.parse(data) as QAStreamEvent,
  );
}
