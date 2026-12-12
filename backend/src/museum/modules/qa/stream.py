import asyncio
import logging
from collections.abc import AsyncGenerator
from contextlib import aclosing, suppress
from uuid import UUID

from anyio import CancelScope, EndOfStream, create_memory_object_stream, current_time, move_on_after
from anyio.streams.memory import MemoryObjectReceiveStream, MemoryObjectSendStream
from fastapi.responses import StreamingResponse
from pydantic_ai import (
    AgentRunResultEvent,
    CancellationToken,
    Conversation,
    RunCancelled,
    capture_run_conversation,
)
from pydantic_ai.exceptions import RunTimedOut
from pydantic_ai.messages import PartStartEvent
from pydantic_ai.ui import NativeEvent
from pydantic_ai.ui.vercel_ai import VercelAIEventStream
from pydantic_ai.ui.vercel_ai.response_types import (
    AbortChunk,
    BaseChunk,
    DoneChunk,
    ErrorChunk,
    FinishChunk,
    FinishStepChunk,
    ReasoningDeltaChunk,
    TextDeltaChunk,
    ToolInputDeltaChunk,
)
from starlette.types import Send

from museum.modules.qa.contracts import RunError
from museum.modules.qa.history import INTERRUPTED, MODEL_TIMEOUT, QuestionHistory, StartedQuestion
from museum.modules.qa.service import Evidence, QuestionService
from museum.shared.http.contracts import AppError

UNAVAILABLE = RunError(code="QA_UNAVAILABLE", message="暂时无法生成回答，请重试")
MAX_DELAY = 0.1
MAX_BYTES = 4096
type StreamItem = BaseChunk | Conversation


def public_error(exc: Exception) -> RunError:
    if isinstance(exc, RunTimedOut):
        return RunError(code="QA_TIMEOUT", message="问答超时，请稍后重试")
    if isinstance(exc, AppError):
        return RunError(code=exc.code, message=exc.message)
    return UNAVAILABLE


async def batches(
    source: MemoryObjectReceiveStream[StreamItem],
) -> AsyncGenerator[list[BaseChunk] | Conversation]:
    """只有增量可以等待。计时从首条增量开始，供应商停顿时也要按时发出。"""
    pending: list[BaseChunk] = []
    size = 0
    deadline = 0.0
    while True:
        try:
            if pending:
                # 只取消通道读取，不能用超时取消模型的 anext()。
                with move_on_after(max(0, deadline - current_time())) as timer:
                    item = await source.receive()
                if timer.cancelled_caught:
                    yield pending
                    pending = []
                    continue
            else:
                item = await source.receive()
        except EndOfStream:
            if pending:
                yield pending
            return
        if isinstance(item, Conversation | AbortChunk | ErrorChunk | FinishChunk):
            if pending:
                yield pending
                pending = []
            yield item if isinstance(item, Conversation) else [item]
            continue
        if not pending:
            deadline = current_time() + MAX_DELAY
            size = 0
        pending.append(item)
        if isinstance(item, TextDeltaChunk | ReasoningDeltaChunk | ToolInputDeltaChunk):
            delta = item.input_text_delta if isinstance(item, ToolInputDeltaChunk) else item.delta
            size += len(delta.encode("utf-8"))
            if size < MAX_BYTES and current_time() < deadline:
                continue
        yield pending
        pending = []


