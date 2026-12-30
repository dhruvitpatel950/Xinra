import asyncio
from datetime import datetime

from sqlalchemy import insert, select, update
from sqlalchemy.ext.asyncio import create_async_engine
from fake_model import use_model
from test_chat import events, fake_model

from app.adapters import database, openai_chat
from app.adapters.database import Conversation, Message, ModelCall, User
from app.orchestrator import answers, chat
from app.services import conversations as service

CONVERSATIONS = "/api/v1/conversations"


def send(client, content=None, conversation_id=None):
    """Send a message, or a retry when there is no content. Return the conversation ID."""
    body = {"content": content, "conversation_id": conversation_id}
    return events(client.post("/api/v1/chat", json=body))[0][1].get("conversation_id")


def saved(client, conversation_id):
    conversation = client.get(f"{CONVERSATIONS}/{conversation_id}").json()
    return [(m["role"], m["content"], m["status"]) for m in conversation["messages"]]


def test_saves_and_continues_a_conversation(client, monkeypatch, db):
    calls = fake_model(monkeypatch, "Hi", " there")
    chat_id = send(client, "Hello,\n  Xinra")
    assert send(client, "More", chat_id) == chat_id

    assert calls[1] == [
        {"role": "user", "content": "Hello,\n  Xinra"},
        {"role": "assistant", "content": "Hi there"},
        {"role": "user", "content": "More"},
    ]
    assert len(saved(client, chat_id)) == 4
    [chat] = client.get(CONVERSATIONS).json()
    assert datetime.fromisoformat(chat.pop("updated_at")).tzinfo
    assert chat == {"id": chat_id, "title": "Hello, Xinra", "document_id": None, "pinned": False}


def test_sends_only_recent_history(client, monkeypatch, db):
    calls = fake_model(monkeypatch, "ok")
    chat_id = send(client, "0")
    for n in range(1, 12):
        send(client, str(n), chat_id)

    assert len(calls[-1]) == 20
    assert calls[-1][-1]["content"] == "11"


def test_last_used_conversation_is_first(client, monkeypatch, db):
    fake_model(monkeypatch, "ok")
    first, second = send(client, "a"), send(client, "b")
    send(client, "again", first)

    assert [c["id"] for c in client.get(CONVERSATIONS).json()] == [first, second]


def test_retry_replaces_the_incomplete_answer(client, monkeypatch, db):
    fake_model(monkeypatch, "Par", error=openai_chat.ModelError("timeout", "Slow.", True))
    chat_id = send(client, "Hello")
    assert saved(client, chat_id)[1] == ("assistant", "Par", "incomplete")

    calls = fake_model(monkeypatch, "Full")
    send(client, conversation_id=chat_id)

    assert calls == [[{"role": "user", "content": "Hello"}]]
    assert saved(client, chat_id) == [
        ("user", "Hello", "complete"),
        ("assistant", "Full", "complete"),
    ]


def test_edit_replaces_the_last_question_and_its_answer(client, monkeypatch, db):
    fake_model(monkeypatch, "ok")
    chat_id = send(client, "One")
    send(client, "Two", chat_id)

    calls = fake_model(monkeypatch, "New")
    body = {"content": "Three", "conversation_id": chat_id, "edit": True}
    client.post("/api/v1/chat", json=body)

    assert [m["content"] for m in calls[0]] == ["One", "ok", "Three"]
    assert [content for _, content, _ in saved(client, chat_id)] == ["One", "ok", "Three", "New"]
    for bad in ({"content": "x"}, {"conversation_id": chat_id}):
        assert client.post("/api/v1/chat", json=bad | {"edit": True}).status_code == 422


def test_search_finds_titles_and_messages(client, monkeypatch, db):
    fake_model(monkeypatch, "Cats sleep 100% of the day")
    cats = send(client, "Animals")
    fake_model(monkeypatch, "ok")
    send(client, "Servers")

    def search(query):
        return [chat["id"] for chat in client.get(CONVERSATIONS, params={"query": query}).json()]

    assert search("ANIMAL") == search("cats sleep") == search("0%") == [cats]
    assert search("%s") == search("dogs") == []
    assert len(search(" ")) == 2
    assert client.get(CONVERSATIONS, params={"query": "a\0"}).status_code == 422


def test_rename_and_pin_keep_the_order(client, monkeypatch, db):
    fake_model(monkeypatch, "ok")
    first, second = send(client, "a"), send(client, "b")
    chat = f"{CONVERSATIONS}/{first}"

    assert client.patch(chat, json={"title": " New name "}).status_code == 204
    assert client.patch(chat, json={"pinned": True}).status_code == 204
    chats = client.get(CONVERSATIONS).json()
    assert [(c["id"], c["title"], c["pinned"]) for c in chats] == [(second, "b", False), (first, "New name", True)]
    for bad in ({}, {"title": " "}, {"title": None}, {"title": "a\nb"}, {"title": "a" * 81}):
        assert client.patch(chat, json=bad).status_code == 422
    assert client.patch(f"{CONVERSATIONS}/{second + 1}", json={"pinned": True}).status_code == 404


