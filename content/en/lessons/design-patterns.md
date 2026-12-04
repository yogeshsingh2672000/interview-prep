---
title: Design Patterns for AI Backends
summary: Recognize, implement and justify the patterns interviewers ask about (Strategy, Factory, Adapter, Facade, Decorator, Observer, Singleton, DI, Builder, Chain of Responsibility, Repository), each with LLM-backend code and a "when not to use it".
week: 5
order: 2
minutes: 35
tags: [design-patterns, python, typescript, architecture]
---

## What patterns are (and aren't)

A design pattern is a **named, reusable solution to a recurring design problem**. The value is mostly **vocabulary**: saying "wrap each vendor SDK in an adapter and pick one with a factory" communicates a whole design in one sentence.

Patterns are not goals. Interviewers are impressed when you can say **what problem a pattern solved in your code, and when you'd skip it**. They're unimpressed by an `AbstractSingletonProxyFactoryBean`.

The classic "Gang of Four" (GoF) book groups them into three families:

| Family | Concerned with | Patterns in this lesson |
|---|---|---|
| **Creational** | How objects get created | Factory (+ registry), Singleton, Builder |
| **Structural** | How objects are composed | Adapter, Facade, Decorator |
| **Behavioral** | How objects interact and divide work | Strategy, Observer, Chain of Responsibility |
| *Architectural (not GoF)* | How the application is wired | Dependency Injection, Repository |

Most of them show up together in one realistic LLM gateway:

```mermaid
flowchart LR
    R["API request"] --> M["Middleware: auth, guardrail, cache (Chain of Responsibility)"]
    M --> G["LLMGateway.ask (Facade)"]
    G --> F["Provider registry (Factory)"]
    F --> S["Selected provider (Strategy)"]
    S --> D["Retry and cache wrappers (Decorator)"]
    D --> A["Vendor SDK wrapper (Adapter)"]
    G --> E["EventBus: usage, errors (Observer)"]
```

::video{id="tv-_1er1mWI" title="10 Design Patterns Explained in 10 Minutes — Fireship"}

## Strategy

**Problem:** you have several interchangeable ways to do one thing (chunking, retrieval, choosing a model), and you want to switch between them without `if/elif` chains spread through your code.

**Solution:** put each algorithm behind the same interface and pass the one you want in. In Python, a strategy is often just a **function**.

```python
from typing import Callable

ChunkStrategy = Callable[[str], list[str]]


def fixed_size(text: str, size: int = 800, overlap: int = 100) -> list[str]:
    step = size - overlap
    return [text[i:i + size] for i in range(0, max(len(text) - overlap, 1), step)] if text else []


def by_paragraph(text: str) -> list[str]:
    return [p.strip() for p in text.split("\n\n") if p.strip()]


class Ingestor:
    def __init__(self, chunker: ChunkStrategy):
        self.chunker = chunker

    def ingest(self, doc: str) -> list[str]:
        return self.chunker(doc)


paragraph_ingestor = Ingestor(by_paragraph)
small_chunk_ingestor = Ingestor(lambda t: fixed_size(t, size=400, overlap=50))
```

**In your stack:** the `LLMProvider` interface from [OOP and polymorphism](lesson:oop-polymorphism-solid) is the strategy pattern: super-agent picks Bedrock, OpenAI or Ollama behind one interface. Your W8 eval harness will compare chunking strategies exactly like this.

**When not to use it:** when there's only one algorithm and no realistic second one. An interface with one implementation forever is just indirection.

::video{id="n2b_Cxh20Fw" title="How to Implement the Strategy Design Pattern in Python — ArjanCodes"}

## Factory (and the registry variant)

**Problem:** the code that *uses* an object shouldn't need to know *which concrete class to build* or how. The choice depends on config ("provider: bedrock") or input (file type).

**Solution:** one function or class owns construction. The **registry** variant lets new classes register themselves, so even the factory never changes (open/closed).

