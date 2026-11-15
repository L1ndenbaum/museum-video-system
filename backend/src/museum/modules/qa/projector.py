from collections.abc import Iterator
from uuid import uuid4

from pydantic_ai.messages import (
    AgentStreamEvent,
    FunctionToolCallEvent,
    FunctionToolResultEvent,
    OutputToolResultEvent,
    PartDeltaEvent,
    PartEndEvent,
    PartStartEvent,
    TextPart,
    TextPartDelta,
    ThinkingPart,
    ThinkingPartDelta,
    ToolCallPart,
    ToolCallPartDelta,
)
from pydantic_core import from_json

from museum.modules.qa.contracts import AnswerItem, QAEvent, QAItemUpdated
from museum.shared.agent.base import AgentError
from museum.shared.agent.events import ItemDelta
from museum.shared.agent.items import AgentReasoningItem, ToolCallItem


def partial_text(part: ToolCallPart) -> str:
    args = part.args
    if isinstance(args, str):
        try:
            args = from_json(args, allow_partial="trailing-strings")
        except ValueError:
            return ""
    if not isinstance(args, dict) or not isinstance(args.get("paragraphs"), list):
        return ""
    texts = []
    for paragraph in args["paragraphs"]:
        if not isinstance(paragraph, dict) or not isinstance(paragraph.get("text"), str):
            break
        texts.append(paragraph["text"])
    return "\n\n".join(texts)


class QuestionProjector:
    """投影问答正文、思考文本与实际执行的工具，输出校验重试只影响回答草稿。"""

    def __init__(self) -> None:
        self.running_tools: dict[str, ToolCallItem] = {}
        self.answer_id = uuid4()
        self.reasoning: dict[int, AgentReasoningItem] = {}
        self.calls: dict[int, ToolCallPart] = {}
        self.answer: str | None = None
        self.streaming_text = False

    def _draft(self, text: str) -> QAItemUpdated:
        self.answer = text
        return QAItemUpdated(item=AnswerItem(id=self.answer_id, status="draft", text=text))

    def _structured(self, part: ToolCallPart, *, start: bool) -> Iterator[QAEvent]:
        if part.tool_name != "answer_question":
            return
        self.streaming_text = False
        text = partial_text(part)
        if start or self.answer is None:
            yield self._draft("")
        previous = self.answer or ""
        if not text.startswith(previous):
            yield self._draft(text)
        elif text != previous:
            self.answer = text
            yield ItemDelta(item_id=self.answer_id, text=text[len(previous) :])

    def _thought(self, index: int, text: str, *, end: bool = False) -> Iterator[QAEvent]:
        if not text:
            return
        item = self.reasoning.get(index)
        if end or item is None:
            item = AgentReasoningItem(
                id=item.id if item else uuid4(),
                text=text,
                status="completed" if end else "draft",
            )
            self.reasoning[index] = item
            yield QAItemUpdated(item=item)
        else:
            yield ItemDelta(item_id=item.id, text=text)

    def project(self, event: AgentStreamEvent) -> Iterator[QAEvent]:
        if isinstance(event, PartStartEvent):
            if event.previous_part_kind is None:
                self.streaming_text = False
                self.calls.clear()
            part = event.part
            if isinstance(part, ThinkingPart):
                # index 是单次模型请求内的编号，工具调用后的新思考块使用新 ID。
                self.reasoning.pop(event.index, None)
                yield from self._thought(event.index, part.content)
            elif isinstance(part, TextPart):
                if self.streaming_text:
                    separator = "" if event.previous_part_kind == "text" else "\n\n"
                    delta_text = separator + part.content
                    self.answer = (self.answer or "") + delta_text
                    yield ItemDelta(item_id=self.answer_id, text=delta_text)
                else:
                    self.streaming_text = True
                    yield self._draft(part.content)
            elif isinstance(part, ToolCallPart):
                self.calls[event.index] = part
                yield from self._structured(part, start=True)
        elif isinstance(event, PartDeltaEvent):
            delta = event.delta
            if isinstance(delta, ThinkingPartDelta):
                yield from self._thought(event.index, delta.content_delta or "")
            elif isinstance(delta, TextPartDelta) and delta.content_delta:
                self.answer = (self.answer or "") + delta.content_delta
                yield ItemDelta(item_id=self.answer_id, text=delta.content_delta)
            elif isinstance(delta, ToolCallPartDelta) and (old := self.calls.get(event.index)):
                updated = delta.apply(old)
                if isinstance(updated, ToolCallPart):
                    self.calls[event.index] = updated
                    yield from self._structured(updated, start=old.tool_name != updated.tool_name)
        elif isinstance(event, PartEndEvent):
            if isinstance(event.part, ThinkingPart):
                yield from self._thought(event.index, event.part.content, end=True)
                self.reasoning.pop(event.index, None)
        elif isinstance(event, FunctionToolCallEvent) and event.args_valid:
            if self.answer:
                yield self._draft("")
            tool = ToolCallItem(
                id=uuid4(),
                tool_call_id=event.tool_call_id,
                name=event.part.tool_name,
                arguments=event.part.args_as_dict(),
                status="running",
            )
            self.running_tools[event.tool_call_id] = tool
            yield QAItemUpdated(item=tool)
        elif isinstance(event, FunctionToolResultEvent):
            finished = self.running_tools.pop(event.tool_call_id, None)
            if finished is not None:
                ok = event.part.outcome == "success"
                yield QAItemUpdated(
                    item=finished.model_copy(
                        update={
                            "status": "completed" if ok else "failed",
                            # 与模型的文本工具返回使用同一序列化，避免 JSON 字符串被再次编码。
                            "result_text": event.part.model_response_str(),
                            "error": None
                            if ok
                            else AgentError(code="TOOL_FAILED", message="工具执行失败"),
                        }
                    )
                )
        elif isinstance(event, OutputToolResultEvent) and event.part.retry:
            yield self._draft("")

    def fail_tools(self, error: AgentError) -> Iterator[QAItemUpdated]:
        # 执行异常可直接结束 Agent，此时框架不会再发送工具返回事件。
        for tool in self.running_tools.values():
            yield QAItemUpdated(item=tool.model_copy(update={"status": "failed", "error": error}))
        self.running_tools.clear()