def test_question_is_kept_when_there_is_no_answer(client, monkeypatch, db):
    chat_id = send(client, "Hello")  # no key
    calls = fake_model(monkeypatch, "ok")
    send(client, "Next", chat_id)

    assert saved(client, chat_id)[0] == ("user", "Hello", "complete")
    assert [m["content"] for m in calls[0]] == ["Hello", "Next"]


def test_stopped_answer_keeps_its_text_but_not_after_a_retry(client, monkeypatch, db):
    async def stream_reply(instructions, history, **options):
        yield "Par"
        await asyncio.sleep(60)

    use_model(monkeypatch, stream_reply)

    async def stop(retry_first):
        turn = await service.start_turn(1, None, "Hello")
        text = []

        async def read():
            async for part in chat.answer(turn, User(id=1, display_name="Asha")):
                text.append(part)

        reading = asyncio.create_task(read())
        while not text:
            await asyncio.sleep(0.01)
        if retry_first:
            await service.start_turn(1, turn.conversation_id, None)
        reading.cancel()
        await asyncio.wait([reading])
        return turn.conversation_id

    assert saved(client, asyncio.run(stop(False)))[1:] == [("assistant", "Par", "incomplete")]
    assert saved(client, asyncio.run(stop(True)))[1:] == [("assistant", "", "incomplete")]


def slow_model(monkeypatch):
    """Answer the first half, then wait for go.set()."""
    go = asyncio.Event()

    async def stream_reply(instructions, history, **options):
        yield "Half "
        await go.wait()
        yield "done"

    use_model(monkeypatch, stream_reply)
    return go


async def leave_early(content="Hello"):
    """Ask, read the first words, then leave. Return the run and the conversation ID."""
    turn = await service.start_turn(1, None, content)
    run = answers.start(turn, User(id=1, display_name="Asha"))
    async for event, _ in run.follow():
        if event == "token":
            break
    return run, turn.conversation_id


def test_answer_continues_when_the_user_leaves(client, monkeypatch, db):
    async def check():
        go = slow_model(monkeypatch)
        _, chat_id = await leave_early()
        assert answers.find(2, chat_id) is None  # another user
        again = answers.find(1, chat_id).follow()  # the user opens the chat again
        seen = [await anext(again), await anext(again)]
        go.set()
        seen += [event async for event in again]
        assert answers.find(1, chat_id) is None
        return chat_id, seen

    chat_id, seen = asyncio.run(check())
    assert [event for event, _ in seen] == ["message_started", "token", "token", "message_completed"]
    assert saved(client, chat_id)[1] == ("assistant", "Half done", "complete")
    assert client.get(f"{CONVERSATIONS}/{chat_id}").json()["answering"] is False
    assert client.get(f"/api/v1/chat/{chat_id}").status_code == 404
    assert client.post(f"/api/v1/chat/{chat_id}/stop").status_code == 204  # nothing to stop


def test_stop_and_shutdown_save_the_text(client, monkeypatch, db):
    async def check(stop):
        slow_model(monkeypatch)
        run, chat_id = await leave_early()
        await answers.stop(2, chat_id)  # another user cannot stop it
        assert answers.find(1, chat_id) is run
        await stop(chat_id)
        assert answers.find(1, chat_id) is None
        return chat_id

    for stop in (lambda chat_id: answers.stop(1, chat_id), lambda _: answers.stop_all()):
        chat_id = asyncio.run(check(stop))
        assert saved(client, chat_id)[1] == ("assistant", "Half ", "incomplete")


def test_delete_removes_messages_but_keeps_costs(client, monkeypatch, db):
    fake_model(monkeypatch, "ok")
    chat_id = send(client, "Hello")

    assert client.delete(f"{CONVERSATIONS}/{chat_id}").status_code == 204
    assert client.delete(f"{CONVERSATIONS}/{chat_id}").status_code == 404
    assert client.get(f"{CONVERSATIONS}/{chat_id}").status_code == 404
    assert client.get(CONVERSATIONS).json() == []
    assert db.scalar(select(Message.id)) is None
    assert db.scalar(select(ModelCall.id)) is not None


