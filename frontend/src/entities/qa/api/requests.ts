import type { AskQuestionRequest } from "@/shared/api/generated";
import { http } from "@/shared/api/http";
import { readTurn } from "@/shared/agent/turn";

const openStream = http.sse.post<AskQuestionRequest>("/qa/ask/stream");

export function requestAnswer(
  request: { body: AskQuestionRequest },
  options: { signal: AbortSignal },
) {
  return readTurn(openStream(request, options));
}