```python
PROVIDERS: dict[str, type] = {}


def register(name: str):
    def decorator(cls: type) -> type:
        PROVIDERS[name] = cls
        return cls
    return decorator


@register("openai")
class OpenAIProvider:
    def __init__(self, model: str):
        self.model = model


@register("bedrock")
class BedrockProvider:
    def __init__(self, model: str, region: str = "us-east-1"):
        self.model, self.region = model, region


def create_provider(name: str, **kwargs):
    try:
        cls = PROVIDERS[name]
    except KeyError:
        raise ValueError(f"unknown provider {name!r}; known: {sorted(PROVIDERS)}") from None
    return cls(**kwargs)


provider = create_provider("bedrock", model="my-model-id")
```

Auto-discovery with `__init_subclass__`: every subclass registers itself the moment it's defined.

```python
class BaseTool:
    registry: dict[str, type["BaseTool"]] = {}
    name: str

    def __init_subclass__(cls, **kwargs):
        super().__init_subclass__(**kwargs)
        BaseTool.registry[cls.name] = cls


class WebSearch(BaseTool):
    name = "web_search"


print(BaseTool.registry)  # {'web_search': <class '__main__.WebSearch'>}
```

**In your stack:** super-agent choosing the provider from config at startup; self-learning-agent discovering `BaseTool` subclasses. Check which mechanism each one actually uses.

**When not to use it:** when the caller always knows the class. `OpenAIProvider(model)` is clearer than `create_provider("openai", ...)` if nothing is configurable.

## Adapter

**Problem:** a third-party API has the wrong *shape* for your code: different method names, response formats or error types. You don't want vendor shapes leaking everywhere.

**Solution:** a thin class that implements **your** interface by translating to and from **theirs**.

```python
# pip install azure-ai-textanalytics
from typing import Protocol

from azure.ai.textanalytics import TextAnalyticsClient
from azure.core.credentials import AzureKeyCredential


class SentimentScorer(Protocol):
    def score(self, text: str) -> float: ...  # -1.0 (negative) to 1.0 (positive)


class AzureSentimentAdapter:
    """Translates Azure AI Language's response shape into our SentimentScorer contract."""

    def __init__(self, endpoint: str, key: str):
        self._client = TextAnalyticsClient(endpoint, AzureKeyCredential(key))

    def score(self, text: str) -> float:
        result = self._client.analyze_sentiment([text])[0]
        if result.is_error:
            raise RuntimeError(result.error.message)
        s = result.confidence_scores  # positive / neutral / negative, each 0..1
        return s.positive - s.negative
```