def test_cannot_use_a_conversation_of_another_user(client, monkeypatch, db):
    calls = fake_model(monkeypatch, "ok")
    chat_id = send(client, "Secret")
    calls.clear()
    other = db.scalar(insert(User).values(display_name="Other").returning(User.id))
    db.execute(update(Conversation).values(user_id=other))

    assert client.get(CONVERSATIONS).json() == []
    assert client.get(f"{CONVERSATIONS}/{chat_id}").status_code == 404
    assert client.delete(f"{CONVERSATIONS}/{chat_id}").status_code == 404
    assert client.patch(f"{CONVERSATIONS}/{chat_id}", json={"title": "Mine"}).status_code == 404
    assert client.get(CONVERSATIONS, params={"query": "Secret"}).json() == []
    for content in ("Hello", None):
        body = {"content": content, "conversation_id": chat_id}
        [(event, data)] = events(client.post("/api/v1/chat", json=body))
        assert (event, data["code"]) == ("error", "not_found")
    body = {"content": "Changed", "conversation_id": chat_id, "edit": True}
    assert events(client.post("/api/v1/chat", json=body))[0][0] == "error"
    assert calls == []
    assert db.scalars(select(Message.content)).all() == ["Secret", "ok"]


def test_other_websites_cannot_delete(client, monkeypatch, db):
    fake_model(monkeypatch, "ok")
    chat_id = send(client, "Hello")

    response = client.delete(
        f"{CONVERSATIONS}/{chat_id}", headers={"Origin": "https://evil.example"}
    )

    assert response.status_code == 403
    assert len(saved(client, chat_id)) == 2


def test_reports_an_answer_that_was_not_saved(client, monkeypatch, db, caplog):
    working, broken = database.engine, create_async_engine(
        database.engine.url.set(port=1), hide_parameters=True
    )

    async def stream_reply(instructions, history, **options):
        yield "Private answer"
        database.engine = broken

    use_model(monkeypatch, stream_reply)
    try:
        event, data = events(client.post("/api/v1/chat", json={"content": "Hi"}))[-1]
        assert client.get(CONVERSATIONS).status_code == 503
    finally:
        database.engine = working

    assert (event, data["code"]) == ("error", "no_database")
    assert "Private" not in caplog.text


def titles(client):
    return [chat["title"] for chat in client.get(CONVERSATIONS).json()]


def test_names_a_chat_by_its_subject_only_once(client, monkeypatch, db):
    fake_model(monkeypatch, "NONE")
    chat_id = send(client, "hi")
    path = f"{CONVERSATIONS}/{chat_id}/title"
    assert client.post(path).status_code == 204
    assert titles(client) == ["hi"]  # a greeting is not a subject

    send(client, "How do cats sleep?", chat_id)
    fake_model(monkeypatch, '"Sleep of\ncats."')
    client.post(path)
    assert titles(client) == ["Sleep of cats"]

    calls = fake_model(monkeypatch, "Other")
    client.post(path)
    assert (titles(client), calls) == (["Sleep of cats"], [])
    assert client.post(f"{CONVERSATIONS}/{chat_id + 1}/title").status_code == 404


def test_names_a_long_chat_by_its_newest_messages(client, monkeypatch, db):
    fake_model(monkeypatch, "ok")
    chat_id = send(client, "hi")
    for n in range(4):
        send(client, f"question {n}", chat_id)
    calls = fake_model(monkeypatch, "Questions")
    client.post(f"{CONVERSATIONS}/{chat_id}/title")
    assert titles(client) == ["Questions"]
    assert "question 3" in str(calls) and "question 0" not in str(calls)


def test_title_never_replaces_the_name_of_the_user(client, monkeypatch, db):
    fake_model(monkeypatch, "ok")
    chat_id = send(client, "hi")

    async def rename_first(instructions, messages, **options):
        await service.change(1, chat_id, {"title": "Mine"})
        yield "Other"

    use_model(monkeypatch, rename_first)
    client.post(f"{CONVERSATIONS}/{chat_id}/title")
    assert titles(client) == ["Mine"]


def test_first_question_stays_as_title_without_a_model(client, db):
    chat_id = send(client, "Hello")  # no key
    assert client.post(f"{CONVERSATIONS}/{chat_id}/title").status_code == 204
    assert titles(client) == ["Hello"]


def test_edited_first_question_changes_the_title(client, monkeypatch, db):
    fake_model(monkeypatch, "ok")
    chat_id = send(client, "hi")

    def edit(content):
        client.post("/api/v1/chat", json={"content": content, "conversation_id": chat_id, "edit": True})
        return titles(client)

    assert edit("How do cats sleep?") == ["How do cats sleep?"]
    client.patch(f"{CONVERSATIONS}/{chat_id}", json={"title": "Mine"})
    assert edit("And dogs?") == ["Mine"]
