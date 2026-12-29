"""A fake provider. The real Pydantic AI and OpenAI code runs, but no request leaves the machine."""

import json

import httpx2
from openai import AsyncOpenAI, DefaultAsyncHttpxClient
from pydantic import SecretStr

from app.adapters import openai_chat
from app.adapters.openai_chat import TokenUsage
from app.core.config import settings

HEADERS = {"content-type": "text/event-stream"}


def sse(*events):
    lines = (f"event: {e['type']}\ndata: {json.dumps({'sequence_number': 0} | e)}\n\n" for e in events)
    return "".join(lines).encode()


def finished(status="completed", usage=None):
    response = {"id": "r", "object": "response", "created_at": 1, "model": "m", "status": status, "output": []}
    if usage:
        details = {"cached_tokens": usage.cached_tokens, "cache_write_tokens": usage.cache_write_tokens}
        response["usage"] = {
            "input_tokens": usage.input_tokens,
            "input_tokens_details": details,
            "output_tokens": usage.output_tokens,
            "output_tokens_details": {"reasoning_tokens": 0},
            "total_tokens": usage.input_tokens + usage.output_tokens,
        }
    return {"type": f"response.{status}", "response": response}


def delta(text):
    place = {"item_id": "m1", "output_index": 0, "content_index": 0}
    return {"type": "response.output_text.delta", "delta": text, "logprobs": [], **place}


def item_events(number, item):
    item = {"id": f"i{number}", "summary": []} | item if item["type"] == "reasoning" else {"id": f"i{number}"} | item
    place = {"output_index": number, "item": item}
    return [{"type": f"response.output_item.{step}", **place} for step in ("added", "done")]


class Answer(httpx2.AsyncByteStream):
    def __init__(self, parts):
        self.parts = parts

    async def __aiter__(self):
        usage = None
        try:
            async for part in self.parts:
                if isinstance(part, TokenUsage):
                    usage = part
                elif isinstance(part, str):
                    yield sse(delta(part))
                else:
                    for number, item in enumerate(part, 1):
                        yield sse(*item_events(number, item))
        except openai_chat.ModelError:
            yield sse(finished("in_progress", usage))
            raise
        yield sse(finished(usage=usage))


def use_model(monkeypatch, stream_reply):
    """stream_reply gets the instructions, the input, and the other parts of each request.

    It yields text, a TokenUsage, or a list of output items such as tool calls.
    """

    def respond(request):
        body = json.loads(request.content)
        parts = stream_reply(body.pop("instructions"), body.pop("input"), **body)
        return httpx2.Response(200, stream=Answer(parts), headers=HEADERS)

    use_http(monkeypatch, respond)


def use_http(monkeypatch, respond):
    def client(**options):
        http = DefaultAsyncHttpxClient(transport=httpx2.MockTransport(respond))
        return AsyncOpenAI(**options, http_client=http, max_retries=0)

    monkeypatch.setattr(settings, "openai_api_key", SecretStr("test"))
    monkeypatch.setattr(openai_chat, "AsyncOpenAI", client)
