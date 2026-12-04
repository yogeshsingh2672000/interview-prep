---
title: OOP, Polymorphism and SOLID (with real LLM code)
summary: Explain the four pillars and all three kinds of polymorphism with production examples, build an LLMProvider abstraction, and give a confident 90-second answer to "Give me a real use case of polymorphism".
week: 5
order: 1
minutes: 35
tags: [oop, polymorphism, solid, python, typescript, design]
---

## Why "Animal → Dog" lost you points

When an interviewer asks about polymorphism, they aren't checking whether you've read a textbook. They want to know whether **you have used it to solve a real problem**. "Dog and Cat both override `speak()`" proves only that you remember chapter 7. "Our pipeline called `provider.complete()` and didn't care whether OpenAI, Bedrock or a test fake was behind it" proves you've designed software.

You already have these examples: super-agent's provider abstraction, the Tern multi-provider audio analysis, and self-learning-agent's pluggable tools. This lesson gives you the vocabulary to name them, and the code to back them up.

::video{id="pTB0EiLXUC8" title="Object-Oriented Programming, Simplified — Programming with Mosh"}

## The four pillars, with production examples

### 1. Encapsulation: protect invariants behind methods

Bundle data with the methods that guard it, so the object **can't be put into an invalid state** from outside. The point isn't "private variables". It is keeping a rule true.

```python
class TokenBudget:
    """Tracks LLM token spend for one request. Invariant: used <= limit."""

    def __init__(self, limit: int):
        self._limit = limit  # leading underscore = "internal" (a convention, not enforced)
        self._used = 0

    @property
    def remaining(self) -> int:
        return self._limit - self._used

    def charge(self, tokens: int) -> None:
        if tokens < 0:
            raise ValueError("tokens must be non-negative")
        if tokens > self.remaining:
            raise RuntimeError(f"budget exceeded: need {tokens}, have {self.remaining}")
        self._used += tokens
```

```ts
class TokenBudget {
  #used = 0; // '#' = truly private at runtime. 'private' is compile-time only.
  constructor(private readonly limit: number) {}

  get remaining(): number {
    return this.limit - this.#used;
  }

  charge(tokens: number): void {
    if (tokens < 0) throw new Error('tokens must be non-negative');
    if (tokens > this.remaining) throw new Error(`budget exceeded: need ${tokens}`);
    this.#used += tokens;
  }
}
```

Nobody can write `budget._used = -1000` *by accident* and get free tokens. Every change goes through `charge`, which enforces the rule.

### 2. Abstraction: expose *what*, hide *how*

Callers depend on a small, meaningful interface; the messy details stay inside. Your RAG code should say `store.search(vector, k=5)`, not build pgvector SQL by hand.

```python
from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass(frozen=True)
class Chunk:
    text: str
    score: float


class VectorStore(ABC):
    @abstractmethod
    def search(self, embedding: list[float], k: int = 5) -> list[Chunk]: ...


class PgVectorStore(VectorStore):
    def __init__(self, conn):
        self._conn = conn

    def search(self, embedding: list[float], k: int = 5) -> list[Chunk]:
        rows = self._conn.execute(
            "SELECT text, 1 - (embedding <=> %s::vector) AS score "
            "FROM chunks ORDER BY embedding <=> %s::vector LIMIT %s",
            (str(embedding), str(embedding), k),
        ).fetchall()
        return [Chunk(text, score) for text, score in rows]
```

```ts
interface VectorStore {
  search(embedding: number[], k?: number): Promise<{ text: string; score: number }[]>;
}
```

Swapping pgvector for Pinecone or OpenSearch changes one class. The retrieval logic never knew which database it was using.

### 3. Inheritance: share behaviour through an "is-a" relationship

A subclass inherits the parent's code and specializes part of it. It is the most overused pillar. It works well for a **small, stable base class with a template**, like an agent tool base class that handles logging and timing for every tool.

