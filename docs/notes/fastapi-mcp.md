# FastAPI and MCP: learning notes

How to add an MCP server to a FastAPI app with `app.mcp()`, how to protect it, and how to test it.

**Checked on 2026-12-29** against the official docs, the source code, and the versions in Xinra: `fastapi` 0.170.1, `fastmcp-slim` 4.2.12, and `mcp` 2.4.1. The `python` examples were run. They build on each other, so run them from top to bottom. Examples marked with **Not run** were not run.

**How to use this note:** start with [section 1](#1-which-part-do-i-need) to find the right part. Then read only that section. This note is about the **connection** of FastAPI and MCP. For MCP itself, such as good tool descriptions and security, read the [MCP notes](mcp.md). For FastAPI itself, read the [FastAPI notes](fastapi.md).

## Contents

1. [Which part do I need?](#1-which-part-do-i-need)
2. [Four names that look the same](#2-four-names-that-look-the-same)
3. [What app.mcp() does](#3-what-appmcp-does)
4. [Your first tool](#4-your-first-tool)
5. [Input and result](#5-input-and-result)
6. [Errors](#6-errors)
7. [One function for the API and for MCP](#7-one-function-for-the-api-and-for-mcp)
8. [Dependencies: the big trap](#8-dependencies-the-big-trap)
9. [Login](#9-login)
10. [Tools in their own file](#10-tools-in-their-own-file)
11. [Which addresses can reach it](#11-which-addresses-can-reach-it)
12. [Tests](#12-tests)
13. [Connect an AI app](#13-connect-an-ai-app)
14. [Common mistakes](#14-common-mistakes)
15. [Old code: do not copy](#15-old-code-do-not-copy)
16. [How Xinra uses it](#16-how-xinra-uses-it)
17. [Official links](#17-official-links)

---

## 1. Which part do I need?

| I want to... | Use | Section |
|---|---|---|
| Add an MCP server to my app | `mcp = app.mcp()` | [4](#4-your-first-tool) |
| Offer a function to an AI model | `@mcp.tool` | [4](#4-your-first-tool) |
| Check the input | `Annotated[..., Field(...)]` | [5](#5-input-and-result) |
| Tell the model what went wrong | `ToolError` | [6](#6-errors) |
| Use one function as an endpoint and as a tool | Both decorators | [7](#7-one-function-for-the-api-and-for-mcp) |
| Give a tool a database or a setting | `Depends` from **FastMCP** | [8](#8-dependencies-the-big-trap) |
| Allow only users with a login | `app.mcp(auth=...)` | [9](#9-login) |
| Keep the tools out of `main.py` | `app.mcp().mount(server)` | [10](#10-tools-in-their-own-file) |
| Publish it on a real domain | `FASTAPI_PUBLIC_URL` | [11](#11-which-addresses-can-reach-it) |

## 2. Four names that look the same

| Name | What it is |
|---|---|
| `mcp` | The official Python SDK. It speaks the protocol |
| `fastmcp` | A separate library on top of the SDK, with more comfort. `fastmcp-slim` is a smaller package of it, with the same import name |
| `fastapi[mcp]` | FastAPI with FastMCP. It gives you `app.mcp()`. **This note is about this one** |
| `fastapi-mcp` | A package from other people. It is **not** a part of FastAPI |

FastMCP has nothing to do with FastAPI, except the similar name and idea: a decorator and type hints.

```bash
pip install "fastapi[standard,mcp]"
```

## 3. What app.mcp() does

One line does all of this:

1. It creates a FastMCP server, with the name and the version of your app.
2. It adds the address `/mcp` to your app.
3. It starts and stops the MCP part together with your app.
4. It hides the text of unexpected errors from the client.
5. It accepts requests for this computer only, until you allow another host name.

```text
Your FastAPI app
├── /api/...   your endpoints        -> for your web page and other programs
└── /mcp       tools from FastMCP    -> for AI apps
```

**Stateless:** the server remembers nothing between two requests. So several processes can share the work.

**It does not turn your endpoints into tools.** You choose each tool. This is good: an AI model needs a few clear tools, not a copy of your full API.

**When you do not need it:** if only your own code uses the functions, call them directly.

## 4. Your first tool

```python
from fastapi import FastAPI

app = FastAPI(title="Book shop")
mcp = app.mcp()

stock = {"Dune": 3, "Emma": 0}


@mcp.tool
def get_stock(title: str) -> int:
    """Return how many copies of a book are in stock."""
    return stock.get(title, 0)
```

- The **name** of the function is the name of the tool.
- The **docstring** tells the model when to use it.
- The **type hints** describe the input and the result.

Now use it. A `Client` with the server object needs no network and no port:

```python
import asyncio

from fastmcp import Client


async def use_tools():
    async with Client(mcp) as client:
        for tool in await client.list_tools():
            print(tool.name, "|", tool.description)
        result = await client.call_tool("get_stock", {"title": "Dune"})
        print(result.data)


asyncio.run(use_tools())
# -> get_stock | Return how many copies of a book are in stock.
# -> 3
```

Start the app as always, and try it from a second terminal (**Not run**):

```bash
fastapi dev main.py
fastmcp list http://127.0.0.1:8000/mcp
fastmcp call http://127.0.0.1:8000/mcp get_stock title=Dune
```

The tools do not appear in `/docs`. That page shows only endpoints.

## 5. Input and result

```python
from typing import Annotated

from pydantic import BaseModel, Field


class Book(BaseModel):
    title: str
    copies: int


@mcp.tool
def find_books(
    word: Annotated[str, Field(min_length=1, max_length=100, description="A part of the title.")],
    limit: Annotated[int, Field(ge=1, le=20)] = 5,
) -> list[Book]:
    """Find books by a part of the title."""
    found = [Book(title=title, copies=n) for title, n in stock.items() if word.lower() in title.lower()]
    return found[:limit]


async def find():
    async with Client(mcp) as client:
        result = await client.call_tool("find_books", {"word": "du"})
        print(result.structured_content)
        result = await client.call_tool("find_books", {"word": "du", "limit": 500}, raise_on_error=False)
        print(result.is_error)


asyncio.run(find())
# -> {'result': [{'title': 'Dune', 'copies': 3}]}
# -> True
```

- `Field` puts a limit and a description into the tool. FastMCP checks each call, and your function never sees a wrong value.
- **Always set a maximum** for a `limit`. A model can ask for a million.
- The return type gives structured data. A list goes into the key `result`, because the answer must be an object.
- A `def` tool runs in a thread. An `async def` tool must not block. This is the [same rule as in FastAPI](fastapi.md#7-async-def-or-def).

## 6. Errors

```python
from fastmcp.exceptions import ToolError


@mcp.tool
def buy(title: str) -> str:
    """Buy one copy of a book."""
    if title not in stock:
        raise ToolError(f"There is no book {title!r}. Use find_books first.")
    if not stock[title]:
        raise RuntimeError("private detail: warehouse 7 is empty")
    stock[title] -= 1
    return "Done"


async def buy_books():
    async with Client(mcp) as client:
        for title in ("Dun", "Emma"):
            result = await client.call_tool("buy", {"title": title}, raise_on_error=False)
            print(result.is_error, result.content[0].text)


asyncio.run(buy_books())
# -> True There is no book 'Dun'. Use find_books first.
# -> True Error calling tool 'buy'
```

| Error | What the model sees |
|---|---|
| `ToolError("...")` | Your text. Write what to do next |
| Any other error | Only the name of the tool. FastAPI turns this protection on |
| Wrong input | What was wrong with it |

`HTTPException` belongs to endpoints. A tool has no status code, so use `ToolError`.

**This protection depends on `app.mcp()`.** A server that you create yourself with `FastMCP("x")` shows the text of every error. Use `FastMCP("x", mask_error_details=True)` there.

## 7. One function for the API and for MCP

```python
@mcp.tool
@app.get("/books/{title}/stock")
def book_stock(title: str) -> int:
    """Return how many copies of a book are in stock."""
    return stock.get(title, 0)
```

This works well for a **simple function without dependencies**. For anything larger, put the logic into a normal function, and let the endpoint and the tool call it:

```text
api/books.py       endpoint: HTTP, status codes  \
                                                   -> services/books.py: the real work
mcp_server.py      tool: text for the AI model   /
```

The reason: an endpoint and a tool need different names, texts, limits, and errors.

## 8. Dependencies: the big trap

**FastAPI dependencies do not work for MCP tools.** This is also true for global ones, such as a login check for the full app.

If you use FastAPI's `Depends` in a tool, FastMCP 4.2 refuses to create the tool:

```python
from fastapi import Depends as FastAPIDepends


def current_user() -> str:
    return "asha"


def wrong_orders(user: Annotated[str, FastAPIDepends(current_user)]) -> str:
    """List the orders of the user."""
    return f"The orders of {user}"


try:
    mcp.tool(wrong_orders)
except TypeError as error:
    print(str(error)[:64])
# -> Parameter 'user' of wrong_orders() uses FastAPI's Depends(), whi
```

The FastAPI docs warn about a worse result: such a parameter can become **normal input**. Then the model, or an attacker, chooses the user. So test that private parameters are not in the input.

With the `Depends` of FastMCP, the parameter is hidden:

```python
from fastmcp.dependencies import Depends as MCPDepends


@mcp.tool
def my_orders(user: Annotated[str, MCPDepends(current_user)]) -> str:
    """List the orders of the user."""
    return f"The orders of {user}"


async def look():
    async with Client(mcp) as client:
        tools = {tool.name: tool for tool in await client.list_tools()}
        print(tools["my_orders"].input_schema.get("properties"))
        print((await client.call_tool("my_orders")).data)


asyncio.run(look())
# -> {}
# -> The orders of asha
```

**For an endpoint and a tool together,** put both into one type:

```python
User = Annotated[str, FastAPIDepends(current_user), MCPDepends(current_user)]
```

If your dependency has its own dependencies, both libraries must understand them too.

## 9. Login

**Without `auth`, everyone who can reach the address can call your tools.** Pass a check when you create the server:

```python
from fastmcp.dependencies import CurrentAccessToken
from fastmcp.server.auth import AccessToken, TokenVerifier

TOKENS = {"asha-token": "asha", "ravi-token": "ravi"}  # in a real app: a database, with hashed tokens


class MyTokens(TokenVerifier):
    async def verify_token(self, token: str) -> AccessToken | None:
        user = TOKENS.get(token)
        return AccessToken(token=token, client_id="shop", scopes=[], subject=user) if user else None


shop = FastAPI()
private = shop.mcp(auth=MyTokens())


@private.tool
def who_am_i(token: AccessToken = CurrentAccessToken()) -> str:
    """Return the name of the user."""
    return token.subject
```

`None` means "wrong token", and the client gets status `401`. The parameter `token` is hidden from the model.

Now ask through HTTP, with FastAPI's test client:

```python
from fastapi.testclient import TestClient


def ask(browser, token=None):
    headers = {"Accept": "application/json, text/event-stream"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    body = {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": "who_am_i", "arguments": {}}}
    return browser.post("/mcp", json=body, headers=headers)


with TestClient(shop, base_url="http://localhost:8000") as browser:
    print(ask(browser).status_code, ask(browser, "wrong").status_code, ask(browser, "ravi-token").status_code)
    print('"ravi"' in ask(browser, "ravi-token").text)
# -> 401 401 200
# -> True
```

- **Set `auth` in `app.mcp(auth=...)`, not later.** If you change `private.auth` afterwards, the app refuses to start.
- **The user comes from the token.** Never write a tool with an input `user_id`.
- **Do not accept the login cookie here.** The browser sends a cookie by itself, so another website could use it.
- A login page for other people's apps needs OAuth. FastMCP has [ready providers](https://gofastmcp.com/docs/servers/auth/authentication.md) for it.

## 10. Tools in their own file

`app.mcp()` needs the app. But a tool file should not import `main.py`, or you get a circular import. So create a server in the tool file, and connect it in `main.py`:

```python
# shop_tools.py
from fastmcp import FastMCP

server = FastMCP("Shop tools", mask_error_details=True)


@server.tool
def opening_hours() -> str:
    """Return the opening hours."""
    return "9 to 18"


# main.py
big_app = FastAPI()
big_app.mcp().mount(server)
```

- The mounted tools keep their names. `mount(server, namespace="shop")` gives `shop_opening_hours`. Use it when two servers have the same names.
- The login belongs to the **outer** server: `app.mcp(auth=...).mount(server)`.
- Your own code can still use `Client(server)` directly, without HTTP and without a token. So your code must check the user itself.

## 11. Which addresses can reach it

FastMCP checks the host name of each request. By default, only names of this computer work:

```python
def list_tools(browser, host):
    headers = {"Accept": "application/json, text/event-stream", "Host": host}
    body = {"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {}}
    return browser.post("/mcp", json=body, headers=headers).status_code


with TestClient(app, base_url="http://localhost:8000") as browser:
    print(list_tools(browser, "localhost:8000"), list_tools(browser, "api.example.com"))
# -> 200 421
```

This stops a trick where another website points its name to your computer (DNS rebinding).

**Status `421` after you publish the app** means that the host name is not allowed. Set one of these before the start:

| Setting | Value |
|---|---|
| `FASTAPI_PUBLIC_URL` | `https://api.example.com` |
| `FASTMCP_HTTP_ALLOWED_HOSTS` | A list of names, when you have several |

Do not turn the check off. And **do not publish without HTTPS and a login.**

**The order matters.** If your app also serves a web page at `/`, call `app.mcp()` before that mount. FastAPI uses the first address that fits.

## 12. Tests

| Test | Use | Checks |
|---|---|---|
| The tool | `Client(server)` | Names, input, results, errors. Fast, and needs no port |
| The address and the login | `with TestClient(app) as browser` | `401`, the user of each token, the host name |

**Write `with`.** It starts the app, and with it the MCP part. Without it, the address does not work:

```python
broken = TestClient(app, base_url="http://localhost:8000", raise_server_exceptions=False)
print(list_tools(broken, "localhost:8000"))
# -> 500
```

**Test each of these at least once:** no token, a wrong token, and one user who asks for the data of another user.

## 13. Connect an AI app

The address is `http://127.0.0.1:8000/mcp`, and the transport is **Streamable HTTP**. For Claude Code (**Not run**):

```bash
claude mcp add --transport http shop http://127.0.0.1:8000/mcp --header "Authorization: Bearer YOUR_TOKEN"
```

- An app on the internet cannot reach `127.0.0.1` on your computer.
- The token is saved in the settings of the AI app. Treat it like a password.
- To use the tools in your own Python agent, see the [Pydantic AI notes](pydantic-ai.md#14-tools-from-an-mcp-server).

## 14. Common mistakes

| Mistake | Result | Do this |
|---|---|---|
| A global FastAPI login, but no `auth` | Everyone can call the tools | `app.mcp(auth=...)` |
| FastAPI's `Depends` in a tool | An error at the start, or a value that the model can choose | `Depends` from `fastmcp.dependencies` |
| `user_id` as a tool input | One user can read the data of another | Take the user from the token |
| `HTTPException` in a tool | The model does not see your text | `ToolError` |
| `FastMCP("x")` in its own file | Error texts leak | `mask_error_details=True` |
| `TestClient(app)` without `with` | Status `500` | `with TestClient(app) as browser:` |
| A real domain without a setting | Status `421` | `FASTAPI_PUBLIC_URL` |
| `app.mcp()` after `app.mount("/", ...)` | The web page answers | Call it first |
| `@mcp.custom_route()` | FastAPI does not see it | A normal `@app.get()` |
| Every endpoint as a tool | The model gets lost | A few tools, one for each task |

## 15. Old code: do not copy

| Old | Now |
|---|---|
| `FastApiMCP(app)` from `fastapi-mcp` | `app.mcp()` |
| `app.mount("/mcp", mcp.http_app())` and a joined lifespan | `app.mcp()` does both |
| `from mcp.server.fastmcp import FastMCP` | `from fastmcp import FastMCP`. The official SDK now calls its class `MCPServer` |
| `transport="sse"` | Streamable HTTP, the default here |

## 16. How Xinra uses it

| Part | Where |
|---|---|
| The server, its three tools, and the login check | [`mcp_server/server.py`](../../backend/app/mcp_server/server.py) |
| The one line that connects it: `app.mcp(auth=LoginToken()).mount(server)` | [`main.py`](../../backend/app/main.py) |
| The chat, which uses the same tools without HTTP | [`orchestrator/chat.py`](../../backend/app/orchestrator/chat.py) |
| The tests | [`tests/test_mcp_server.py`](../../backend/tests/test_mcp_server.py) |

```text
Chat in the web app  ->  call_tool(user_id, ...)  \
                                                     ->  the same three tools  ->  services
Claude, Cursor, ...  ->  /mcp with a token        /
```

**Choices, and the reasons:**

| Choice | Reason |
|---|---|
| One server for the chat and for other programs | The rules and the limits exist only once |
| The token is the one from the login of the web app | No second list of users |
| The login cookie does not work at `/mcp` | Another website could use it |
| The user comes from the login or the token | The model can never choose the user |
| All tools only read | A bad instruction in a PDF cannot change anything |
| `mask_error_details=True`, and a wrapper around each tool | The client gets a code and a safe text, never private details |

**Known limit:** a token gives access to all tools of that user. Before other programs use Xinra from outside this computer, it needs separate tokens that can only read.

## 17. Official links

| Topic | Link |
|---|---|
| FastAPI: MCP | <https://fastapi.tiangolo.com/tutorial/mcp/> |
| FastAPI: release notes | <https://fastapi.tiangolo.com/release-notes/> |
| FastMCP: tools | <https://gofastmcp.com/docs/servers/tools.md> |
| FastMCP: dependencies | <https://gofastmcp.com/docs/servers/dependency-injection.md> |
| FastMCP: check a token | <https://gofastmcp.com/docs/servers/auth/token-verification.md> |
| FastMCP: client | <https://gofastmcp.com/docs/clients/client.md> |
| FastMCP: tests | <https://gofastmcp.com/docs/servers/testing.md> |
| MCP itself | <https://modelcontextprotocol.io/> |
