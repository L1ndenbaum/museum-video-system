from collections.abc import Iterator

from pydantic_ai.messages import (
    AgentStreamEvent,
    FunctionToolCallEvent,
    FunctionToolResultEvent,
    OutputToolResultEvent,
    PartDeltaEvent,
    PartStartEvent,
    ToolCallPart,
    ToolCallPartDelta,
)
from pydantic_core import from_json

from museum.modules.analysis.contracts import SegmentHit
from museum.modules.qa.contracts import (
    AnswerItem,
    AnswerParagraph,
    QAEvent,
    QAItemUpdated,
    SearchItem,
)
from museum.shared.agent.protocol import ItemDelta


class QuestionProjector:
    """每轮独享投影状态；框架工具参数和重试提示只在服务端可见。"""

    def __init__(self) -> None:
        self.search: SearchItem | None = None
        self.part: ToolCallPart | None = None
        self.part_index: int | None = None
        self.texts: list[str] = []

    def snapshot(self, paragraphs: list[AnswerParagraph], *, final: bool = False) -> QAItemUpdated:
        return QAItemUpdated(
            item=AnswerItem(
                id="answer", status="completed" if final else "draft", paragraphs=paragraphs
            )
        )

    def _preview(self) -> Iterator[QAEvent]:
        if not self.part:
            return
        args = self.part.args
        if isinstance(args, str):
            try:
                args = from_json(args, allow_partial="trailing-strings")
            except ValueError:
                return
        if not isinstance(args, dict) or not isinstance(args.get("paragraphs"), list):
            return
        texts: list[str] = []
        for paragraph in args["paragraphs"]:
            if not isinstance(paragraph, dict) or not isinstance(paragraph.get("text"), str):
                break
            texts.append(paragraph["text"])
        # 提供方也可以替换已发送的参数；只有严格追加的文本可编码为 delta。
        if len(texts) < len(self.texts) or any(
            not text.startswith(old) for text, old in zip(texts, self.texts, strict=False)
        ):
            yield self.snapshot([AnswerParagraph(text=text, citations=[]) for text in texts])
        else:
            for index, text in enumerate(texts):
                previous = self.texts[index] if index < len(self.texts) else ""
                if text != previous or index >= len(self.texts):
                    yield ItemDelta(
                        item_id="answer", paragraph_index=index, text=text[len(previous) :]
                    )
        self.texts = texts

    def project(self, event: AgentStreamEvent, hits: list[SegmentHit] | None) -> Iterator[QAEvent]:
        if (
            isinstance(event, FunctionToolCallEvent)
            and event.part.tool_name == "search_segments"
            and event.args_valid
        ):
            self.search = SearchItem(
                id=f"tool-{event.tool_call_id}",
                name="search_segments",
                status="running",
                query=event.part.args_as_dict()["query"],
            )
            yield QAItemUpdated(item=self.search)
        elif (
            isinstance(event, FunctionToolResultEvent)
            and self.search
            and self.search.id == f"tool-{event.tool_call_id}"
        ):
            self.search = self.search.model_copy(
                update={
                    "status": "failed" if event.part.retry or hits is None else "completed",
                    "hit_count": len(hits) if hits is not None else None,
                }
            )
            yield QAItemUpdated(item=self.search)
        elif isinstance(event, PartStartEvent):
            self.part = event.part if isinstance(event.part, ToolCallPart) else None
            self.part_index = event.index
            if self.part and self.part.tool_name == "answer_question":
                self.texts = []
                yield self.snapshot([])
                yield from self._preview()
        elif (
            isinstance(event, PartDeltaEvent)
            and self.part
            and event.index == self.part_index
            and isinstance(event.delta, ToolCallPartDelta)
        ):
            # 部分提供方连工具名也会拆包；只有完整识别输出工具后才展示其文字。
            previous_name = self.part.tool_name
            part = event.delta.apply(self.part)
            if isinstance(part, ToolCallPart):
                self.part = part
                if part.tool_name == "answer_question":
                    if previous_name != part.tool_name:
                        self.texts = []
                        yield self.snapshot([])
                    yield from self._preview()
        elif isinstance(event, OutputToolResultEvent) and event.part.retry:
            self.texts = []
            self.part = None
            yield self.snapshot([])