```python
import logging
import time
from abc import ABC, abstractmethod

log = logging.getLogger(__name__)


class BaseTool(ABC):
    name: str
    description: str

    def run(self, **kwargs) -> str:  # shared behaviour, written once
        started = time.perf_counter()
        try:
            return self._run(**kwargs)
        finally:
            log.info("tool=%s took=%.0fms", self.name, (time.perf_counter() - started) * 1000)

    @abstractmethod
    def _run(self, **kwargs) -> str: ...  # each tool fills in only this


class SearchDocsTool(BaseTool):
    name = "search_docs"
    description = "Search the policy documents"

    def _run(self, query: str) -> str:
        return f"top results for {query!r}"
```

```ts
abstract class BaseTool {
  abstract readonly name: string;
  protected abstract execute(input: Record<string, unknown>): Promise<string>;

  async run(input: Record<string, unknown>): Promise<string> {
    const t0 = performance.now();
    try {
      return await this.execute(input);
    } finally {
      console.log(`tool=${this.name} took=${Math.round(performance.now() - t0)}ms`);
    }
  }
}

class SearchDocsTool extends BaseTool {
  readonly name = 'search_docs';
  protected async execute(input: Record<string, unknown>): Promise<string> {
    return `top results for ${String(input.query)}`;
  }
}
```

The base class fixing the skeleton (`run`) while subclasses fill in one step (`_run`) has its own name: the **template method pattern**. LangChain's `BaseChatModel` works this way: the base class implements `invoke` (callbacks, tracing, batching) and each integration overrides `_generate`.

### 4. Polymorphism: one interface, many implementations

*Poly* (many) + *morph* (forms): **the same call does different things depending on the object it's called on**, and the caller doesn't need to know which. The rest of this lesson is about this pillar.

## Polymorphism deep dive: the three kinds

| Kind | Also called | Decided when | Mechanism | Example |
|---|---|---|---|---|
| **Subtype** | Runtime / inclusion polymorphism | **Runtime** (dynamic dispatch) | Method overriding, interfaces, duck typing | `provider.complete()` runs OpenAI's or Bedrock's code |
| **Ad-hoc** | Overloading | Compile time (TS) or call time (Python dispatch) | Function or operator overloading, `singledispatch` | `toMessages(string)` vs `toMessages(Message[])` |
| **Parametric** | Generics | Compile time (type checking) | Type parameters | `Repository<T>`, `parse_structured(raw, schema: type[T]) -> T` |

When interviewers say "polymorphism", they almost always mean **subtype polymorphism**. Lead with it, then show breadth by naming the other two.

