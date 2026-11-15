import type { AskQuestionRequest, QuestionAnswer } from "@/shared/api/generated";
import { http } from "@/shared/api/http";

export const requestAnswer = http.post<AskQuestionRequest, QuestionAnswer>("/qa/ask");
