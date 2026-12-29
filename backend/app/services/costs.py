import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from decimal import Decimal

from pydantic_ai.messages import ModelResponse
from pydantic_ai.models import StreamedResponse
from pydantic_ai.models.wrapper import WrapperModel
from sqlalchemy.exc import SQLAlchemyError
from sqlmodel import Date, cast, delete, func, select, update

from app.adapters import database
from app.adapters.database import ModelCall
from app.adapters.openai_chat import NOT_CHARGED, ChatModel, ModelError, TokenUsage, on_together

logger = logging.getLogger(__name__)

# US dollars for 1M tokens: input, cached input, output. Standard prices, checked 25 December 2026:
# https://developers.openai.com/api/docs/pricing
# https://docs.together.ai/docs/serverless/models
PRICES = {
    "gpt-6-luna": (Decimal("0.10"), Decimal("0.01"), Decimal("0.50")),
    "gpt-6.1-terra": (Decimal("1.00"), Decimal("0.05"), Decimal("5.00")),
    "gpt-6.2-sol": (Decimal("2.00"), Decimal("0.10"), Decimal("10.00")),
    "gpt-6.3-astra": (Decimal("8.00"), Decimal("0.40"), Decimal("40.00")),
    "zai-org/GLM-5.3-Flash": (Decimal("0.15"), Decimal("0.03"), Decimal("0.50")),
    "text-embedding-3-small": (Decimal("0.02"), Decimal("0.02"), Decimal("0")),  # has no output
}
CACHE_WRITE_RATE = Decimal("1.25")  # compared with normal input, for the default 30 minutes
LONG_INPUT_TOKENS = 272_000  # above this, the full request costs more at OpenAI
LONG_INPUT_RATE = 2
LONG_OUTPUT_RATE = Decimal("1.5")
MILLION = 1_000_000


def price(model: str, usage: TokenUsage) -> tuple[Decimal | None, Decimal | None]:
    """Return the cost with caching (what the provider charges), and the cost without caching."""
    if model not in PRICES:
        logger.warning("no price for model=%s", model)
        return None, None
    input_price, cached_price, output_price = PRICES[model]
    if usage.input_tokens > LONG_INPUT_TOKENS and not on_together(model):
        input_price *= LONG_INPUT_RATE
        cached_price *= LONG_INPUT_RATE
        output_price *= LONG_OUTPUT_RATE

    output = usage.output_tokens * output_price
    normal_input = usage.input_tokens - usage.cached_tokens - usage.cache_write_tokens
    paid = (
        normal_input * input_price
        + usage.cached_tokens * cached_price
        + usage.cache_write_tokens * input_price * CACHE_WRITE_RATE
        + output
    )
    return paid / MILLION, (usage.input_tokens * input_price + output) / MILLION


async def start(user_id: int, model: str) -> int:
    call = ModelCall(user_id=user_id, model=model)
    async with database.session() as session:
        session.add(call)
        await session.commit()
    return call.id


async def finish(call_id: int, model: str, usage: TokenUsage) -> None:
    paid, full_price = price(model, usage)
    await _change(
        update(ModelCall)
        .where(ModelCall.id == call_id)
        .values(**vars(usage), paid_usd=paid, full_price_usd=full_price)
    )


async def discard(call_id: int) -> None:
    """Remove a call that the provider did not charge for."""
    await _change(delete(ModelCall).where(ModelCall.id == call_id))


class CountedModel(WrapperModel):
    """Save the cost of each request to the model."""

    def __init__(self, model: ChatModel, user_id: int) -> None:
        super().__init__(model)
        self.user_id = user_id

    async def request(self, *args) -> ModelResponse:
        async with self.request_stream(*args) as response:
            async for _ in response:
                pass
        return response.get()

    @asynccontextmanager
    async def request_stream(self, *args, **kwargs) -> AsyncIterator[StreamedResponse]:
        # Save the call first, so no answer can cost money without a record.
        call_id = await start(self.user_id, self.model_name)
        response = None
        try:
            async with super().request_stream(*args, **kwargs) as response:
                yield response
        except ModelError as error:
            if error.code in NOT_CHARGED:
                await discard(call_id)
            raise
        finally:
            if response and response.usage.has_values():
                usage = TokenUsage(
                    input_tokens=response.usage.input_tokens,
                    cached_tokens=response.usage.cache_read_tokens,
                    cache_write_tokens=response.usage.cache_write_tokens,
                    output_tokens=response.usage.output_tokens,
                )
                await finish(call_id, self.model_name, usage)


async def _change(statement) -> None:
    try:
        async with database.session() as session:
            await session.exec(statement)
            await session.commit()
    except SQLAlchemyError as error:
        # The user already has the answer. The call stays in the list with an unknown cost.
        logger.error("cost not saved error=%s", type(error).__name__)


async def report(user_id: int) -> dict:
    """Return the total and one row for each day, newest first. Days are in UTC, as at the providers."""
    day = cast(func.timezone("UTC", ModelCall.created_at), Date).label("day")
    columns = ("input_tokens", "cached_tokens", "output_tokens", "paid_usd", "full_price_usd")
    amounts = (
        func.count().label("calls"),
        func.count().filter(ModelCall.paid_usd.is_(None)).label("unknown_calls"),
        *(func.coalesce(func.sum(getattr(ModelCall, name)), 0).label(name) for name in columns),
    )
    owned = ModelCall.user_id == user_id
    async with database.session() as session:
        total = (await session.exec(select(*amounts).where(owned))).mappings().one()
        days = await session.exec(
            select(day, *amounts).where(owned).group_by(day).order_by(day.desc())
        )
        return {"total": dict(total), "days": [dict(row) for row in days.mappings()]}
