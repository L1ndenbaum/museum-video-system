import json
import re

from pydantic_ai.messages import ModelMessage, ModelRequest, ModelResponse, TextPart, UserPromptPart

from museum.shared.agent.items import AgentMessageItem, ToolCallItem, UserMessageItem
from museum.shared.agent.turn import Turn

SOURCE_LINK = re.compile(r"\[[^\[\]\n]*\]\(#source-([^()\s]*)\)")


def prior_sources(turn: Turn) -> dict[str, str]:
    sources: dict[str, str] = {}
    for item in turn.items:
        if not (
            isinstance(item, ToolCallItem)
            and item.name == "search_segments"
            and item.status == "completed"
            and item.result_text
        ):
            continue
        hits = json.loads(item.result_text)
        if isinstance(hits, list):
            for hit in hits:
                if isinstance(hit, dict) and "source" in hit:
                    sources[str(hit["source"])] = (
                        f"《{hit.get('filename', '')}》"
                        f"{hit.get('start_ms')}–{hit.get('end_ms')} 毫秒，"
                        + str(hit.get("summary", ""))[:250]
                    )
    return sources


def expand_sources(answer: str, turn: Turn) -> str:
    sources = prior_sources(turn)
    return SOURCE_LINK.sub(lambda match: sources.get(match[1], "历史片段"), answer)


def message_history(turns: list[Turn]) -> list[ModelMessage]:
    # 历史链接只对原轮次有效。展开已引用的证据，让追问能指代它并保留新一轮独立编号。
    pairs: list[tuple[ModelRequest, ModelResponse]] = []
    remaining = 16_000
    for turn in reversed(turns):
        question = next((i.text for i in turn.items if isinstance(i, UserMessageItem)), "")
        answer = next(
            (
                i.text
                for i in turn.items
                if isinstance(i, AgentMessageItem) and i.status == "completed"
            ),
            "",
        )
        if not question or not answer:
            continue
        answer = expand_sources(answer, turn)
        available = remaining - len(question)
        if available <= 0:
            break
        answer = answer[:available]
        pairs.append(
            (
                ModelRequest(parts=[UserPromptPart(content=question)]),
                ModelResponse(parts=[TextPart(content=answer)]),
            )
        )
        remaining -= len(question) + len(answer)
    return [message for pair in reversed(pairs) for message in pair]