class QuestionResponse(StreamingResponse):
    """使用无缓冲通道隔离 SDK 迭代和批量写入。只有提交成功的内容可以交给 ASGI。"""

    def __init__(
        self,
        owner: UUID,
        start: StartedQuestion,
        history: QuestionHistory,
        service: QuestionService,
    ) -> None:
        self.owner = owner
        self.start = start
        self.history = history
        self.service = service
        self.token = CancellationToken()
        self.finished = False
        self.conversation: Conversation | None = None
        self.error: RunError | None = None
        self.stream: VercelAIEventStream[Evidence, str] = VercelAIEventStream(
            sdk_version=7, server_message_id=str(start.run_id)
        )
        self.frames = self.encode()
        super().__init__(
            self.frames,
            media_type=self.stream.content_type,
            headers={
                **(self.stream.response_headers or {}),
                "Cache-Control": "no-store",
                "X-Session-Id": str(start.session_id),
            },
        )

    async def save(
        self, conversation: Conversation | None, status: str, error: RunError | None = None
    ) -> bool:
        assert self.start.history is not None
        # 输入中的提问已写入。conversation 保留裁剪前的所有消息，new_messages() 只有当前窗口。
        added = conversation.messages[len(self.start.history) :] if conversation else []
        if not added and status == "running":
            return True
        with CancelScope(shield=True):
            saved = await self.history.save(self.owner, self.start, added, status, error)
        self.finished = status != "running" or not saved
        return saved

    async def run_agent(
        self, output: MemoryObjectSendStream[StreamItem]
    ) -> AsyncGenerator[NativeEvent]:
        with capture_run_conversation() as captured:
            try:
                async with self.service.agent.run_stream_events(
                    message_history=self.start.history,
                    conversation_id=str(self.start.session_id),
                    run_id=str(self.start.run_id),
                    deps=Evidence(self.service.search),
                    timeout=MODEL_TIMEOUT,
                    cancellation_token=self.token,
                ) as events:
                    async for event in events:
                        if isinstance(event, AgentRunResultEvent):
                            self.conversation = event.result.conversation
                        elif isinstance(event, PartStartEvent) and event.previous_part_kind is None:
                            if (snapshot := captured.conversation) is not None:
                                await output.send(snapshot)
                        yield event
            except Exception as exc:
                if not isinstance(exc, RunCancelled) or isinstance(exc, RunTimedOut):
                    self.error = public_error(exc)
                    logging.getLogger(__name__).warning(
                        "问答未完成",
                        extra={
                            "run_id": str(self.start.run_id),
                            "code": self.error.code,
                            "error_type": type(exc).__name__,
                        },
                    )
                raise
            finally:
                if self.conversation is None:
                    self.conversation = captured.conversation

    async def produce(self, output: MemoryObjectSendStream[StreamItem]) -> None:
        async with output, aclosing(self.run_agent(output)) as events:
            chunks = self.stream.transform_stream(events)
            # 断开可能发生在发送通道阻塞时。先关闭适配器，再退出其持有的原生流。
            assert isinstance(chunks, AsyncGenerator)
            async with aclosing(chunks):
                async for chunk in chunks:
                    # SDK 默认将异常正文放入 errorText，供应商和数据库的内部错误不能发给浏览器。
                    if isinstance(chunk, ErrorChunk):
                        self.error = self.error or UNAVAILABLE
                        chunk = ErrorChunk(error_text=self.error.message)
                    await output.send(chunk)

    async def encode(self) -> AsyncGenerator[str]:
        if self.start.history is None:
            # 重发不再启动模型，客户端收到会话标识后重新读取历史。
            yield self.stream.encode_event(DoneChunk())
            return
        output, source = create_memory_object_stream[StreamItem]()
        producer = asyncio.create_task(self.produce(output))
        seq = 0
        try:
            async for item in batches(source):
                if isinstance(item, Conversation):
                    if not await self.save(item, "running"):
                        return
                    continue
                last = item[-1]
                if self.finished:
                    # SDK 在 error/abort 后还会发送协议尾帧，不能再次提交终态或发布新内容。
                    if not isinstance(last, FinishStepChunk | FinishChunk | DoneChunk):
                        return
                elif isinstance(last, FinishChunk | ErrorChunk | AbortChunk):
                    status = "stopped" if isinstance(last, AbortChunk) else "completed"
                    if self.error is not None:
                        status = "failed"
                    if not await self.save(self.conversation, status, self.error):
                        return
                else:
                    seq += 1
                    payload = [
                        chunk.model_dump(mode="json", by_alias=True, exclude_none=True)
                        for chunk in item
                    ]
                    with CancelScope(shield=True):
                        if not await self.history.append_chunks(
                            self.owner, self.start, seq, payload
                        ):
                            return
                yield "".join(self.stream.encode_event(chunk) for chunk in item)
            await producer
        finally:
            with CancelScope(shield=True):
                producer.cancel()
                with suppress(asyncio.CancelledError):
                    await producer
                await source.aclose()

    async def stream_response(self, send: Send) -> None:
        if self.start.history is not None:
            self.history.active[self.start.run_id] = self.token
        try:
            await super().stream_response(send)
        finally:
            if self.start.history is not None:
                with CancelScope(shield=True):
                    try:
                        await self.frames.aclose()
                        if not self.finished:
                            if self.token.cancelled:
                                await self.save(self.conversation, "stopped")
                            else:
                                await self.save(self.conversation, "interrupted", INTERRUPTED)
                    finally:
                        self.history.active.pop(self.start.run_id, None)
