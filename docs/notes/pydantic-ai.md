# Pydantic AI: learning notes

How to build an AI agent in Python with Pydantic AI: tools, checked output, streaming, limits, and tests.

**Checked on 2026-12-29** against the official docs, the source code, and the version in Xinra: `pydantic-ai-slim` 2.85.0. The `python` examples were run with **test models**, so they cost nothing and need no API key. They build on each other, so run them from top to bottom. Examples marked with **Not run** need a real model or a server, and were not run.

**How to use this note:** start with [section 1](#1-which-part-do-i-need) to find the right part. Then read only that section. Pydantic AI uses type hints and Pydantic, so the [Pydantic notes](pydantic.md) help.

**Warning about old examples:** Pydantic AI changes fast, and many examples on the internet use version 0 or 1. See [old code](#19-old-code-do-not-copy).

## Contents

1. [Which part do I need?](#1-which-part-do-i-need)
2. [Key words](#2-key-words)
3. [Do I need it?](#3-do-i-need-it)
4. [Your first agent](#4-your-first-agent)
5. [Choose a model](#5-choose-a-model)
6. [Instructions](#6-instructions)
7. [Tools](#7-tools)
8. [Give private things to a tool](#8-give-private-things-to-a-tool)
9. [Checked output](#9-checked-output)
10. [Conversations](#10-conversations)
11. [Streaming](#11-streaming)
12. [Limits and time](#12-limits-and-time)
13. [Errors and second tries](#13-errors-and-second-tries)
14. [Tools from an MCP server](#14-tools-from-an-mcp-server)
15. [Ask a person first](#15-ask-a-person-first)
16. [Several agents](#16-several-agents)
17. [Tests](#17-tests)
18. [Common mistakes](#18-common-mistakes)
19. [Old code: do not copy](#19-old-code-do-not-copy)
20. [How Xinra uses it](#20-how-xinra-uses-it)
21. [Official links](#21-official-links)

---

## 1. Which part do I need?

| I want to... | Use | Section |
|---|---|---|
| Ask a model one question | `agent.run(...)` | [4](#4-your-first-agent) |
| Change the provider | `model=` | [5](#5-choose-a-model) |
| Tell the model how to behave | `instructions=` | [6](#6-instructions) |
| Let the model call my code | `@agent.tool_plain` | [7](#7-tools) |
| Give a tool the user or the database | `deps=` and `RunContext` | [8](#8-give-private-things-to-a-tool) |
| Get an object, not text | `output_type=` | [9](#9-checked-output) |
| Continue a conversation | `message_history=` | [10](#10-conversations) |
| Show the answer while it arrives | `run_stream_events()` | [11](#11-streaming) |
| Stop an expensive run | `UsageLimits` and `timeout=` | [12](#12-limits-and-time) |
| Let the model correct itself | `ModelRetry` | [13](#13-errors-and-second-tries) |
| Use the tools of an MCP server | `MCPToolset` | [14](#14-tools-from-an-mcp-server) |
| Ask a person before an action | `requires_approval=True` | [15](#15-ask-a-person-first) |
| Test without cost | `TestModel`, `FunctionModel` | [17](#17-tests) |

## 2. Key words

| Word | Meaning |
|---|---|
| **Agent** | A model with instructions, tools, and an output type |
| **Run** | One job of the agent, from the question to the final output |
| **Step** | One request to the model. A run can have several |
| **Tool** | A Python function that the model can ask for. **Your code** runs it |
| **Dependencies (deps)** | Private objects for your tools, such as the user. The model does not see them |
| **Output type** | The form of the final result, such as a Pydantic model |
| **Toolset** | A group of tools, for example all tools of one MCP server |
| **Message history** | The earlier messages, including the tool calls |
| **Provider** | The company or server that runs the model |

**What happens in a run:**

```text
question -> model -> "call search(...)" -> your function -> result -> model -> final output
                     \____________ this part can repeat ___________/
```

Pydantic AI does this loop for you. It also checks the arguments of each tool call, and the final output.

## 3. Do I need it?

| Situation | Good choice |
|---|---|
| One question, one text answer | The SDK of the provider is enough. See the [OpenAI notes](openai-sdk.md) |
| Tools, checked output, or several providers | Pydantic AI |
| A fixed list of steps | Normal Python code that calls an agent where it needs one |

The last line matters. If **you** know the steps, write them in code. Use tools when the **model** must decide what to do next.

**Install only what you need:**

```bash
pip install "pydantic-ai-slim[openai]"   # small: only the OpenAI part
pip install pydantic-ai                  # large: the usual providers and extras
```

## 4. Your first agent

`TestModel` is a pretend model. It has no AI, and it always gives the same answer:

```python
from pydantic_ai import Agent
from pydantic_ai.models.test import TestModel

agent = Agent(TestModel(custom_output_text="Rome"), instructions="Answer in one word.")

result = agent.run_sync("What is the capital of Italy?")
print(result.output)
print(result.usage.requests)
# -> Rome
# -> 1
```

| Method | Use it for |
|---|---|
| `await agent.run(...)` | Normal async code, such as FastAPI |
| `agent.run_sync(...)` | A script. It does not work inside async code |
| `agent.run_stream_events(...)` | A live answer, with tools. See [section 11](#11-streaming) |
| `agent.iter(...)` | Control of each step. You rarely need it |

An agent keeps nothing between two runs. So you can create it once and use it for many users.

## 5. Choose a model

The short form is `provider:model`. The key comes from an environment variable, such as `OPENAI_API_KEY`. (**Not run**)

```py
agent = Agent("openai:YOUR_MODEL")
result = await agent.run("Hello", model="anthropic:YOUR_MODEL")   # another model for one run
```

Each provider needs its extra, for example `pydantic-ai-slim[anthropic]`.

**A provider with an OpenAI-compatible API,** such as Together AI, needs its own address (**Not run**):

```py
from pydantic_ai.models.openai import OpenAIResponsesModel
from pydantic_ai.providers.openai import OpenAIProvider

model = OpenAIResponsesModel(
    "zai-org/GLM-5.3-Flash",
    provider=OpenAIProvider(base_url="https://api.together.ai/v1", api_key="..."),
)
```

`OpenAIResponsesModel` uses the Responses API. If the provider has only the older API, use `OpenAIChatModel`.

**Settings** work for an agent or for one run: `model_settings={"max_tokens": 2000, "temperature": 0.2}`. Not every model accepts every setting.

## 6. Instructions

```python
from datetime import date

helper = Agent(TestModel(), instructions="You are a calm assistant.")


@helper.instructions
def today() -> str:
    return f"Today is {date(2026, 12, 29)}."


result = helper.run_sync("Hello")
print(result.all_messages()[0].instructions)
# -> You are a calm assistant.
# ->
# -> Today is 2026-12-29.
```

- A function with `@agent.instructions` runs again for each run. Use it for things that change.
- **Use `instructions`, not `system_prompt`.** Old instructions do not stay in the history. An old system prompt does.
- **Never put text from users, files, or websites into the instructions.** The model obeys them. Such text belongs in the question or in a tool result.

## 7. Tools

```python
shop = Agent(TestModel(), instructions="Help the customer.")


@shop.tool_plain
def get_stock(title: str) -> int:
    """Return how many copies of a book are in stock.

    Args:
        title: The exact title of the book.
    """
    return 3


result = shop.run_sync("Do you have Dune?")
print(result.output)
print(result.usage.requests, result.usage.tool_calls)
# -> {"get_stock":3}
# -> 2 1
```

`TestModel` calls every tool once, and then shows the results. A real model decides itself.

- The name, the docstring, and the type hints describe the tool for the model.
- Pydantic checks the arguments. If they are wrong, the model gets the error and can try again.
- **Several calls can run at the same time.** If the order matters, use `@shop.tool_plain(sequential=True)`.
- The model wrote the arguments. Treat them like input from a stranger.

## 8. Give private things to a tool

A tool often needs the user or a database. The model must not choose them. Give them with `deps`, and read them from `RunContext`:

```python
from dataclasses import dataclass

from pydantic_ai import RunContext


@dataclass
class Deps:
    user_id: int
    orders: dict[int, list[str]]


orders_agent = Agent(TestModel(), deps_type=Deps)


@orders_agent.tool
def my_orders(ctx: RunContext[Deps]) -> list[str]:
    """List the orders of the customer."""
    return ctx.deps.orders.get(ctx.deps.user_id, [])


deps = Deps(user_id=1, orders={1: ["Dune"], 2: ["Emma"]})
print(orders_agent.run_sync("What did I buy?", deps=deps).output)
# -> {"my_orders":["Dune"]}
```

| Decorator | First argument |
|---|---|
| `@agent.tool` | `ctx: RunContext[Deps]` |
| `@agent.tool_plain` | Nothing special |

`deps_type` is a **class** and only helps your editor. The real object goes into `run(deps=...)`.

## 9. Checked output

```python
from pydantic import BaseModel, Field


class Review(BaseModel):
    title: str
    stars: int = Field(ge=1, le=5)


answer = TestModel(custom_output_args={"title": "Dune", "stars": 5})
reviewer = Agent(answer, output_type=Review)

review = reviewer.run_sync("Dune was great!").output
print(type(review).__name__, review.stars)
# -> Review 5
```

If the model answers with 9 stars, Pydantic AI sends the error back, and the model tries again. By default, it gets **one** second try.

| Output type | Result |
|---|---|
| `str` | Text. This is the default |
| `Review` | A checked object. The model writes it as a hidden tool call |
| `NativeOutput(Review)` | The provider forces the form. Not every model can do it |
| `PromptedOutput(Review)` | The form is only described in the text. The weakest choice |
| `[Review, str]` | One of both. So the model can also ask a question |
| `str \| None` | Text, or nothing. Without `None`, an empty answer starts a second try |

**The form is checked, but not the truth.** A correct object can still contain a wrong fact.

## 10. Conversations

An agent forgets everything. For the next question, give it the earlier messages:

```python
first = agent.run_sync("What is the capital of Italy?")
second = agent.run_sync("And of France?", message_history=first.all_messages())

print(len(first.all_messages()), len(second.all_messages()), len(second.new_messages()))
# -> 2 4 2
```

**Save and load** the messages as JSON:

```python
from pydantic_ai import ModelMessagesTypeAdapter

saved = second.all_messages_json()                          # bytes, for your database
loaded = ModelMessagesTypeAdapter.validate_json(saved)
print(loaded == second.all_messages())
# -> True
```

You can also save only the text, and build the messages yourself:

```python
from pydantic_ai import ModelRequest, ModelResponse, TextPart, UserPromptPart

history = [
    ModelRequest(parts=[UserPromptPart("My name is Asha.")]),
    ModelResponse(parts=[TextPart("Hello Asha!")]),
]
print(len(agent.run_sync("What is my name?", message_history=history).all_messages()))
# -> 4
```

- **Keep the history on your server.** If the browser sends it, a user can invent messages, tool calls, and even approvals. If you cannot avoid this, clean it with `sanitize_messages` from `pydantic_ai.messages`, but that does not make it true.
- **A long history costs money in every step.** Cut it, but keep a tool call and its result together.

## 11. Streaming

```python
import asyncio

from pydantic_ai import FunctionToolCallEvent, PartDeltaEvent, PartStartEvent, TextPartDelta


async def show():
    async with shop.run_stream_events("Do you have Dune?") as events:
        async for event in events:
            match event:
                case FunctionToolCallEvent():
                    print("tool:", event.part.tool_name)
                case PartStartEvent(part=TextPart(content=text)) | PartDeltaEvent(delta=TextPartDelta(content_delta=text)):
                    print("text:", repr(text))


asyncio.run(show())
# -> tool: get_stock
# -> text: ''
# -> text: '{"get_s'
# -> text: 'tock":3}'
```

- **Read both events for text.** The first piece can be in `PartStartEvent`. If you read only the deltas, you can lose the first word.
- The last event is `AgentRunResultEvent`. It has the full `result`.
- When you leave the `async with` block, the run stops. This is good for a Stop button.

**There is also `run_stream()`.** It is shorter, but it takes the first text as the final answer. If the model writes "Let me look" and then calls a tool, the answer can end there. So use `run_stream_events()` for an agent with tools.

## 12. Limits and time

A model can call tools again and again. Always set a limit:

```python
from pydantic_ai import UsageLimitExceeded, UsageLimits

try:
    shop.run_sync("Do you have Dune?", usage_limits=UsageLimits(request_limit=1))
except UsageLimitExceeded as error:
    print(str(error)[:59])
# -> The next request would exceed the request_limit of 1. Consi
```

| Limit | Stops |
|---|---|
| `request_limit` | Too many steps. The default is 50, which is a lot for a chat |
| `tool_calls_limit` | Too many tool calls |
| `output_tokens_limit`, `total_tokens_limit` | Too many tokens |
| `cost_limit` | Too much money. It needs a known price for the model |

**Time** has different limits, for different things:

| Setting | Limits |
|---|---|
| `agent.run(..., timeout=120)` | The **complete** run. The error is `RunTimedOut` |
| `model_settings={"timeout": 30}` | One try of one request. In a stream, the wait for **each piece** |
| `Agent(..., tool_timeout=10)` | One tool call. The model gets the error and can try again |

So `model_settings={"timeout": 30}` alone does not stop a slow stream. Use `timeout=` for the complete run.

A normal `def` tool runs in a thread, and Python cannot stop a thread. The run continues without it, but the function runs to its end.

## 13. Errors and second tries

Inside a tool, you choose what the model learns:

| In the tool | Result |
|---|---|
| `raise ModelRetry("...")` | The model gets the text and should **correct** its call. This uses one second try |
| `raise ToolFailed("...")` | The model learns that it did not work, and goes on. This uses no second try |
| Any other error | The full run stops, and the error reaches your code |

`FunctionModel` is a pretend model that you write yourself. This one makes a mistake, and then corrects it:

```python
from pydantic_ai import ModelRetry, ToolCallPart
from pydantic_ai.models.function import FunctionModel


def careless(messages, info):
    if len(messages) == 1:
        return ModelResponse(parts=[ToolCallPart("price", {"title": "Dun"})])
    last = messages[-1].parts[0]
    if last.outcome == "retried":
        print("The model reads:", last.content)
        return ModelResponse(parts=[ToolCallPart("price", {"title": "Dune"})])
    return ModelResponse(parts=[TextPart(f"It costs {last.content} euros.")])


prices = Agent(FunctionModel(careless), retries={"tools": 2})


@prices.tool_plain
def price(title: str) -> int:
    """Return the price of a book."""
    if title != "Dune":
        raise ModelRetry(f"No book {title!r}. Check the spelling.")
    return 12


print(prices.run_sync("How much is Dune?").output)
# -> The model reads: No book 'Dun'. Check the spelling.
# -> It costs 12 euros.
```

**In your own code,** catch these:

```text
AgentRunError                    the base of the errors below
├── RunCancelled
│   └── RunTimedOut              timeout= was reached
├── UsageLimitExceeded           a limit was reached
├── UnexpectedModelBehavior      no second try is left, or the answer has no sense
└── ModelAPIError                the provider failed: no connection, wrong key, rate limit
```

`UserError` means that your own code is wrong. Do not catch it. Fix it.

**Second tries exist in several places,** and they multiply. The OpenAI client also repeats a failed request by itself. Decide on one place for each kind of error.

## 14. Tools from an MCP server

An agent can use all tools of an [MCP server](mcp.md). Here the server is in the same process:

```python
from fastmcp import FastMCP
from pydantic_ai.mcp import MCPToolset

server = FastMCP("Shop")


@server.tool
def opening_hours() -> str:
    """Return the opening hours."""
    return "9 to 18"


guide = Agent(TestModel(), toolsets=[MCPToolset(server)])


async def ask():
    print((await guide.run("When are you open?")).output)


asyncio.run(ask())
# -> {"opening_hours":"9 to 18"}
```

It needs the extra `pydantic-ai-slim[mcp]`, or an installed `fastmcp`.

**A server with an address** (**Not run**). A function for `auth` gives each user their own token:

```py
toolset = MCPToolset("http://127.0.0.1:8000/mcp", auth=lambda ctx: ctx.deps.token)
```

- Two servers with the same tool names: `toolset.prefixed("shop")`.
- Connect only to servers that you trust. Their descriptions and results go to your model.
- To write such a server in FastAPI, see the [FastAPI and MCP notes](fastapi-mcp.md).

## 15. Ask a person first

For an action such as delete, send, or pay, the run can stop and wait for a yes:

```python
from pydantic_ai import DeferredToolRequests, DeferredToolResults, ToolDenied

cleaner = Agent(TestModel(), output_type=[str, DeferredToolRequests])


@cleaner.tool_plain(requires_approval=True)
def delete_file(name: str) -> str:
    """Delete a file."""
    return f"Deleted {name}"


stopped = cleaner.run_sync("Clean up")
call = stopped.output.approvals[0]
print(call.tool_name, call.args)

decision = DeferredToolResults(approvals={call.tool_call_id: ToolDenied("The user said no.")})
finished = cleaner.run_sync(message_history=stopped.all_messages(), deferred_tool_results=decision)
print(finished.output)
# -> delete_file {'name': 'a'}
# -> {"delete_file":"The user said no."}
```

For a yes, use `True`. Show the person the **real arguments**, not a summary by the model.

**An approval is not a permission check.** The tool must still check that this user can delete this file.

## 16. Several agents

| Way | How | Use it when |
|---|---|---|
| One after the other | Your code runs agent A, then agent B | You know the order |
| An agent as a tool | A tool runs another agent | The model must decide |

```python
writer = Agent(TestModel(custom_output_text="A short summary."))
boss = Agent(TestModel())


@boss.tool
async def summarize(ctx: RunContext, text: str) -> str:
    """Summarize a text."""
    return (await writer.run(text, usage=ctx.usage)).output


result = boss.run_sync("Summarize this")
print(result.output, result.usage.requests)
# -> {"summarize":"A short summary."} 3
```

`usage=ctx.usage` counts both agents together, so one limit covers both.

**Start with one agent.** Each extra agent costs more time and money, and it sees only what you give it. Add one when a job needs other tools, another model, or other instructions.

## 17. Tests

| Tool | Use it for |
|---|---|
| `TestModel` | Does my code work? It calls all tools with simple values |
| `FunctionModel` | One exact situation, such as a wrong tool call |
| `agent.override(model=...)` | Change the model inside your app, without a change in the code |
| `ALLOW_MODEL_REQUESTS = False` | Stop real requests in tests, so they cannot cost money |

```python
from pydantic_ai import capture_run_messages, models

models.ALLOW_MODEL_REQUESTS = False


def answer_customer(question: str) -> str:  # a function of your app
    return shop.run_sync(question).output


def test_answer():
    with shop.override(model=TestModel(custom_output_text="Yes")), capture_run_messages() as messages:
        assert answer_customer("Do you have Dune?") == "Yes"
    assert messages[1].parts[0].tool_name == "get_stock"


test_answer()
print("ok")
# -> ok
```

`ALLOW_MODEL_REQUESTS` stops the built-in models of Pydantic AI. Your own code that calls a provider directly is not covered.

**These tests check your code, not the quality of the answers.** For quality, use real questions with a real model. [Pydantic Evals](https://pydantic.dev/docs/ai/evals/evals/) helps with that.

## 18. Common mistakes

| Mistake | Result | Do this |
|---|---|---|
| `run_sync()` in an async function | An error | `await agent.run()` |
| `user_id` as a tool argument | The model can choose the user | `ctx.deps.user_id` |
| Only `PartDeltaEvent` in a stream | The first word can be missing | Read `PartStartEvent` too |
| `run_stream()` for an agent with tools | The answer can end too early | `run_stream_events()` |
| No `request_limit` | Up to 50 paid steps | `UsageLimits(request_limit=6)` |
| Only the request `timeout` | A slow stream runs for minutes | `run(..., timeout=120)` |
| A normal error in a tool | The full run stops | `ModelRetry` or `ToolFailed` |
| `output_type=str` when silence is fine | A second paid request | `str \| None` |
| File text in the instructions | The model obeys the file | Put it into a tool result |
| History from the browser | A user can invent messages | Load it from your database |
| Tests with a real key | They cost money | `TestModel` |

## 19. Old code: do not copy

| Old | Now |
|---|---|
| `result.data`, `result_type=` | `result.output`, `output_type=` |
| `result.usage()` | `result.usage` |
| `MCPServerStdio`, `MCPServerStreamableHTTP`, `mcp_servers=` | `MCPToolset`, `toolsets=` |
| `isinstance(part, RetryPromptPart)` | `is_retry(part)` from `pydantic_ai.messages`. The old check now finds nothing, and gives no error |
| `OpenAIModel` | `OpenAIResponsesModel` or `OpenAIChatModel` |
| `system_prompt=` for normal use | `instructions=` |

A new version comes almost every week. **Pin the exact version,** and read the [upgrade guide](https://pydantic.dev/docs/ai/project/changelog/) before you change it.

## 20. How Xinra uses it

| Part | Where |
|---|---|
| The chat agent, its tools, and the stream | [`orchestrator/chat.py`](../../backend/app/orchestrator/chat.py) |
| The book summaries | [`services/summaries.py`](../../backend/app/services/summaries.py) |
| The model, its settings, and its errors | [`adapters/openai_chat.py`](../../backend/app/adapters/openai_chat.py) |
| `CountedModel`, which saves the cost of each request | [`services/costs.py`](../../backend/app/services/costs.py) |
| The pretend provider for the tests | [`tests/fake_model.py`](../../backend/tests/fake_model.py) |

**Choices, and the reasons:**

| Choice | Reason |
|---|---|
| `run_stream_events()` | The chat shows text and tool calls while they happen |
| At most 6 steps and 120 seconds | One question cannot become expensive |
| In the last step, `tool_choice` is `none` | The user gets an answer, not a limit error |
| The first step must search, in a chat about one book | Without the text, the model invents facts |
| `sequential=True` for each tool | The passage numbers must follow the order of the calls |
| `output_type=str \| None` | An empty answer does not start a second paid request |
| Tools through `Tool.from_schema`, not `MCPToolset` | Xinra hides the book ID, counts the searches, and collects the sources in between |
| Only the text of old messages goes back to the model | Old passages would make each step expensive |
| `CountedModel` around the real model | Each request is saved, also when the run fails later |
| The tests replace the provider, not the model | The real Pydantic AI code runs in the tests |
| `BANNER_ENABLED = False` | The start banner also asks the internet for new versions |

## 21. Official links

| Topic | Link |
|---|---|
| Agents | <https://pydantic.dev/docs/ai/core-concepts/agent/> |
| Dependencies | <https://pydantic.dev/docs/ai/core-concepts/dependencies/> |
| Output | <https://pydantic.dev/docs/ai/core-concepts/output/> |
| Message history | <https://pydantic.dev/docs/ai/core-concepts/message-history/> |
| Second tries | <https://pydantic.dev/docs/ai/core-concepts/retries/> |
| Time limits | <https://pydantic.dev/docs/ai/core-concepts/timeouts/> |
| Tools | <https://pydantic.dev/docs/ai/tools-toolsets/tools/> |
| More about tools | <https://pydantic.dev/docs/ai/tools-toolsets/tools-advanced/> |
| Approval by a person | <https://pydantic.dev/docs/ai/tools-toolsets/deferred-tools/> |
| MCP client | <https://pydantic.dev/docs/ai/mcp/client/> |
| Several agents | <https://pydantic.dev/docs/ai/guides/multi-agent-applications/> |
| Tests | <https://pydantic.dev/docs/ai/testing/> |
| Problems and solutions | <https://pydantic.dev/docs/ai/overview/troubleshooting/> |
| Upgrade guide | <https://pydantic.dev/docs/ai/project/changelog/> |
