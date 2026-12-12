import logging
from collections.abc import AsyncGenerator
from contextlib import aclosing
from uuid import UUID

from anyio import CancelScope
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
from pydantic_ai.ui.vercel_ai.response_types import DoneChunk, ErrorChunk
from starlette.types import Send

from museum.modules.qa.contracts import RunError
from museum.modules.qa.history import INTERRUPTED, MODEL_TIMEOUT, QuestionHistory, StartedQuestion
from museum.modules.qa.service import Evidence, QuestionService
from museum.shared.http.contracts import AppError

UNAVAILABLE = RunError(code="QA_UNAVAILABLE", message="暂时无法生成回答，请重试")


def public_error(exc: Exception) -> RunError:
    if isinstance(exc, RunTimedOut):
        return RunError(code="QA_TIMEOUT", message="问答超时，请稍后重试")
    if isinstance(exc, AppError):
        return RunError(code=exc.code, message=exc.message)
    return UNAVAILABLE


class QuestionResponse(StreamingResponse):
    """模型事件与编码由 Pydantic AI 负责。先提交运行终态，再把结束信号发给浏览器。"""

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
        self.error = UNAVAILABLE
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
    ) -> None:
        assert self.start.history is not None
        # 输入中的提问已写入。conversation 保留裁剪前的所有消息，new_messages() 只有当前窗口。
        added = conversation.messages[len(self.start.history) :] if conversation else []
        if not added and status == "running":
            return
        saved = await self.history.save(self.owner, self.start, added, status, error)
        self.finished = status != "running" or not saved
        if not saved and status in ("running", "completed"):
            raise RunCancelled("运行已结束")

    async def run_agent(self) -> AsyncGenerator[NativeEvent]:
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
                            await self.save(event.result.conversation, "completed")
                        elif isinstance(event, PartStartEvent) and event.previous_part_kind is None:
                            # 下一步模型开始响应时，前一步的工具调用与返回均已进入原生历史。
                            await self.save(captured.conversation, "running")
                        yield event
            except Exception as exc:
                if isinstance(exc, RunCancelled) and not isinstance(exc, RunTimedOut):
                    if not self.finished:
                        await self.save(captured.conversation, "stopped")
                    raise
                self.error = public_error(exc)
                logging.getLogger(__name__).warning(
                    "问答未完成",
                    extra={
                        "run_id": str(self.start.run_id),
                        "code": self.error.code,
                        "error_type": type(exc).__name__,
                    },
                )
                await self.save(captured.conversation, "failed", self.error)
                raise
            finally:
                if not self.finished:
                    with CancelScope(shield=True):
                        await self.interrupt(captured.conversation)

    async def interrupt(self, conversation: Conversation | None) -> None:
        if self.token.cancelled:
            await self.save(conversation, "stopped")
        else:
            await self.save(conversation, "interrupted", INTERRUPTED)

    async def encode(self) -> AsyncGenerator[str]:
        if self.start.history is None:
            # 重发不再启动模型，客户端收到会话标识后重新读取历史。
            yield self.stream.encode_event(DoneChunk())
            return
        async with aclosing(self.run_agent()) as events:
            async for chunk in self.stream.transform_stream(events):
                # SDK 默认将异常正文放入 errorText，模型供应商和数据库的内部错误不能发给浏览器。
                if isinstance(chunk, ErrorChunk):
                    chunk = ErrorChunk(error_text=self.error.message)
                yield self.stream.encode_event(chunk)

    async def stream_response(self, send: Send) -> None:
        if self.start.history is not None:
            self.history.active[self.start.run_id] = self.token
        try:
            await super().stream_response(send)
        finally:
            if self.start.history is not None:
                self.history.active.pop(self.start.run_id, None)
                with CancelScope(shield=True):
                    await self.frames.aclose()
                    # 连接可能在发送 HTTP 响应头或 SDK 的 start 帧时断开，此时模型还没启动。
                    if not self.finished:
                        await self.interrupt(None)
