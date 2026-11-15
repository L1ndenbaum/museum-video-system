import type {
  AskQuestionRequest,
  AnswerParagraph,
  QAStreamEvent,
  SearchItem,
} from "@/shared/api/generated";
import { http } from "@/shared/api/http";
import { readTurn, type Turn } from "@/shared/agent/turn";

const openStream = http.sse.post<AskQuestionRequest>("/qa/ask/stream");
export type QuestionTurn = Turn<SearchItem, AnswerParagraph>;

export function requestAnswer(
  request: { body: AskQuestionRequest },
  options: { signal: AbortSignal },
) {
  return readTurn<SearchItem, AnswerParagraph>(
    openStream(request, options),
    (data) => JSON.parse(data) as QAStreamEvent,
    (text) => ({ text, citations: [] }),
  );
}
