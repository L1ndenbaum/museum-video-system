from collections.abc import Iterator

from pydantic_ai import AgentRunResultEvent
from pydantic_ai.messages import (
    AgentStreamEvent,
    FunctionToolCallEvent,
    FunctionToolResultEvent,
    PartDeltaEvent,
    PartEndEvent,
    PartStartEvent,
    TextPart,
    TextPartDelta,
    ThinkingPart,
    ThinkingPartDelta,
)
from uuid6 import uuid7

from museum.shared.agent.base import AgentError
from museum.shared.agent.events import AgentEvent, ItemDelta, ItemUpdated
from museum.shared.agent.items import AgentMessageItem, AgentReasoningItem, ToolCallItem


class PydanticAIProjector:
    """将文本输出 Agent 的运行事件投影为共享 Item。每次运行使用独立实例。"""

    def __init__(self) -> None:
        self.running_tools: dict[str, ToolCallItem] = {}
        self.answer_id = uuid7()
        self.reasoning: dict[int, AgentReasoningItem] = {}
        self.streaming_text = False

    def _draft(self, text: str) -> ItemUpdated:
        return ItemUpdated(item=AgentMessageItem(id=self.answer_id, status="draft", text=text))

    def _thought(self, index: int, text: str, *, end: bool = False) -> Iterator[AgentEvent]:
        if not text:
            return
        item = self.reasoning.get(index)
        if end or item is None:
            item = AgentReasoningItem(
                id=item.id if item else uuid7(),
                text=text,
                status="completed" if end else "draft",
            )
            self.reasoning[index] = item
            yield ItemUpdated(item=item)
        else:
            yield ItemDelta(item_id=item.id, text=text)

    def project(self, event: AgentStreamEvent | AgentRunResultEvent[str]) -> Iterator[AgentEvent]:
        if isinstance(event, AgentRunResultEvent):
            yield ItemUpdated(
                item=AgentMessageItem(
                    id=self.answer_id, status="completed", text=event.result.output
                )
            )
        elif isinstance(event, PartStartEvent):
            # 工具或校验重试会开始新的模型响应，先撤下上一轮的临时正文。
            if event.previous_part_kind is None and self.streaming_text:
                self.streaming_text = False
                yield self._draft("")
            part = event.part
            if isinstance(part, ThinkingPart):
                # index 是单次模型请求内的编号，工具调用后的新思考块使用新 ID。
                self.reasoning.pop(event.index, None)
                yield from self._thought(event.index, part.content)
            elif isinstance(part, TextPart):
                if self.streaming_text:
                    separator = "" if event.previous_part_kind == "text" else "\n\n"
                    delta_text = separator + part.content
                    yield ItemDelta(item_id=self.answer_id, text=delta_text)
                else:
                    self.streaming_text = True
                    yield self._draft(part.content)
        elif isinstance(event, PartDeltaEvent):
            delta = event.delta
            if isinstance(delta, ThinkingPartDelta):
                yield from self._thought(event.index, delta.content_delta or "")
            elif isinstance(delta, TextPartDelta) and delta.content_delta:
                yield ItemDelta(item_id=self.answer_id, text=delta.content_delta)
        elif isinstance(event, PartEndEvent):
            if isinstance(event.part, ThinkingPart):
                yield from self._thought(event.index, event.part.content, end=True)
                self.reasoning.pop(event.index, None)
        elif isinstance(event, FunctionToolCallEvent) and event.args_valid:
            if self.streaming_text:
                self.streaming_text = False
                yield self._draft("")
            tool = ToolCallItem(
                id=uuid7(),
                tool_call_id=event.tool_call_id,
                name=event.part.tool_name,
                arguments=event.part.args_as_dict(),
                status="running",
            )
            self.running_tools[event.tool_call_id] = tool
            yield ItemUpdated(item=tool)
        elif isinstance(event, FunctionToolResultEvent):
            finished = self.running_tools.pop(event.tool_call_id, None)
            if finished is not None:
                ok = event.part.outcome == "success"
                yield ItemUpdated(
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

    def fail_tools(self, error: AgentError) -> Iterator[ItemUpdated]:
        # 执行异常可直接结束 Agent，此时框架不会再发送工具返回事件。
        for tool in self.running_tools.values():
            yield ItemUpdated(item=tool.model_copy(update={"status": "failed", "error": error}))
        self.running_tools.clear()
