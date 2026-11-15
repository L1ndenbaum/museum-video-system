from typing import Annotated

from pydantic import StringConstraints

from museum.modules.analysis.contracts import SegmentHit
from museum.shared.http.contracts import DTO

QuestionText = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)
]


class AskQuestionRequest(DTO):
    question: QuestionText


class AnswerParagraph(DTO):
    text: str
    citations: list[SegmentHit]


class QuestionAnswer(DTO):
    # 空列表表示检索到的资料不足以回答。
    paragraphs: list[AnswerParagraph]
