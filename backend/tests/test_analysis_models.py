from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from unittest.mock import Mock

import httpx2
import pytest
from pydantic_ai.providers.alibaba import AlibabaProvider

from museum.modules.analysis.bailian import BailianAnalysis, ModelError

pytestmark = pytest.mark.anyio


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"


@asynccontextmanager
async def provider_response(
    response: httpx2.Response,
) -> AsyncIterator[tuple[BailianAnalysis, Mock]]:
    send = Mock(return_value=response)
    async with httpx2.AsyncClient(transport=httpx2.MockTransport(send)) as client:
        provider = AlibabaProvider(
            api_key="test", base_url="https://test.invalid", http_client=client
        )
        yield BailianAnalysis(provider), send


def completion(text: str | None, reason: str = "stop") -> httpx2.Response:
    return httpx2.Response(
        200,
        json={
            "id": "test",
            "model": "test",
            "object": "chat.completion",
            "created": 1,
            "choices": [
                {
                    "index": 0,
                    "finish_reason": reason,
                    "message": {"role": "assistant", "content": text},
                }
            ],
        },
    )


@pytest.mark.parametrize(
    ("status", "retryable"), [(401, False), (408, True), (429, True), (503, True)]
)
async def test_asr_preserves_worker_retry_policy(status, retryable):
    async with provider_response(httpx2.Response(status, json={"error": "private detail"})) as (
        models,
        send,
    ):
        with pytest.raises(ModelError) as error:
            await models.transcribe(b"wav")
        assert error.value.retryable is retryable
        assert str(error.value) == f"百炼接口返回 HTTP {status}"
        send.assert_called_once()


async def test_speechless_audio_can_return_an_empty_transcript():
    async with provider_response(completion("")) as (models, _):
        assert await models.transcribe(b"wav") == ""


@pytest.mark.parametrize(("text", "reason"), [(None, "stop"), ("截断", "length")])
async def test_incomplete_transcription_is_retryable(text, reason):
    async with provider_response(completion(text, reason)) as (models, _):
        with pytest.raises(ModelError, match="不完整") as error:
            await models.transcribe(b"wav")
        assert error.value.retryable


@pytest.mark.parametrize(("status", "retryable"), [(400, False), (429, True)])
async def test_catalogue_keeps_http_status_and_leaves_retries_to_worker(status, retryable):
    async with provider_response(httpx2.Response(status, json={"error": "private detail"})) as (
        models,
        send,
    ):
        with pytest.raises(ModelError) as error:
            await models.caption([b"jpeg"], "转写")
        assert error.value.retryable is retryable
        assert str(error.value) == f"百炼接口返回 HTTP {status}"
        send.assert_called_once()


@pytest.mark.parametrize(
    ("text", "reason"),
    [
        ('{"summary":"摘要","category":"其他","tags":[]}', "length"),
        ('{"summary":"摘要","category":"不存在的分类","tags":[]}', "stop"),
    ],
)
async def test_invalid_catalogue_is_not_saved_or_retried_by_the_agent(text, reason):
    async with provider_response(completion(text, reason)) as (models, send):
        with pytest.raises(ModelError) as error:
            await models.caption([b"jpeg"], "转写")
        assert error.value.retryable
        send.assert_called_once()
