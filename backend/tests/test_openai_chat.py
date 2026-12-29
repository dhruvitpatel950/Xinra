"""Run the real Pydantic AI and OpenAI code against fake HTTP answers. No request leaves the machine."""

import asyncio
import json

import httpx2
import pytest
from pydantic import SecretStr
from pydantic_ai import Agent
from pydantic_ai.messages import PartDeltaEvent, PartStartEvent, TextPart, TextPartDelta

from app.adapters import openai_chat
from app.adapters.openai_chat import ModelError
from app.core.config import settings
from fake_model import HEADERS, delta, finished, item_events, sse, use_http


def ask(monkeypatch, events=(), status=200, error=None):
    """Return the text pieces, the ModelError code or None, and the request bodies."""
    seen = []

    def respond(request):
        seen.append(json.loads(request.content))
        if status != 200:
            return httpx2.Response(status, json={"error": error or {"message": "secret"}})
        return httpx2.Response(200, content=sse(*events), headers=HEADERS)

    async def run():
        pieces = []
        try:
            async with openai_chat.open_model() as model:
                async with Agent(model, instructions="Be Athena").run_stream_events("Hi") as stream:
                    async for event in stream:
                        match event:
                            case (
                                PartStartEvent(part=TextPart(content=text))
                                | PartDeltaEvent(delta=TextPartDelta(content_delta=text))
                            ):
                                pieces.append(text)
        except ModelError as model_error:
            return pieces, model_error.code
        return pieces, None

    use_http(monkeypatch, respond)
    return *asyncio.run(run()), seen


def test_sends_the_settings_of_athena(monkeypatch):
    pieces, code, [request] = ask(monkeypatch, [delta("Hel"), delta("lo"), finished()])

    assert (pieces, code) == (["Hel", "lo"], None)
    assert request["instructions"] == "Be Athena"
    assert request["reasoning"]["effort"] == "low"
    assert request["max_output_tokens"] == 8000
    assert request["service_tier"] == "default"
    assert request["store"] is False


@pytest.mark.parametrize("model", ["gpt-6-luna", "zai-org/GLM-5.3-Flash"])
def test_sends_the_reasoning_back_with_the_tool_results(monkeypatch, model):
    monkeypatch.setattr(settings, "chat_model", model)
    monkeypatch.setattr(settings, "together_api_key", SecretStr("test"))
    reasoning = {"type": "reasoning", "encrypted_content": "x"}
    call = {"type": "function_call", "call_id": "c", "name": "unknown", "arguments": "{}"}
    answers = [[*item_events(1, reasoning), *item_events(2, call), finished()], [delta("Hi"), finished()]]
    seen = []

    def respond(request):
        seen.append(json.loads(request.content))
        return httpx2.Response(200, content=sse(*answers[len(seen) - 1]), headers=HEADERS)

    async def run():
        async with openai_chat.open_model() as open_model:
            await Agent(open_model).run("Hi", event_stream_handler=ignore)

    async def ignore(context, events):
        async for _ in events:
            pass

    use_http(monkeypatch, respond)
    asyncio.run(run())

    assert seen[0]["include"] == ["reasoning.encrypted_content"]
    assert [item.get("encrypted_content") for item in seen[1]["input"]] == [None, "x", None, None]


@pytest.mark.parametrize(
    ("last_event", "expected"),
    [
        ([], "incomplete"),
        ([finished("in_progress")], "incomplete"),
        ([finished("incomplete")], "incomplete"),
        ([finished("failed")], "unavailable"),
        ([{"type": "error", "message": "x", "code": "server_error", "param": None}], "unavailable"),
    ],
)
def test_unfinished_answer_is_an_error(monkeypatch, last_event, expected):
    pieces, code, requests = ask(monkeypatch, [delta("Hel"), *last_event])

    assert (pieces, code, len(requests)) == (["Hel"], expected, 1)


def test_shows_why_the_model_refused(monkeypatch):
    place = {"item_id": "m1", "output_index": 0, "content_index": 0}
    refusal = {"type": "response.refusal.done", "refusal": "I cannot help.", **place}

    assert ask(monkeypatch, [refusal, finished()])[1] == "refused"


@pytest.mark.parametrize(
    ("status", "error", "expected"),
    [
        (401, None, "invalid_key"),
        (429, None, "rate_limit"),
        (429, {"message": "x", "code": "insufficient_quota"}, "no_credit"),
        (429, {"message": "x", "code": "credit_balance_exhausted"}, "no_credit"),
        (429, {"message": "x", "code": "project_spend_limit_exceeded"}, "no_credit"),
        (429, {"message": "x", "code": "rate_limit_exceeded"}, "rate_limit"),
        (402, None, "no_credit"),
        (404, None, "rejected"),
        (500, None, "unavailable"),
    ],
)
def test_explains_openai_errors(monkeypatch, status, error, expected, caplog):
    _, code, _ = ask(monkeypatch, status=status, error=error)

    assert code == expected
    assert "secret" not in caplog.text


@pytest.mark.parametrize(
    ("model", "key", "host"),
    [
        ("gpt-6-luna", "openai-key", "api.openai.com"),
        ("zai-org/GLM-5.3-Flash", "together-key", "api.together.ai"),
    ],
)
def test_each_key_goes_only_to_its_own_provider(monkeypatch, model, key, host):
    monkeypatch.setattr(settings, "chat_model", model)
    monkeypatch.setattr(settings, "together_base_url", "https://api.together.ai/v1")
    seen = []

    def respond(request):
        seen.append((request.url.host, request.headers["authorization"]))
        return httpx2.Response(401, json={"error": {"message": "x"}})

    async def run():
        async with openai_chat.open_model() as open_model:
            async with Agent(open_model).run_stream_events("Hi") as events:
                async for _ in events:
                    pass

    use_http(monkeypatch, respond)
    monkeypatch.setattr(settings, "openai_api_key", SecretStr("openai-key"))
    monkeypatch.setattr(settings, "together_api_key", SecretStr("together-key"))
    with pytest.raises(ModelError):
        asyncio.run(run())

    assert seen == [(host, f"Bearer {key}")]
