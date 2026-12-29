import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass

import openai
import pydantic_ai
from openai import AsyncOpenAI
from pydantic_ai.exceptions import ModelAPIError
from pydantic_ai.models import StreamedResponse
from pydantic_ai.models.openai import OpenAIResponsesModel, OpenAIResponsesModelSettings
from pydantic_ai.profiles.openai import OpenAIModelProfile
from pydantic_ai.providers.openai import OpenAIProvider

from app.core.config import settings

logger = logging.getLogger(__name__)

# The start banner of Pydantic AI also asks the internet for new versions.
pydantic_ai.BANNER_ENABLED = False

SETTINGS = OpenAIResponsesModelSettings(
    openai_reasoning_effort="low",
    openai_reasoning_context="auto",
    # Reasoning tokens count too, so this is larger than the longest visible answer.
    max_tokens=8000,
    # Standard prices. The default, "auto", can use a more expensive tier.
    openai_service_tier="default",
    openai_store=False,
)
# The provider saves nothing, so its reasoning must come back with the tool results.
# Pydantic AI does not know that Together AI supports this too.
PROFILE = OpenAIModelProfile(openai_supports_encrypted_reasoning_content=True)

# The provider rejects these requests before the model runs, so they cost nothing.
NOT_CHARGED = {"no_key", "invalid_key", "no_credit", "rate_limit", "rejected"}

# OpenAI sends these with status 429, the same as a normal rate limit. Waiting does not help.
BILLING_CODES = {
    "insufficient_quota",
    "billing_not_active",
    "credit_balance_exhausted",
    "api_key_spend_limit_exceeded",
    "project_spend_limit_exceeded",
    "organization_spend_limit_exceeded",
    "organization_usage_limit_exceeded",
}


@dataclass
class TokenUsage:
    input_tokens: int  # includes the cached and cache-write tokens
    cached_tokens: int
    cache_write_tokens: int
    output_tokens: int


class ModelError(Exception):
    def __init__(self, code: str, message: str, retryable: bool) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.retryable = retryable


def on_together(model: str) -> bool:
    """Together AI names look like "company/model". OpenAI names have no slash."""
    return "/" in model


def _explain(error: openai.APIError, provider: str, key_name: str) -> ModelError:
    if isinstance(error, openai.AuthenticationError):
        return ModelError(
            "invalid_key", f"{provider} rejected the API key. Check {key_name} in .env.", False
        )
    # Together AI uses status 402.
    if error.code in BILLING_CODES or getattr(error, "status_code", None) == 402:
        return ModelError(
            "no_credit",
            f"Your {provider} account has no credit left or reached a limit. Check its billing page.",
            False,
        )
    if isinstance(error, openai.RateLimitError):
        return ModelError("rate_limit", f"{provider} is limiting requests. Wait, then try again.", True)
    if isinstance(error, openai.APIStatusError) and error.status_code < 500:
        return ModelError(
            "rejected", f"{provider} rejected the request. Check CHAT_MODEL in .env.", False
        )
    return ModelError("unavailable", f"{provider} is not available. Try again.", True)


class ChatModel(OpenAIResponsesModel):
    """The chat model for Pydantic AI. Raise ModelError if a response is not complete."""

    @asynccontextmanager
    async def request_stream(self, *args, **kwargs) -> AsyncIterator[StreamedResponse]:
        provider, key_name = provider_of(self.model_name)
        try:
            async with super().request_stream(*args, **kwargs) as response:
                yield response
        except ModelAPIError as error:
            cause = error.__cause__
            # Do not log the error text, because it can contain the message or part of the key.
            logger.warning(
                "chat failed error=%s code=%s request_id=%s",
                type(cause or error).__name__,
                getattr(cause, "code", None),
                getattr(cause, "request_id", None),
            )
            if isinstance(cause, openai.APIError):
                raise _explain(cause, provider, key_name) from None
            raise ModelError("unavailable", f"{provider} could not answer. Try again.", True) from None

        usage = response.usage
        logger.info(
            "chat model=%s input_tokens=%d output_tokens=%d",
            response.model_name,
            usage.input_tokens,
            usage.output_tokens,
        )
        details = response.provider_details or {}
        if refusal := details.get("refusal"):
            raise ModelError("refused", refusal, False)
        if details.get("finish_reason") == "failed":
            raise ModelError("unavailable", f"{provider} could not answer. Try again.", True)
        if details.get("finish_reason") != "completed":
            raise ModelError("incomplete", "The answer stopped before the end.", True)


def provider_of(model: str) -> tuple[str, str]:
    if on_together(model):
        return "Together AI", "TOGETHER_API_KEY"
    return "OpenAI", "OPENAI_API_KEY"


@asynccontextmanager
async def open_model() -> AsyncIterator[ChatModel]:
    """Connect to the provider of the chat model."""
    model = settings.chat_model
    if on_together(model):
        secret, base_url = settings.together_api_key, settings.together_base_url
    else:
        secret, base_url = settings.openai_api_key, None
    api_key = secret.get_secret_value()
    if not api_key:
        key_name = provider_of(model)[1]
        raise ModelError("no_key", f"No API key is set. Add {key_name} to .env.", False)
    async with AsyncOpenAI(api_key=api_key, base_url=base_url) as client:
        yield ChatModel(
            model, provider=OpenAIProvider(openai_client=client), profile=PROFILE, settings=SETTINGS
        )
