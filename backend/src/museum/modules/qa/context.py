import re
from collections.abc import Sequence

from pydantic_ai.messages import (
    ModelMessage,
    ModelRequest,
    ModelResponse,
    TextPart,
    ToolReturnPart,
    UserPromptPart,
)
from pydantic_ai.ui.vercel_ai import VercelAIAdapter
from pydantic_ai.ui.vercel_ai.request_types import TextUIPart, UIMessagePart

from museum.modules.qa.contracts import HistoryMessage, RunMetadata
from museum.modules.qa.models import Run

SOURCE_LINK = re.compile(r"\[[^\[\]\n]*\]\(#source-([^()\s]*)\)")


def question_text(prompt: ModelMessage) -> str:
    part = prompt.parts[0]
    if not isinstance(part, UserPromptPart) or not isinstance(part.content, str):
        raise ValueError("运行缺少用户问题")
    return part.content


def answer_text(messages: Sequence[ModelMessage]) -> str:
    last = messages[-1]
    return last.text or "" if isinstance(last, ModelResponse) else ""


def ui_messages(
    run: Run, messages: Sequence[ModelMessage], chunks: list[dict[str, object]] | None = None
) -> list[HistoryMessage]:
    # 一次检索可能有多次模型响应。只展示真实提问与通过引用校验的最终正文，
    # 不能把框架的 RetryFeedbackPart 当作用户在聊天里发过的消息。
    meta = RunMetadata.model_validate(run, from_attributes=True)
    parts: list[UIMessagePart] = [
        part
        for message in VercelAIAdapter.dump_messages(messages, sdk_version=7)
        if message.role == "assistant"
        for part in message.parts
        if part.type in ("reasoning", "tool-search_segments")
    ]
    if run.status == "completed":
        parts.append(TextUIPart(text=answer_text(messages), state="done"))
    return [
        HistoryMessage(
            id=f"user-{run.id}",
            role="user",
            metadata=meta,
            parts=[TextUIPart(text=question_text(messages[0]), state="done")],
        ),
        HistoryMessage(
            id=str(run.id), role="assistant", metadata=meta, parts=parts, streamChunks=chunks
        ),
    ]


def expand_sources(answer: str, messages: Sequence[ModelMessage]) -> str:
    sources: dict[str, str] = {}
    for message in messages:
        for part in message.parts:
            if not (
                isinstance(part, ToolReturnPart)
                and part.tool_name == "search_segments"
                and part.outcome == "success"
                and isinstance(part.content, list)
            ):
                continue
            for hit in part.content:
                if isinstance(hit, dict) and "source" in hit:
                    sources[str(hit["source"])] = (
                        f"《{hit.get('filename', '')}》"
                        f"{hit.get('start_ms')}–{hit.get('end_ms')} 毫秒，"
                        + str(hit.get("summary", ""))[:250]
                    )
    return SOURCE_LINK.sub(lambda match: sources.get(match[1], "历史片段"), answer)


def message_history(runs: Sequence[list[ModelMessage]]) -> list[ModelMessage]:
    # 旧引用只对原运行有效。上下文按预算选取问答并展开引用，原始消息保持不变。
    pairs: list[tuple[ModelRequest, ModelResponse]] = []
    remaining = 16_000
    for messages in reversed(runs):
        question = question_text(messages[0])
        answer = expand_sources(answer_text(messages), messages)
        if not answer:
            continue
        available = remaining - len(question)
        if available <= 0:
            break
        answer = answer[:available]
        pairs.append(
            (
                ModelRequest.user_text_prompt(question),
                ModelResponse(parts=[TextPart(content=answer)]),
            )
        )
        remaining -= len(question) + len(answer)
    return [message for pair in reversed(pairs) for message in pair]
