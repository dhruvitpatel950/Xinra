from fastapi import APIRouter
from pydantic import BaseModel

from app.adapters import openai_embeddings
from app.adapters.openai_chat import on_together
from app.core.config import settings

router = APIRouter(prefix="/api/v1")


class Provider(BaseModel):
    model: str
    provider: str
    has_key: bool  # never the key itself


class Settings(BaseModel):
    chat: Provider
    embeddings: Provider


@router.get("/settings")
async def get_settings() -> Settings:
    together = on_together(settings.chat_model)
    openai_key = bool(settings.openai_api_key.get_secret_value())
    return Settings(
        chat=Provider(
            model=settings.chat_model,
            provider="Together AI" if together else "OpenAI",
            has_key=bool(settings.together_api_key.get_secret_value()) if together else openai_key,
        ),
        embeddings=Provider(
            model=openai_embeddings.MODEL, provider="OpenAI", has_key=openai_key
        ),
    )