**In your stack:** every class in the `LLMProvider` example is an adapter (it maps `Message` to OpenAI's dicts, Anthropic's separate `system` field, Bedrock's `content` blocks). At Tern, Azure AI Language, OpenAI and Gemini return completely different response shapes, and adapters are what make them comparable.

**When not to use it:** if you use one vendor in one place and its types are fine, wrapping it adds a layer to maintain for no benefit.

## Facade

**Problem:** callers need one simple operation, but doing it touches many subsystems (provider choice, retries, caching, token accounting, tracing).

**Solution:** one class with a small, friendly API that coordinates the subsystems behind it.

```python
class LLMGateway:
    """Facade: route handlers call ask(). They never see providers, caches or metrics."""

    def __init__(self, providers: dict, cache, metrics):
        self._providers, self._cache, self._metrics = providers, cache, metrics

    async def ask(self, prompt: str, task: str = "chat") -> str:
        if (hit := self._cache.get((task, prompt))) is not None:
            return hit
        provider = self._providers["cheap" if task == "classify" else "smart"]
        result = await provider.complete([Message("user", prompt)])
        self._metrics.record(task, result.input_tokens, result.output_tokens)
        self._cache[(task, prompt)] = result.text
        return result.text
```

**Adapter vs Facade:** an adapter changes **one** interface into another expected interface. A facade gives a **simpler** interface over **many** components.

**When not to use it:** don't let a facade become a "god object" that everything depends on and every change touches. Keep it thin: it coordinates, it doesn't contain the business logic.

## Decorator

Python has two meanings of "decorator", and interviewers like checking that you know both.

| | Python `@decorator` | GoF Decorator pattern |
|---|---|---|
| Wraps | A **function** (or class), at definition time | An **object**, at runtime |
| Mechanism | `f = deco(f)`: a higher-order function | A wrapper class implementing the **same interface** and holding the inner object |
| Stacking | Fixed in source code | Composed dynamically: `Caching(Retrying(OpenAI()))` |
| Example | `@retry`, `@lru_cache`, `@app.get("/")` | `CachingProvider(provider)`, `LoggingProvider(provider)` |

Both solve the same problem: **adding behaviour (retries, caching, timing, logging) without modifying the wrapped code.**

```python
import functools
import logging
import time

log = logging.getLogger(__name__)


def timed(fn):
    @functools.wraps(fn)  # keep the name and docstring of the wrapped function
    async def wrapper(*args, **kwargs):
        t0 = time.perf_counter()
        try:
            return await fn(*args, **kwargs)
        finally:
            log.info("%s took %.0fms", fn.__name__, (time.perf_counter() - t0) * 1000)
    return wrapper


@timed
async def summarize(text: str) -> str:
    ...
```

The GoF version, in TypeScript, where it's the more natural form:

```ts
interface LLMProvider {
  readonly name: string;
  complete(prompt: string): Promise<string>;
}

class LoggingProvider implements LLMProvider {
  readonly name: string;
  constructor(private inner: LLMProvider) {
    this.name = `logged(${inner.name})`;
  }
  async complete(prompt: string): Promise<string> {
    const t0 = Date.now();
    try {
      return await this.inner.complete(prompt);
    } finally {
      console.log(`${this.inner.name} took ${Date.now() - t0}ms`);
    }
  }
}
```

The full retry-with-exponential-backoff decorator is built step by step in [Python runtime](lesson:python-runtime). `CachingProvider` and `FallbackProvider` are in the OOP lesson.

**When not to use it:** deep stacks of decorators make stack traces and debugging painful, and order matters: `@retry` outside `@cache` behaves differently from the reverse.

:::warning[The async caching trap]
`functools.lru_cache` on an `async def` caches the **coroutine object**, not its result. The second call gets an already-awaited coroutine and raises `RuntimeError: cannot reuse already awaited coroutine`. Use an async-aware cache (a dict keyed by arguments inside an async wrapper, or a library), or cache at the provider level like `CachingProvider`.
:::

## Observer and pub/sub

**Problem:** when something happens (a model goes down, an interview finishes), several independent parts must react: Slack alert, status page, email, metrics. The thing that detects the event shouldn't know about all of them.

**Solution:** subscribers register interest, and the subject notifies all of them.

```python
import asyncio
import logging
from collections import defaultdict
from typing import Awaitable, Callable

log = logging.getLogger(__name__)
Handler = Callable[[dict], Awaitable[None]]


class EventBus:
    def __init__(self):
        self._subs: dict[str, list[Handler]] = defaultdict(list)

    def subscribe(self, event: str, handler: Handler) -> None:
        self._subs[event].append(handler)

    async def publish(self, event: str, payload: dict) -> None:
        results = await asyncio.gather(*(h(payload) for h in self._subs[event]),
                                       return_exceptions=True)
        for r in results:
            if isinstance(r, Exception):  # one failing subscriber must not break the others
                log.error("subscriber failed: %r", r)


async def notify_slack(e: dict) -> None:
    print(f"[slack] {e['model']} is {e['status']}")


async def update_status_page(e: dict) -> None:
    print(f"[status] {e['model']} -> {e['status']}")


async def main():
    bus = EventBus()
    bus.subscribe("model.status", notify_slack)
    bus.subscribe("model.status", update_status_page)
    await bus.publish("model.status", {"model": "provider-x", "status": "down"})

asyncio.run(main())
```

In Node, `EventEmitter` is the built-in observer. Note that its listeners run **synchronously**, in registration order:

```ts
import { EventEmitter } from 'node:events';

type StatusChange = { model: string; status: 'up' | 'degraded' | 'down' };

const monitor = new EventEmitter();
monitor.on('status', (e: StatusChange) => console.log(`[slack] ${e.model} is ${e.status}`));
monitor.on('status', (e: StatusChange) => console.log(`[ws] broadcast ${e.model}`));
monitor.emit('status', { model: 'provider-x', status: 'down' } satisfies StatusChange);
```

| | Observer | Pub/sub |
|---|---|---|
| Who knows whom | The subject holds a list of its observers | Publishers and subscribers know only a **topic**, with a broker in between |
| Where | In-process | Across processes and services |
| Delivery | Direct function calls | Via a broker: Redis pub/sub, SNS, EventBridge, Kafka |
| Failure handling | Your code | Broker features: retries, DLQs, durability (depending on the broker) |

:::yourwork[Relate outage notifier]
Your Relate notifier (realtime-downtime-structured-alerts-server) notifies subscribers when a model's status changes. That's the observer pattern. Check: is it an in-process emitter, or does it go through Redis, SNS or WebSockets (which makes it pub/sub)? What happens if one subscriber's webhook hangs? Does it block the others, and is there a timeout or retry? Those are exactly the follow-up questions you'll get.
:::

**When not to use it:** for a single, required reaction, a direct call is clearer. Event-driven flows are harder to trace ("who handles this event?"), and in-process observers lose events on a crash.

## Singleton (and why it's often an anti-pattern)

**Problem:** you want exactly one shared instance: config, a connection pool, an SDK client.

The GoF approach overrides construction so that `Config()` always returns the same object. **In Python you rarely need that**, because **modules are singletons**: a module is executed once, then cached in `sys.modules`.

```python
# settings.py: the idiomatic Python "singleton"
import os
from functools import lru_cache


class Settings:
    def __init__(self):
        self.llm_provider = os.environ.get("LLM_PROVIDER", "openai")
        self.llm_model = os.environ.get("LLM_MODEL", "")


@lru_cache  # built once, on first call: lazy, and replaceable in tests via cache_clear()
def get_settings() -> Settings:
    return Settings()
```

The Next.js version of the same problem: hot reload in dev re-executes modules, which creates a new database client each time. The common fix caches it on `globalThis`:

```ts
import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };
export const prisma = globalForPrisma.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
```

**Why it's considered an anti-pattern:**
- It is **hidden global state**: any function can reach it, so dependencies are invisible in signatures.
- It is **hard to test**: you can't easily give one test a fake while another gets the real thing.
- **Import-time side effects**: connecting to a DB when a module is imported slows cold starts and breaks tests.
- Shared mutable state across threads or tasks invites race conditions.

**When it's fine:** stateless or thread-safe shared resources, like an HTTP connection pool or an SDK client. In **AWS Lambda**, create SDK clients *outside* the handler so warm invocations reuse them. That's a deliberate, sensible singleton.

## Dependency Injection (DI)

**Problem:** if a class builds its own dependencies (`self.llm = AsyncOpenAI()`), you can't swap them for tests, other environments or other vendors.

**Solution:** pass dependencies **in**, usually through the constructor. The object declares what it needs, and something outside (your `main`, a framework, a container) wires it up.

FastAPI has DI built in with `Depends`, and `dependency_overrides` makes testing with fakes trivial:

```python
# pip install fastapi httpx
import os

from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel

app = FastAPI()


class SummarizeIn(BaseModel):
    text: str


def get_provider():
    return create_provider(os.environ.get("LLM_PROVIDER", "openai"),
                           model=os.environ.get("LLM_MODEL", ""))


@app.post("/summarize")
async def summarize(body: SummarizeIn, provider=Depends(get_provider)):
    result = await provider.complete([Message("user", f"Summarize:\n{body.text}")])
    return {"summary": result.text}


def test_summarize_with_fake():
    app.dependency_overrides[get_provider] = lambda: FakeProvider(reply="short summary")
    try:
        r = TestClient(app).post("/summarize", json={"text": "a very long document"})
        assert r.json() == {"summary": "short summary"}
    finally:
        app.dependency_overrides.clear()
```

(`create_provider`, `Message` and `FakeProvider` come from the earlier examples. In production you'd cache `get_provider` so the client isn't rebuilt on every request.)

**When not to use it:** heavyweight DI *containers* (auto-wiring frameworks) are usually overkill in Python and TypeScript. Plain constructor parameters plus one composition root (`main.py`) cover 95% of needs.

::video{id="2ejbLVkCndI" title="Dependency INVERSION vs Dependency INJECTION in Python — ArjanCodes"}

## Builder

**Problem:** constructing a complex object step by step, with optional parts, ordering rules and validation. A prompt with a system message, few-shot examples, retrieved context (under a size budget) and a question is a perfect case.

```python
class PromptBuilder:
    def __init__(self):
        self._system: list[str] = []
        self._examples: list[tuple[str, str]] = []
        self._context: list[str] = []
        self._question: str | None = None

    def system(self, text: str) -> "PromptBuilder":
        self._system.append(text)
        return self  # returning self enables chaining

    def example(self, question: str, answer: str) -> "PromptBuilder":
        self._examples.append((question, answer))
        return self

    def context(self, chunks: list[str], max_chars: int = 6000) -> "PromptBuilder":
        used = 0
        for c in chunks:  # stop before blowing the context budget
            if used + len(c) > max_chars:
                break
            self._context.append(c)
            used += len(c)
        return self

    def question(self, q: str) -> "PromptBuilder":
        self._question = q
        return self

    def build(self) -> list[dict]:
        if not self._question:
            raise ValueError("question is required")
        messages = [{"role": "system", "content": "\n".join(self._system)}] if self._system else []
        for q, a in self._examples:
            messages += [{"role": "user", "content": q}, {"role": "assistant", "content": a}]
        ctx = "\n\n".join(f"<doc>{c}</doc>" for c in self._context)
        user = f"Context:\n{ctx}\n\nQuestion: {self._question}" if ctx else self._question
        return messages + [{"role": "user", "content": user}]


messages = (PromptBuilder()
            .system("Answer only from the context. Say 'not found' otherwise.")
            .context(["Leave policy: 24 days per year.", "WFH: 2 days per week."])
            .question("How many leave days do I get?")
            .build())
```

**In your stack:** the MeitY RAG assistant assembles history, retrieved chunks and instructions. A builder keeps that logic in one tested place instead of f-strings scattered across handlers.

**When not to use it:** for simple objects, Python keyword arguments and dataclasses already give you named, optional parameters. A builder for a three-field object is ceremony.

## Chain of Responsibility

**Problem:** a request passes through a series of steps, and any step may **handle it and stop**, or **pass it on**: authentication, guardrails, cache lookup, routing, then finally the LLM.

**Solution:** each handler gets the request and a `next` function. Express middleware (`(req, res, next)`) is exactly this pattern.

```python
import asyncio
from functools import partial
from typing import Awaitable, Callable

Handler = Callable[[str], Awaitable[str]]


async def block_injection(prompt: str, nxt: Handler) -> str:
    if "ignore previous instructions" in prompt.lower():
        return "Sorry, I can't help with that."  # handled: the chain stops here
    return await nxt(prompt)


CACHE: dict[str, str] = {}


async def cache(prompt: str, nxt: Handler) -> str:
    if prompt not in CACHE:
        CACHE[prompt] = await nxt(prompt)
    return CACHE[prompt]


async def greeting_router(prompt: str, nxt: Handler) -> str:
    if prompt.strip().lower() in {"hi", "hello", "thanks"}:
        return "Hello! Ask me anything about the documents."  # skip the expensive RAG call
    return await nxt(prompt)


async def call_llm(prompt: str) -> str:
    return f"LLM answer to: {prompt}"


def build_chain(middlewares, final: Handler) -> Handler:
    handler = final
    for mw in reversed(middlewares):
        handler = partial(mw, nxt=handler)
    return handler


pipeline = build_chain([block_injection, cache, greeting_router], call_llm)
print(asyncio.run(pipeline("hello")))  # answered by the router; the LLM is never called
```

**In your stack:** the MeitY intent router (greeting / harmful / real question) short-circuits before retrieval, which is chain-of-responsibility thinking. LangChain's `prompt | model | parser` pipe is a related idea, a pipeline, where every step always runs.

**When not to use it:** when the order of steps is fixed and nothing short-circuits, a plain sequence of function calls is easier to read and debug.

## Repository

**Problem:** business logic tangled with SQL makes it hard to test, and couples you to one database.

**Solution:** a collection-like interface (`get`, `add`, `list_for_candidate`) that hides persistence. Business code talks to the repository. Tests use an in-memory version.

```python
from dataclasses import dataclass
from typing import Protocol


@dataclass
class Interview:
    id: str
    candidate_id: str
    status: str


class InterviewRepository(Protocol):
    def get(self, interview_id: str) -> Interview | None: ...
    def add(self, interview: Interview) -> None: ...
    def list_for_candidate(self, candidate_id: str) -> list[Interview]: ...


class PostgresInterviewRepository:
    def __init__(self, conn):  # a psycopg 3 connection
        self.conn = conn

    def get(self, interview_id: str) -> Interview | None:
        row = self.conn.execute(
            "SELECT id, candidate_id, status FROM interviews WHERE id = %s", (interview_id,)
        ).fetchone()
        return Interview(*row) if row else None

    def add(self, interview: Interview) -> None:
        self.conn.execute(
            "INSERT INTO interviews (id, candidate_id, status) VALUES (%s, %s, %s)",
            (interview.id, interview.candidate_id, interview.status),
        )

    def list_for_candidate(self, candidate_id: str) -> list[Interview]:
        rows = self.conn.execute(
            "SELECT id, candidate_id, status FROM interviews WHERE candidate_id = %s ORDER BY id",
            (candidate_id,),
        ).fetchall()
        return [Interview(*r) for r in rows]


class InMemoryInterviewRepository:
    def __init__(self):
        self._items: dict[str, Interview] = {}

    def get(self, interview_id: str) -> Interview | None:
        return self._items.get(interview_id)

    def add(self, interview: Interview) -> None:
        self._items[interview.id] = interview

    def list_for_candidate(self, candidate_id: str) -> list[Interview]:
        return [i for i in self._items.values() if i.candidate_id == candidate_id]
```

**When not to use it:** in a small CRUD app where your ORM (Prisma, SQLAlchemy, Django) already acts as a repository, wrapping it again adds boilerplate. Don't build "generic repositories" that only re-expose every ORM method. Expose the queries your domain actually needs.

:::interview[Which design patterns have you used in production?]
"The ones I actually lean on are strategy, factory, adapter and decorator, usually together. In my super-agent project each LLM vendor is wrapped in an adapter implementing one provider interface, which is the strategy. A factory builds the right one from config at startup. Cross-cutting behaviour like retries, caching and fallback lives in wrappers that implement the same interface, so they stack: that's the decorator pattern, which keeps vendor code free of retry logic. For notifications, my outage notifier uses the observer pattern, so Slack, the status page and email are independent subscribers. And I use constructor injection everywhere, so tests swap in a fake provider. I'm also careful about singletons. I keep shared SDK clients at module level, which is fine for stateless clients, but I avoid global mutable state because it makes testing painful."
:::

## Summary table

| Pattern | One-line use case in an AI backend |
|---|---|
| Strategy | Swap chunking strategies or LLM providers behind one interface |
| Factory (+ registry) | Build the right provider or tool from a config string. New classes self-register |
| Adapter | Wrap Azure, OpenAI and Gemini SDK responses into your own types |
| Facade | `LLMGateway.ask()` hides routing, caching, retries and metrics |
| Decorator | `@retry` and `@timed` on functions. `CachingProvider(provider)` on objects |
| Observer / pub-sub | Model status changes notify Slack, the status page and email independently |
| Singleton | One SDK client or settings object per process (module-level, not GoF) |
| Dependency Injection | Pass providers and repositories in. FastAPI `Depends` with overrides for tests |
| Builder | Assemble prompts from system text, examples, budgeted context and question |
| Chain of Responsibility | Guardrail, then cache, then router, then LLM. Any step may answer and stop |
| Repository | `InterviewRepository` over Postgres in prod, in-memory in tests |

## Check yourself

:::question[What's the difference between Strategy and Factory?]
Strategy is behavioural: several interchangeable algorithms behind one interface, chosen and swapped by the caller, such as LLM providers or chunkers. Factory is creational: it encapsulates *which* concrete class to instantiate and how, often from config. They're often used together: the factory builds the strategy object, and the rest of the code uses it through the interface.
:::

:::question[Adapter vs Facade vs Decorator?]
All three wrap something. An adapter converts one interface into another that your code expects, like Azure's sentiment response into a `score()` method. A facade puts a simpler interface over a whole subsystem, like `LLMGateway.ask()` over routing, caching and metrics. A decorator keeps the *same* interface and adds behaviour, like caching or retries around a provider.
:::

:::question[What's the difference between a Python decorator and the GoF Decorator pattern?]
A Python decorator is syntax for wrapping a function or class at definition time: `@deco` means `f = deco(f)`. The GoF decorator wraps an object at runtime with another object implementing the same interface, so wrappers can be stacked dynamically, like `Caching(Retrying(provider))`. Both add behaviour without modifying the original code.
:::

:::question[Why is Singleton often called an anti-pattern? What do you use instead in Python?]
It's hidden global state: dependencies don't appear in function signatures, tests can't easily substitute fakes, and import-time side effects and shared mutable state cause bugs. In Python I rely on modules being cached, so I use a module-level instance or an `lru_cache`'d getter like `get_settings()`, and pass things in via dependency injection where testability matters. Shared stateless clients (like SDK clients in Lambda) are a fine exception.
:::

:::question[Observer vs pub/sub?]
In the observer pattern the subject directly holds and calls its observers, in-process, as with Node's EventEmitter. In pub/sub, publishers and subscribers are decoupled by a broker and only share a topic name: SNS, Redis pub/sub, Kafka. That works across services and can add durability and retries, at the cost of operational complexity.
:::

:::question[How does dependency injection help testing in FastAPI?]
Endpoints declare dependencies with `Depends(get_provider)` instead of constructing clients inside. In tests, `app.dependency_overrides[get_provider] = lambda: FakeProvider(...)` swaps in a deterministic fake without patching imports. The endpoint logic is then tested quickly, offline and for free.
:::

:::question[Give an example of Chain of Responsibility in your work.]
An LLM request pipeline where each handler can answer and stop, or pass the request on: a guardrail blocks obvious injection attempts, a cache returns repeated answers, a router answers greetings directly, and only then does the expensive RAG call happen. Express middleware with `next()` is the same pattern. The MeitY intent router short-circuiting greetings and harmful queries is the closest real example from my work.
:::

:::question[When would you NOT use the Repository pattern?]
In a small CRUD service where the ORM already provides a clean, testable data-access layer, an extra repository just duplicates methods. It earns its keep when domain logic is substantial, when you want fast in-memory tests, or when you need to hide complex queries or swap storage. Even then, expose domain-specific queries rather than a generic CRUD wrapper.
:::

## Say it out loud

1. Pick three patterns and explain where each appears in super-agent, Relate or the MeitY assistant. Be honest where you're describing how it *should* be.
2. Draw the LLM gateway diagram from memory and name the pattern at each box.
3. Argue against a singleton database client in a code review, then argue for a module-level SDK client in a Lambda.