:::warning[Follow-up traps]
- *"Does Python support method overloading?"* Not by signature. Defining `def f(self, x)` and then `def f(self, x, y)` in the same class silently **replaces** the first. Python uses default arguments, `*args`, or `functools.singledispatch` instead. (`typing.overload` only describes signatures for type checkers. It doesn't dispatch.)
- *"Overloading vs overriding?"* Overloading is several signatures for one name, resolved by argument types (ad-hoc). Overriding is a subclass replacing a parent method, resolved at runtime by the object's class (subtype).
- *"Is `@runtime_checkable` a real type check?"* No. `isinstance` against a Protocol only checks that the method **names** exist, not their signatures or return types.
:::

### Subtype polymorphism in Python: ABC vs Protocol vs duck typing

Python offers three ways to say "these objects are interchangeable":

```python
from abc import ABC, abstractmethod
from typing import Protocol, runtime_checkable


# 1) ABC: nominal. Implementations must inherit, and missing methods fail at instantiation.
class EmbedderABC(ABC):
    @abstractmethod
    def embed(self, texts: list[str]) -> list[list[float]]: ...


# 2) Protocol: structural. Anything with a matching method fits. Checked by mypy or pyright.
@runtime_checkable  # optional: enables isinstance() checks (method names only, not signatures)
class Embedder(Protocol):
    def embed(self, texts: list[str]) -> list[list[float]]: ...


class LocalEmbedder:  # no base class at all
    def embed(self, texts: list[str]) -> list[list[float]]:
        return [[float(len(t))] for t in texts]


def index(docs: list[str], embedder: Embedder) -> int:
    return len(embedder.embed(docs))


index(["a", "bb"], LocalEmbedder())             # OK: LocalEmbedder structurally matches
print(isinstance(LocalEmbedder(), Embedder))    # True, thanks to @runtime_checkable

# 3) Duck typing: no declaration at all. "If it has .embed(), call it." Errors only at runtime.
```

| | ABC | Protocol | Plain duck typing |
|---|---|---|---|
| Typing style | Nominal (must inherit) | Structural (shape matches) | None declared |
| Error for a missing method | `TypeError` when instantiating | Type checker error before running | `AttributeError` at call time |
| Can share implementation | Yes (concrete methods) | Not really (an interface only) | No |
| Works with classes you don't own (SDK objects) | No, unless you wrap or register them | **Yes** | Yes |
| Use when | You want a base class with shared code and enforced overrides | You want a lightweight contract, especially at module boundaries | Tiny scripts |

::video{id="dryNwWvSd4M" title="Protocols vs ABCs in Python - When to Use Which One? — ArjanCodes"}

### Subtype polymorphism in TypeScript: interface vs abstract class

TypeScript is **structurally typed**: an object satisfies an interface if it has the right shape, even without `implements`.

| | `interface` | `abstract class` |
|---|---|---|
| Exists at runtime? | No (erased at compile time) | Yes (a real JS class) |
| Can contain implementation? | No | Yes: shared methods, constructor, fields |
| A class can extend or implement | Many interfaces | Only one class |
| `instanceof` works? | No | Yes |
| Use when | Contracts between modules (most of the time) | A shared template plus enforced overrides (like `BaseTool`) |

### Ad-hoc polymorphism: overloading

TypeScript function overloads give one function several typed signatures:

```ts
type Message = { role: 'system' | 'user' | 'assistant'; content: string };

function toMessages(input: string): Message[];
function toMessages(input: Message[]): Message[];
function toMessages(input: string | Message[]): Message[] {
  return typeof input === 'string' ? [{ role: 'user', content: input }] : input;
}
```

Python has no signature overloading, but `functools.singledispatch` picks an implementation from the **type of the first argument**. It is handy in document pipelines:

```python
from functools import singledispatch


@singledispatch
def to_text(doc) -> str:
    raise TypeError(f"unsupported document type: {type(doc).__name__}")


@to_text.register
def _(doc: str) -> str:
    return doc


@to_text.register
def _(doc: bytes) -> str:
    return doc.decode("utf-8", errors="replace")


@to_text.register
def _(doc: dict) -> str:  # e.g. a parsed JSON page
    return "\n".join(str(v) for v in doc.values())
```

**Operator overloading** is ad-hoc polymorphism too. Defining `__add__` lets `sum()` total your token usage:

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class Usage:
    input_tokens: int = 0
    output_tokens: int = 0

    def __add__(self, other: "Usage") -> "Usage":
        return Usage(self.input_tokens + other.input_tokens,
                     self.output_tokens + other.output_tokens)


total = sum([Usage(120, 30), Usage(80, 45)], Usage())  # Usage(input_tokens=200, output_tokens=75)
```

### Parametric polymorphism: generics

One piece of code works for **any type**, and the type checker still tracks *which* type.

```python
from typing import TypeVar

from pydantic import BaseModel

T = TypeVar("T", bound=BaseModel)  # Python 3.12+: def parse_structured[T: BaseModel](...)


def parse_structured(raw_json: str, schema: type[T]) -> T:
    return schema.model_validate_json(raw_json)


class Verdict(BaseModel):
    level: str
    confidence: float


v = parse_structured('{"level": "B2", "confidence": 0.8}', Verdict)  # checker knows v is a Verdict
```

```ts
interface Repository<T extends { id: string }> {
  get(id: string): Promise<T | undefined>;
  save(item: T): Promise<void>;
}

class InMemoryRepository<T extends { id: string }> implements Repository<T> {
  private items = new Map<string, T>();
  async get(id: string) { return this.items.get(id); }
  async save(item: T) { this.items.set(item.id, item); }
}
```

## The production example: one `LLMProvider` interface

This is the example to know cold. It is the polymorphism answer, the strategy pattern, the dependency-inversion principle *and* your W5 Saturday build.

```mermaid
flowchart LR
    F["make_provider(config)"] -->|"creates one at startup"| O["InterviewAnalyzer (orchestrator)"]
    O -->|"depends only on"| I["LLMProvider interface"]
    OA["OpenAIProvider"] -.->|implements| I
    AN["AnthropicProvider"] -.->|implements| I
    BR["BedrockProvider"] -.->|implements| I
    FK["FakeProvider (tests)"] -.->|implements| I
```

**The contract**, as small as possible:

```python
from __future__ import annotations

import asyncio
from dataclasses import dataclass
from typing import Literal, Protocol

Role = Literal["system", "user", "assistant"]


@dataclass(frozen=True)
class Message:
    role: Role
    content: str


@dataclass(frozen=True)
class Completion:
    text: str
    input_tokens: int
    output_tokens: int
    provider: str


class LLMProvider(Protocol):
    name: str

    async def complete(self, messages: list[Message], *, max_tokens: int = 1024) -> Completion:
        """Return a completion, or raise. Never return empty text to hide a failure."""
        ...
```

**The implementations.** Each one translates the shared contract into one vendor's SDK:

```python
# pip install openai anthropic boto3
import boto3
from anthropic import AsyncAnthropic
from openai import AsyncOpenAI


class OpenAIProvider:
    name = "openai"

    def __init__(self, model: str, client: AsyncOpenAI | None = None):
        self.model = model
        self.client = client or AsyncOpenAI()  # reads OPENAI_API_KEY

    async def complete(self, messages, *, max_tokens=1024):
        resp = await self.client.chat.completions.create(
            model=self.model,
            messages=[{"role": m.role, "content": m.content} for m in messages],
            max_completion_tokens=max_tokens,
        )
        return Completion(resp.choices[0].message.content or "",
                          resp.usage.prompt_tokens, resp.usage.completion_tokens, self.name)


class AnthropicProvider:
    name = "anthropic"

    def __init__(self, model: str, client: AsyncAnthropic | None = None):
        self.model = model
        self.client = client or AsyncAnthropic()  # reads ANTHROPIC_API_KEY

    async def complete(self, messages, *, max_tokens=1024):
        system = "\n".join(m.content for m in messages if m.role == "system")
        chat = [{"role": m.role, "content": m.content} for m in messages if m.role != "system"]
        extra = {"system": system} if system else {}  # Anthropic takes system separately
        resp = await self.client.messages.create(
            model=self.model, max_tokens=max_tokens, messages=chat, **extra)
        text = "".join(block.text for block in resp.content if block.type == "text")
        return Completion(text, resp.usage.input_tokens, resp.usage.output_tokens, self.name)


class BedrockProvider:
    name = "bedrock"

    def __init__(self, model_id: str, region: str = "us-east-1"):
        self.model_id = model_id
        self.client = boto3.client("bedrock-runtime", region_name=region)

    async def complete(self, messages, *, max_tokens=1024):
        kwargs = {
            "modelId": self.model_id,
            "messages": [{"role": m.role, "content": [{"text": m.content}]}
                         for m in messages if m.role != "system"],
            "inferenceConfig": {"maxTokens": max_tokens},
        }
        system = [{"text": m.content} for m in messages if m.role == "system"]
        if system:
            kwargs["system"] = system
        # boto3 is synchronous: run it in a worker thread so the event loop isn't blocked
        resp = await asyncio.to_thread(self.client.converse, **kwargs)
        usage = resp["usage"]
        return Completion(resp["output"]["message"]["content"][0]["text"],
                          usage["inputTokens"], usage["outputTokens"], self.name)


class FakeProvider:
    """For tests: deterministic, free, offline, and it records what it was sent."""
    name = "fake"

    def __init__(self, reply: str = "ok"):
        self.reply = reply
        self.calls: list[list[Message]] = []

    async def complete(self, messages, *, max_tokens=1024):
        self.calls.append(messages)
        return Completion(self.reply, 0, 0, self.name)
```

**The orchestrator** depends only on the interface. It never imports a vendor SDK:

```python
class InterviewAnalyzer:
    def __init__(self, provider: LLMProvider):
        self.provider = provider

    async def assess(self, transcript: str) -> str:
        result = await self.provider.complete([
            Message("system", "You assess spoken English. Reply with a CEFR level and one reason."),
            Message("user", transcript),
        ], max_tokens=200)
        return result.text


def make_provider(cfg: dict) -> LLMProvider:  # a small factory: config in, object out
    match cfg["provider"]:
        case "openai":
            return OpenAIProvider(cfg["model"])
        case "anthropic":
            return AnthropicProvider(cfg["model"])
        case "bedrock":
            return BedrockProvider(cfg["model"], cfg.get("region", "us-east-1"))
        case "fake":
            return FakeProvider(cfg.get("reply", "ok"))
        case other:
            raise ValueError(f"unknown provider: {other}")


def test_assess_works_with_any_provider():
    fake = FakeProvider(reply="B2: fluent, minor grammar slips")
    analyzer = InterviewAnalyzer(fake)
    assert asyncio.run(analyzer.assess("Hello, I am...")) == "B2: fluent, minor grammar slips"
    assert fake.calls[0][0].role == "system"
```

**Polymorphism doesn't only mean "swap one in".** It also means "**run many through the same code**". If the Tern post-interview analysis called Azure AI Language, OpenAI and Gemini and combined the results, the clean design is a list of objects sharing one interface:

```python
class SpeechAnalyzer(Protocol):
    name: str

    async def analyze(self, transcript: str) -> dict[str, float]: ...


async def combined_report(analyzers: list[SpeechAnalyzer], transcript: str) -> dict[str, dict[str, float]]:
    results = await asyncio.gather(*(a.analyze(transcript) for a in analyzers))
    return {a.name: r for a, r in zip(analyzers, results)}
```

The TypeScript shape of the same idea:

```ts
interface LLMProvider {
  readonly name: string;
  complete(messages: Message[], opts?: { maxTokens?: number }): Promise<{ text: string }>;
}

class FakeProvider implements LLMProvider {
  readonly name = 'fake';
  constructor(private reply = 'ok') {}
  async complete() { return { text: this.reply }; }
}

class InterviewAnalyzer {
  constructor(private provider: LLMProvider) {}
  async assess(transcript: string) {
    const r = await this.provider.complete([{ role: 'user', content: transcript }]);
    return r.text;
  }
}
```

:::yourwork[super-agent and Tern: check before you claim]
- **super-agent:** open the module where the model is created. LangChain's `BaseChatModel` is the abstraction, and `ChatBedrock`, `ChatOpenAI` and `ChatOllama` are subclasses. LM Studio exposes an OpenAI-compatible server, so it is probably `ChatOpenAI` with a different `base_url`. Check how the provider is **selected**: a config value plus a factory function, or `if/elif` scattered across the code? Does the agent loop only ever call `.invoke()` or `.stream()` on the base type? If yes, that's textbook runtime polymorphism plus a factory.
- **Tern audio analysis:** did Azure AI Language, OpenAI and Gemini sit behind one shared method, or were they three hard-coded calls in one function? If it's the latter, say so honestly and describe the refactor above as "how I'd structure it". That answer is still strong.
:::

:::interview[Give me a real production use case of polymorphism.]
"In my super-agent project I support Bedrock, OpenAI, Ollama and LM Studio behind a single chat-model abstraction. LangChain's `BaseChatModel` is the interface; `ChatBedrock`, `ChatOpenAI` and the others are concrete subclasses. My agent loop only calls `invoke` on the base type. A small factory reads config at startup and decides which concrete class to build, so there's no `if provider ==` anywhere in the agent logic. That's runtime, or subtype, polymorphism: the same call dispatches to different code depending on the object's actual class.

It paid off three ways. Adding a provider is one new class plus one registry line, with no change to the agent, which is the open/closed principle. Tests inject a fake provider, so they're fast, free and deterministic. And because wrappers can implement the same interface, I can layer retries, caching or a fallback chain from OpenAI to Bedrock around any provider without touching it.

The same idea applies to the post-interview analysis at Tern, which used Azure AI Language, OpenAI and Gemini: each analyzer exposes the same method, and the pipeline fans out over the list and merges the results."
*(Keep the Tern sentence only if the code was structured that way. Otherwise say "I'd structure it so...")*
:::

## Composition over inheritance

Inheritance creates a **compile-time, single-axis** hierarchy. Add a second axis of variation and it explodes:

```text
OpenAIProvider -> CachedOpenAIProvider -> RetryingCachedOpenAIProvider
AnthropicProvider -> CachedAnthropicProvider -> RetryingCachedAnthropicProvider
...  N providers x M behaviours = N*M classes
```

**Composition** builds behaviour by *holding* objects instead of *being* them. Each wrapper implements `LLMProvider` and contains another `LLMProvider`:

```python
class CachingProvider:
    def __init__(self, inner: LLMProvider):
        self.inner = inner
        self.name = f"cached({inner.name})"
        self._cache: dict[tuple, Completion] = {}

    async def complete(self, messages, *, max_tokens=1024):
        key = (tuple(messages), max_tokens)  # Message is a frozen dataclass, so it's hashable
        if key not in self._cache:
            self._cache[key] = await self.inner.complete(messages, max_tokens=max_tokens)
        return self._cache[key]


class FallbackProvider:
    """Is-a LLMProvider that has-a list of providers: tries each one in order."""
    name = "fallback"

    def __init__(self, *providers: LLMProvider):
        self.providers = providers

    async def complete(self, messages, *, max_tokens=1024):
        errors = []
        for p in self.providers:
            try:
                return await p.complete(messages, max_tokens=max_tokens)
            except Exception as e:  # real code: catch timeout and provider errors only
                errors.append(f"{p.name}: {e}")
        raise RuntimeError("all providers failed: " + "; ".join(errors))


# N + M classes, combined freely at runtime:
# provider = CachingProvider(FallbackProvider(OpenAIProvider(m1), BedrockProvider(m2)))
```

Rule of thumb: use inheritance for a genuine, stable **is-a** relationship with a shared template (`BaseTool`). Use composition for **has-a** relationships and for adding behaviour (caching, retries, logging, fallback). These wrappers are the **decorator** and **composite** patterns, covered in [Design patterns](lesson:design-patterns).

## SOLID, with before and after code

::video{id="pTB30aXS77U" title="Uncle Bob's SOLID Principles Made Easy - In Python! — ArjanCodes"}

### S: Single Responsibility (one reason to change)

**Before:** one class fetches audio, transcribes it, calls the LLM, writes to the DB and sends email. A change to the email template means editing the same class as a change of LLM vendor.

```python
class InterviewReportJob:
    def run(self, interview_id: str) -> None:
        audio = s3.get_object(Bucket="interviews", Key=f"{interview_id}.wav")["Body"].read()
        transcript = openai_client.audio.transcriptions.create(model="whisper-1", file=audio)
        report = openai_client.chat.completions.create(model=MODEL, messages=[...])
        db.execute("INSERT INTO reports (interview_id, body) VALUES (%s, %s)", (interview_id, report))
        smtp.sendmail("noreply@example.com", RECRUITER, f"Report ready for {interview_id}")
```

**After:** the job *coordinates*, and each collaborator owns one concern.

```python
class InterviewReportJob:
    def __init__(self, audio: AudioStore, stt: SpeechToText, analyzer: InterviewAnalyzer,
                 reports: ReportRepository, notifier: Notifier):
        self.audio, self.stt, self.analyzer = audio, stt, analyzer
        self.reports, self.notifier = reports, notifier

    async def run(self, interview_id: str) -> None:
        audio = await self.audio.load(interview_id)
        transcript = await self.stt.transcribe(audio)
        report = await self.analyzer.assess(transcript)
        await self.reports.save(interview_id, report)
        await self.notifier.report_ready(interview_id)
```

### O: Open/Closed (open for extension, closed for modification)

**Before:** every new tool means editing the dispatcher.

```python
def run_tool(name: str, args: dict) -> str:
    if name == "search_docs":
        return search_docs(**args)
    elif name == "get_weather":
        return get_weather(**args)
    raise ValueError(f"unknown tool {name}")  # tool #3 = edit this function again
```

**After:** tools register themselves, and the dispatcher never changes. This is the self-learning-agent idea.

```python
from typing import Callable

TOOLS: dict[str, Callable[..., str]] = {}


def tool(fn: Callable[..., str]) -> Callable[..., str]:
    TOOLS[fn.__name__] = fn
    return fn


@tool
def search_docs(query: str) -> str:
    return f"results for {query}"


def run_tool(name: str, args: dict) -> str:
    return TOOLS[name](**args)
```

### L: Liskov Substitution (subtypes must honour the parent's contract)

Anywhere the code expects an `LLMProvider`, *any* implementation must work without surprises. Subtypes may not **strengthen preconditions** (demand more of the caller) or **weaken postconditions** (promise less).

**Before:** this subclass quietly breaks the "return a completion or raise" contract.

```python
class QuietOpenAIProvider(OpenAIProvider):
    async def complete(self, messages, *, max_tokens=1024):
        try:
            return await super().complete(messages, max_tokens=max_tokens)
        except Exception:
            return Completion("", 0, 0, self.name)  # swallows rate limits as "empty answer"
```

Now `FallbackProvider` never falls back (nothing was raised), and your eval scores silently drop because empty answers get graded as wrong. **After:** let errors propagate (or raise a typed `ProviderError`), and let callers decide. A precondition example: a subclass that rejects `max_tokens > 4096` when the contract accepts any positive value.

### I: Interface Segregation (no client should depend on methods it doesn't use)

**Before:** one fat interface forces vendors to fake capabilities they don't have.

```python
class AIProvider(ABC):
    @abstractmethod
    async def complete(self, messages): ...
    @abstractmethod
    async def embed(self, texts): ...
    @abstractmethod
    async def transcribe(self, audio): ...
    @abstractmethod
    async def synthesize(self, text): ...


class AnthropicAI(AIProvider):
    async def embed(self, texts):
        raise NotImplementedError  # no first-party embeddings API, so it's forced to lie
    ...
```

**After:** small role interfaces. Each class implements only what it really does.

```python
class ChatModel(Protocol):
    async def complete(self, messages: list[Message]) -> Completion: ...

class Embedder(Protocol):
    async def embed(self, texts: list[str]) -> list[list[float]]: ...

class SpeechToText(Protocol):
    async def transcribe(self, audio: bytes) -> str: ...

class TextToSpeech(Protocol):
    async def synthesize(self, text: str) -> bytes: ...

# OpenAI: ChatModel + Embedder + SpeechToText. Anthropic: ChatModel. ElevenLabs: TextToSpeech.
```

### D: Dependency Inversion (depend on abstractions, not concretions)

**Before:** high-level business logic constructs low-level details itself.

```python
class RagAnswerer:
    def __init__(self):
        self.llm = AsyncOpenAI()                      # a concrete vendor, hard-wired
        self.store = PgVectorStore(psycopg.connect(os.environ["DSN"]))
```

**After:** the high-level module defines the abstractions it needs (`ChatModel`, `VectorStore`), and concrete classes are **passed in**.

```python
class RagAnswerer:
    def __init__(self, llm: ChatModel, store: VectorStore):
        self.llm = llm
        self.store = store
```

The *principle* is dependency **inversion** (what you depend on). The *technique* of passing dependencies in is dependency **injection**. They're related but not the same, and interviewers like that distinction.

:::interview[Explain SOLID briefly, with examples.]
"Single responsibility: my interview-report job coordinates, while storage, transcription, analysis and notification live in separate classes, each with one reason to change. Open/closed: tools register themselves in a registry, so adding one doesn't touch the dispatcher. Liskov: any LLM provider must honour the contract 'return a completion or raise'. A subclass that swallows errors and returns empty text breaks fallbacks. Interface segregation: separate ChatModel, Embedder and SpeechToText interfaces instead of one fat AIProvider, so Anthropic doesn't have to fake embeddings. Dependency inversion: the RAG pipeline depends on ChatModel and VectorStore abstractions, and the concrete OpenAI and pgvector classes get injected, which also makes testing with fakes trivial."
:::

## Check yourself

:::question[What are the four pillars of OOP? Give a non-animal example of each.]
Encapsulation: a TokenBudget class that only changes its count through `charge()`, enforcing "used <= limit". Abstraction: a VectorStore interface with `search()` that hides pgvector SQL. Inheritance: a BaseTool that handles logging and timing, with subclasses filling in `_run`. Polymorphism: an orchestrator calling `provider.complete()` without knowing whether it's talking to OpenAI, Bedrock or a fake.
:::

:::question[What are the three kinds of polymorphism?]
Subtype (runtime) polymorphism: overriding and interfaces, with the implementation chosen at runtime by the object's class. Ad-hoc polymorphism: overloading, such as TS function overloads, Python's `singledispatch` or operator overloading like `__add__`. Parametric polymorphism: generics, where one implementation works for any type T while staying type-safe, like `Repository<T>`.
:::

:::question[ABC vs Protocol in Python: when would you use each?]
An ABC is nominal: implementations must inherit, it can share concrete code, and missing abstract methods fail at instantiation. A Protocol is structural: anything with matching methods fits, checked by mypy or pyright, which is ideal for classes you don't own. I use an ABC when I want a base class with shared template logic, and a Protocol for lightweight contracts between modules.
:::

:::question[Interface vs abstract class in TypeScript?]
An interface is a compile-time-only structural contract. It's erased at runtime, holds no implementation, and a class can implement many. An abstract class is a real runtime class that can hold shared methods, fields and a constructor, supports `instanceof`, and allows only single inheritance. Use interfaces for contracts and abstract classes for a shared template.
:::

:::question[Why prefer composition over inheritance?]
Inheritance couples you to a single, fixed hierarchy, and multiple axes of variation create a class explosion (N providers times M behaviours). Composition wraps objects that share an interface, like CachingProvider(FallbackProvider(OpenAI, Bedrock)), so behaviours combine at runtime and each piece is testable alone. Keep inheritance for genuine, stable is-a relationships with a shared template.
:::

:::question[What is the Liskov Substitution Principle? Give a violation.]
Any subtype must be usable wherever its parent is expected without breaking the caller's assumptions: no stronger preconditions, no weaker postconditions. Violation: an LLM provider subclass that catches rate-limit errors and returns empty text. The contract says "return a completion or raise", so fallback logic never triggers and evals silently degrade.
:::

:::question[Dependency inversion vs dependency injection?]
Dependency inversion is a design principle: high-level policy should depend on abstractions it owns, not on low-level concrete classes. Dependency injection is a technique: supply an object's dependencies from outside (constructor parameters, FastAPI's Depends) instead of constructing them inside. Injection is the usual way to achieve inversion.
:::

:::question[How does polymorphism make code testable?]
If the orchestrator depends on an interface, tests can inject a fake implementation that's deterministic, offline and free, and that records what it received. With an LLMProvider interface, I test prompt construction and pipeline logic with a FakeProvider, and keep real-provider tests to a small, separate integration suite.
:::

## Say it out loud

1. Give the 90-second polymorphism answer using super-agent, after checking how its providers are actually selected.
2. Explain to a junior developer why the fat `AIProvider` interface is a problem, and what the fix looks like.
3. In two minutes, name the five SOLID principles, each with one example from your own code.
