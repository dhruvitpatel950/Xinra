from pydantic import SecretStr

from app.core.config import settings


def test_shows_the_models_but_never_a_key(client, monkeypatch):
    monkeypatch.setattr(settings, "openai_api_key", SecretStr("secret"))
    assert client.get("/api/v1/settings").json() == {
        "chat": {"model": "gpt-6-luna", "provider": "OpenAI", "has_key": True},
        "embeddings": {"model": "text-embedding-3-small", "provider": "OpenAI", "has_key": True},
    }
    monkeypatch.setattr(settings, "chat_model", "company/model")
    assert client.get("/api/v1/settings").json()["chat"] == {
        "model": "company/model", "provider": "Together AI", "has_key": False,
    }
