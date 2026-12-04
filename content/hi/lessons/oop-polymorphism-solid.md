---
title: OOP, Polymorphism और SOLID (असली LLM code के साथ)
summary: चारों pillars और polymorphism के तीनों प्रकार production examples के साथ समझाइए, एक LLMProvider abstraction बनाइए, और "Polymorphism का कोई real use case बताइए" का 90 seconds का जवाब पूरे भरोसे से दीजिए।
week: 5
order: 1
minutes: 35
tags: [oop, polymorphism, solid, python, typescript, design]
source_hash: 89d905e2b5b5
---

## "Animal → Dog" से आपके points क्यों कटे

जब interviewer polymorphism के बारे में पूछता है, तो वो ये check नहीं कर रहा कि आपने textbook पढ़ी है या नहीं। वो जानना चाहता है कि **क्या आपने इसे किसी असली problem को solve करने में इस्तेमाल किया है**। "Dog और Cat दोनों `speak()` override करते हैं" से सिर्फ़ इतना साबित होता है कि आपको chapter 7 याद है। "हमारी pipeline `provider.complete()` call करती थी और उसे फ़र्क नहीं पड़ता था कि पीछे OpenAI है, Bedrock है या test fake" से साबित होता है कि आपने software design किया है।

ये examples आपके पास पहले से हैं: super-agent का provider abstraction, Tern का multi-provider audio analysis, और self-learning-agent के pluggable tools। ये lesson आपको इन्हें नाम देने के लिए vocabulary देता है, और इन्हें back करने के लिए code।

::video{id="pTB0EiLXUC8" title="Object-Oriented Programming, Simplified — Programming with Mosh"}

## चार pillars, production examples के साथ

### 1. Encapsulation: invariants को methods के पीछे सुरक्षित रखो

Data को उन methods के साथ bundle करो जो उसकी रखवाली करते हैं, ताकि बाहर से object को **invalid state में डाला ही न जा सके**। मकसद "private variables" नहीं है। मकसद है किसी rule को हमेशा सच रखना।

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

कोई भी *गलती से* `budget._used = -1000` लिखकर free tokens नहीं ले सकता। हर बदलाव `charge` से होकर जाता है, जो rule enforce करता है।

### 2. Abstraction: *क्या* दिखाओ, *कैसे* छुपाओ

Callers एक छोटे, meaningful interface पर depend करते हैं; उलझी हुई details अंदर रहती हैं। आपके RAG code को `store.search(vector, k=5)` कहना चाहिए, न कि हाथ से pgvector SQL बनाना।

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

pgvector की जगह Pinecone या OpenSearch लाने पर सिर्फ़ एक class बदलती है। Retrieval logic को कभी पता ही नहीं था कि वो कौन सा database इस्तेमाल कर रहा है।

### 3. Inheritance: "is-a" relationship के ज़रिए behaviour share करो

Subclass parent का code inherit करती है और उसके एक हिस्से को specialize करती है। ये सबसे ज़्यादा overuse होने वाला pillar है। ये **template वाली छोटी, stable base class** के लिए अच्छा काम करता है, जैसे एक agent tool base class जो हर tool के लिए logging और timing संभालती है।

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

Base class skeleton (`run`) fix करती है और subclasses एक step (`_run`) भरती हैं, इसका अपना नाम है: **template method pattern**। LangChain का `BaseChatModel` ऐसे ही काम करता है: base class `invoke` implement करती है (callbacks, tracing, batching) और हर integration `_generate` override करता है।

### 4. Polymorphism: एक interface, कई implementations

*Poly* (कई) + *morph* (रूप): **एक ही call अलग-अलग काम करती है, इस पर depend करके कि वो किस object पर call हुई है**, और caller को ये जानने की ज़रूरत नहीं कि कौन सा object है। इस lesson का बाकी हिस्सा इसी pillar के बारे में है।

## Polymorphism गहराई से: तीन प्रकार

| प्रकार | दूसरा नाम | कब तय होता है | Mechanism | Example |
|---|---|---|---|---|
| **Subtype** | Runtime / inclusion polymorphism | **Runtime** (dynamic dispatch) | Method overriding, interfaces, duck typing | `provider.complete()` OpenAI का या Bedrock का code चलाता है |
| **Ad-hoc** | Overloading | Compile time (TS) या call time (Python dispatch) | Function या operator overloading, `singledispatch` | `toMessages(string)` बनाम `toMessages(Message[])` |
| **Parametric** | Generics | Compile time (type checking) | Type parameters | `Repository<T>`, `parse_structured(raw, schema: type[T]) -> T` |

जब interviewers "polymorphism" कहते हैं, तो उनका मतलब लगभग हमेशा **subtype polymorphism** होता है। इसी से शुरू कीजिए, फिर बाकी दो के नाम लेकर अपनी breadth दिखाइए।

:::warning[Follow-up वाले जाल]
- *"क्या Python method overloading support करता है?"* Signature के हिसाब से नहीं। एक ही class में `def f(self, x)` और फिर `def f(self, x, y)` define करने पर दूसरा चुपचाप पहले को **replace** कर देता है। Python इसकी जगह default arguments, `*args`, या `functools.singledispatch` इस्तेमाल करता है। (`typing.overload` सिर्फ़ type checkers के लिए signatures describe करता है। ये dispatch नहीं करता।)
- *"Overloading बनाम overriding?"* Overloading एक नाम के लिए कई signatures हैं, जो argument types से resolve होते हैं (ad-hoc)। Overriding में subclass parent के method को replace करती है, जो runtime पर object की class से resolve होता है (subtype)।
- *"क्या `@runtime_checkable` असली type check है?"* नहीं। Protocol के against `isinstance` सिर्फ़ ये check करता है कि method के **नाम** मौजूद हैं, उनके signatures या return types नहीं।
:::

### Python में subtype polymorphism: ABC बनाम Protocol बनाम duck typing

Python "ये objects interchangeable हैं" कहने के तीन तरीके देता है:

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
| Typing style | Nominal (inherit करना ज़रूरी) | Structural (shape match होनी चाहिए) | कुछ declare नहीं होता |
| Method missing होने पर error | Instantiate करते समय `TypeError` | चलाने से पहले type checker error | Call के समय `AttributeError` |
| Implementation share कर सकते हैं | हाँ (concrete methods) | असल में नहीं (सिर्फ़ एक interface) | नहीं |
| उन classes के साथ काम करता है जो आपकी नहीं हैं (SDK objects) | नहीं, जब तक आप उन्हें wrap या register न करें | **हाँ** | हाँ |
| कब इस्तेमाल करें | जब shared code और enforced overrides वाली base class चाहिए | जब हल्का-फुल्का contract चाहिए, ख़ासकर module boundaries पर | छोटी scripts |

::video{id="dryNwWvSd4M" title="Protocols vs ABCs in Python - When to Use Which One? — ArjanCodes"}

### TypeScript में subtype polymorphism: interface बनाम abstract class

TypeScript **structurally typed** है: कोई object किसी interface को satisfy करता है अगर उसकी shape सही है, भले ही `implements` न लिखा हो।

| | `interface` | `abstract class` |
|---|---|---|
| Runtime पर मौजूद? | नहीं (compile time पर erase हो जाता है) | हाँ (एक असली JS class) |
| Implementation रख सकता है? | नहीं | हाँ: shared methods, constructor, fields |
| एक class कितने extend या implement कर सकती है | कई interfaces | सिर्फ़ एक class |
| `instanceof` काम करता है? | नहीं | हाँ |
| कब इस्तेमाल करें | Modules के बीच contracts (ज़्यादातर समय) | Shared template और enforced overrides (जैसे `BaseTool`) |

### Ad-hoc polymorphism: overloading

TypeScript function overloads एक function को कई typed signatures देते हैं:

```ts
type Message = { role: 'system' | 'user' | 'assistant'; content: string };

function toMessages(input: string): Message[];
function toMessages(input: Message[]): Message[];
function toMessages(input: string | Message[]): Message[] {
  return typeof input === 'string' ? [{ role: 'user', content: input }] : input;
}
```

Python में signature overloading नहीं है, लेकिन `functools.singledispatch` **पहले argument के type** के हिसाब से implementation चुनता है। Document pipelines में ये काफ़ी काम का है:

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

**Operator overloading** भी ad-hoc polymorphism है। `__add__` define करने से `sum()` आपका token usage जोड़ सकता है:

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

एक ही code **किसी भी type** के लिए काम करता है, और type checker फिर भी track करता है कि *कौन सा* type है।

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

## Production example: एक `LLMProvider` interface

ये वो example है जो आपको पूरी तरह याद होना चाहिए। यही polymorphism का जवाब है, यही strategy pattern है, यही dependency-inversion principle है, *और* यही आपका W5 Saturday build भी है।

```mermaid
flowchart LR
    F["make_provider(config)"] -->|"creates one at startup"| O["InterviewAnalyzer (orchestrator)"]
    O -->|"depends only on"| I["LLMProvider interface"]
    OA["OpenAIProvider"] -.->|implements| I
    AN["AnthropicProvider"] -.->|implements| I
    BR["BedrockProvider"] -.->|implements| I
    FK["FakeProvider (tests)"] -.->|implements| I
```

**Contract**, जितना छोटा हो सके:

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

**Implementations।** हर एक shared contract को किसी एक vendor के SDK में translate करता है:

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

**Orchestrator** सिर्फ़ interface पर depend करता है। ये कभी कोई vendor SDK import नहीं करता:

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

**Polymorphism का मतलब सिर्फ़ "एक को बदलकर दूसरा लगाना" नहीं है।** इसका मतलब ये भी है कि "**बहुत सारे objects को एक ही code से चलाओ**"। अगर Tern का post-interview analysis Azure AI Language, OpenAI और Gemini को call करके results combine करता था, तो clean design है एक interface share करने वाले objects की एक list:

```python
class SpeechAnalyzer(Protocol):
    name: str

    async def analyze(self, transcript: str) -> dict[str, float]: ...


async def combined_report(analyzers: list[SpeechAnalyzer], transcript: str) -> dict[str, dict[str, float]]:
    results = await asyncio.gather(*(a.analyze(transcript) for a in analyzers))
    return {a.name: r for a, r in zip(analyzers, results)}
```

यही idea TypeScript में:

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

:::yourwork[super-agent और Tern: claim करने से पहले check करें]
- **super-agent:** वो module खोलिए जहाँ model बनता है। LangChain का `BaseChatModel` abstraction है, और `ChatBedrock`, `ChatOpenAI` और `ChatOllama` subclasses हैं। LM Studio एक OpenAI-compatible server expose करता है, तो वो शायद अलग `base_url` वाला `ChatOpenAI` है। Check कीजिए कि provider **select** कैसे होता है: एक config value और एक factory function से, या code में जगह-जगह बिखरे `if/elif` से? क्या agent loop base type पर सिर्फ़ `.invoke()` या `.stream()` ही call करता है? अगर हाँ, तो ये textbook runtime polymorphism है, साथ में एक factory।
- **Tern audio analysis:** क्या Azure AI Language, OpenAI और Gemini एक shared method के पीछे थे, या एक function में तीन hard-coded calls थीं? अगर दूसरा वाला है, तो ईमानदारी से बताइए और ऊपर वाले refactor को "मैं इसे ऐसे structure करूँगा" के रूप में describe कीजिए। वो जवाब भी मज़बूत है।
:::

:::interview[Polymorphism का कोई असली production use case बताइए।]
"अपने super-agent project में मैं Bedrock, OpenAI, Ollama और LM Studio को एक ही chat-model abstraction के पीछे support करता हूँ। LangChain का `BaseChatModel` interface है; `ChatBedrock`, `ChatOpenAI` और बाकी concrete subclasses हैं। मेरा agent loop base type पर सिर्फ़ `invoke` call करता है। एक छोटा factory startup पर config पढ़कर तय करता है कि कौन सी concrete class बनानी है, इसलिए agent logic में कहीं भी `if provider ==` नहीं है। ये runtime, या subtype, polymorphism है: एक ही call object की असली class के हिसाब से अलग-अलग code पर dispatch होती है।

इसका फ़ायदा तीन तरह से हुआ। नया provider जोड़ना मतलब एक नई class और registry में एक line, agent में कोई बदलाव नहीं, यही open/closed principle है। Tests एक fake provider inject करते हैं, तो वो fast, free और deterministic हैं। और क्योंकि wrappers भी वही interface implement कर सकते हैं, मैं किसी भी provider को छुए बिना उसके चारों ओर retries, caching या OpenAI से Bedrock तक की fallback chain लगा सकता हूँ।

यही idea Tern के post-interview analysis पर भी लागू होता है, जो Azure AI Language, OpenAI और Gemini इस्तेमाल करता था: हर analyzer एक ही method expose करता है, और pipeline list पर fan out करके results merge कर देती है।"
*(Tern वाला वाक्य तभी रखिए जब code सच में ऐसे structure किया गया था। वरना कहिए "मैं इसे ऐसे structure करूँगा कि...")*
:::

## Inheritance से बेहतर composition

Inheritance एक **compile-time, single-axis** hierarchy बनाता है। Variation का दूसरा axis जोड़िए और ये फट जाता है:

```text
OpenAIProvider -> CachedOpenAIProvider -> RetryingCachedOpenAIProvider
AnthropicProvider -> CachedAnthropicProvider -> RetryingCachedAnthropicProvider
...  N providers x M behaviours = N*M classes
```

**Composition** objects को *होने* की जगह उन्हें *रखकर* behaviour बनाता है। हर wrapper `LLMProvider` implement करता है और अंदर एक दूसरा `LLMProvider` रखता है:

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

Rule of thumb: shared template वाले असली, stable **is-a** relationship के लिए inheritance इस्तेमाल कीजिए (`BaseTool`)। **Has-a** relationships के लिए और behaviour जोड़ने के लिए (caching, retries, logging, fallback) composition इस्तेमाल कीजिए। ये wrappers **decorator** और **composite** patterns हैं, जो [Design patterns](lesson:design-patterns) में cover किए गए हैं।

## SOLID, before और after code के साथ

::video{id="pTB30aXS77U" title="Uncle Bob's SOLID Principles Made Easy - In Python! — ArjanCodes"}

### S: Single Responsibility (बदलने की एक ही वजह)

**Before:** एक ही class audio fetch करती है, उसे transcribe करती है, LLM call करती है, DB में लिखती है और email भेजती है। Email template बदलने के लिए भी वही class edit करनी पड़ती है जो LLM vendor बदलने के लिए।

```python
class InterviewReportJob:
    def run(self, interview_id: str) -> None:
        audio = s3.get_object(Bucket="interviews", Key=f"{interview_id}.wav")["Body"].read()
        transcript = openai_client.audio.transcriptions.create(model="whisper-1", file=audio)
        report = openai_client.chat.completions.create(model=MODEL, messages=[...])
        db.execute("INSERT INTO reports (interview_id, body) VALUES (%s, %s)", (interview_id, report))
        smtp.sendmail("noreply@example.com", RECRUITER, f"Report ready for {interview_id}")
```

**After:** job सिर्फ़ *coordinate* करता है, और हर collaborator एक ही concern संभालता है।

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

### O: Open/Closed (extension के लिए open, modification के लिए closed)

**Before:** हर नए tool के लिए dispatcher edit करना पड़ता है।

```python
def run_tool(name: str, args: dict) -> str:
    if name == "search_docs":
        return search_docs(**args)
    elif name == "get_weather":
        return get_weather(**args)
    raise ValueError(f"unknown tool {name}")  # tool #3 = edit this function again
```

**After:** tools ख़ुद को register करते हैं, और dispatcher कभी नहीं बदलता। self-learning-agent का idea यही है।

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

### L: Liskov Substitution (subtypes को parent का contract निभाना होगा)

जहाँ भी code एक `LLMProvider` expect करता है, वहाँ *कोई भी* implementation बिना किसी surprise के काम करना चाहिए। Subtypes **preconditions को strengthen** नहीं कर सकते (caller से ज़्यादा माँगना) या **postconditions को weaken** नहीं कर सकते (कम का वादा करना)।

**Before:** ये subclass चुपचाप "completion लौटाओ या raise करो" वाला contract तोड़ देती है।

```python
class QuietOpenAIProvider(OpenAIProvider):
    async def complete(self, messages, *, max_tokens=1024):
        try:
            return await super().complete(messages, max_tokens=max_tokens)
        except Exception:
            return Completion("", 0, 0, self.name)  # swallows rate limits as "empty answer"
```

अब `FallbackProvider` कभी fall back नहीं करता (कुछ raise हुआ ही नहीं), और आपके eval scores चुपचाप गिर जाते हैं क्योंकि खाली जवाबों को गलत grade किया जाता है। **After:** errors को propagate होने दीजिए (या एक typed `ProviderError` raise कीजिए), और callers को फ़ैसला करने दीजिए। Precondition का example: एक subclass जो `max_tokens > 4096` को reject करती है, जबकि contract कोई भी positive value accept करता है।

### I: Interface Segregation (किसी client को उन methods पर depend नहीं करना चाहिए जो वो इस्तेमाल नहीं करता)

**Before:** एक मोटा interface vendors को उन capabilities का नाटक करने पर मजबूर करता है जो उनके पास हैं ही नहीं।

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

**After:** छोटे role interfaces। हर class सिर्फ़ वही implement करती है जो वो सच में करती है।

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

### D: Dependency Inversion (abstractions पर depend करो, concretions पर नहीं)

**Before:** high-level business logic low-level details को ख़ुद construct करता है।

```python
class RagAnswerer:
    def __init__(self):
        self.llm = AsyncOpenAI()                      # a concrete vendor, hard-wired
        self.store = PgVectorStore(psycopg.connect(os.environ["DSN"]))
```

**After:** high-level module उन abstractions को define करता है जिनकी उसे ज़रूरत है (`ChatModel`, `VectorStore`), और concrete classes **बाहर से pass की जाती हैं**।

```python
class RagAnswerer:
    def __init__(self, llm: ChatModel, store: VectorStore):
        self.llm = llm
        self.store = store
```

*Principle* है dependency **inversion** (आप किस पर depend करते हैं)। Dependencies को बाहर से pass करने की *technique* है dependency **injection**। ये आपस में जुड़े हैं लेकिन एक नहीं हैं, और interviewers को ये फ़र्क पसंद है।

:::interview[SOLID को examples के साथ संक्षेप में समझाइए।]
"Single responsibility: मेरा interview-report job सिर्फ़ coordinate करता है, जबकि storage, transcription, analysis और notification अलग-अलग classes में हैं, हर एक के बदलने की एक ही वजह है। Open/closed: tools ख़ुद को एक registry में register करते हैं, तो नया tool जोड़ने से dispatcher को छूना नहीं पड़ता। Liskov: हर LLM provider को 'completion लौटाओ या raise करो' वाला contract निभाना होगा। जो subclass errors निगलकर खाली text लौटाती है, वो fallbacks तोड़ देती है। Interface segregation: एक मोटे AIProvider की जगह अलग-अलग ChatModel, Embedder और SpeechToText interfaces, ताकि Anthropic को embeddings का नाटक न करना पड़े। Dependency inversion: RAG pipeline ChatModel और VectorStore abstractions पर depend करती है, और concrete OpenAI और pgvector classes inject होती हैं, जिससे fakes के साथ testing भी बहुत आसान हो जाती है।"
:::

## खुद को जाँचें

:::question[OOP के चार pillars क्या हैं? हर एक का कोई non-animal example दीजिए।]
Encapsulation: एक TokenBudget class जो अपना count सिर्फ़ `charge()` से बदलती है, और "used <= limit" enforce करती है। Abstraction: `search()` वाला एक VectorStore interface जो pgvector SQL छुपाता है। Inheritance: एक BaseTool जो logging और timing संभालता है, और subclasses `_run` भरती हैं। Polymorphism: एक orchestrator जो `provider.complete()` call करता है, बिना ये जाने कि वो OpenAI से बात कर रहा है, Bedrock से या किसी fake से।
:::

:::question[Polymorphism के तीन प्रकार कौन से हैं?]
Subtype (runtime) polymorphism: overriding और interfaces, जिसमें implementation runtime पर object की class के हिसाब से चुना जाता है। Ad-hoc polymorphism: overloading, जैसे TS function overloads, Python का `singledispatch` या `__add__` जैसा operator overloading। Parametric polymorphism: generics, जिसमें एक implementation किसी भी type T के लिए काम करता है और type-safe भी रहता है, जैसे `Repository<T>`।
:::

:::question[Python में ABC बनाम Protocol: कब कौन सा इस्तेमाल करेंगे?]
ABC nominal है: implementations को inherit करना पड़ता है, ये concrete code share कर सकता है, और missing abstract methods instantiation पर fail होते हैं। Protocol structural है: matching methods वाली कोई भी चीज़ fit हो जाती है, mypy या pyright से check होती है, जो उन classes के लिए ideal है जो आपकी नहीं हैं। जब मुझे shared template logic वाली base class चाहिए तब मैं ABC इस्तेमाल करता हूँ, और modules के बीच हल्के contracts के लिए Protocol।
:::

:::question[TypeScript में interface बनाम abstract class?]
Interface सिर्फ़ compile-time का structural contract है। ये runtime पर erase हो जाता है, इसमें कोई implementation नहीं होता, और एक class कई interfaces implement कर सकती है। Abstract class एक असली runtime class है जिसमें shared methods, fields और constructor हो सकते हैं, ये `instanceof` support करती है, और सिर्फ़ single inheritance allow करती है। Contracts के लिए interfaces और shared template के लिए abstract classes इस्तेमाल कीजिए।
:::

:::question[Inheritance से बेहतर composition क्यों?]
Inheritance आपको एक single, fixed hierarchy से बाँध देता है, और variation के कई axes से class explosion होता है (N providers गुणा M behaviours)। Composition एक ही interface share करने वाले objects को wrap करता है, जैसे CachingProvider(FallbackProvider(OpenAI, Bedrock)), तो behaviours runtime पर combine होते हैं और हर टुकड़ा अकेले test हो सकता है। Inheritance को shared template वाले असली, stable is-a relationships के लिए रखिए।
:::

:::question[Liskov Substitution Principle क्या है? इसका एक violation बताइए।]
कोई भी subtype वहाँ इस्तेमाल हो सकना चाहिए जहाँ उसका parent expected है, बिना caller की assumptions तोड़े: न ज़्यादा strong preconditions, न ज़्यादा weak postconditions। Violation: एक LLM provider subclass जो rate-limit errors पकड़कर खाली text लौटा देती है। Contract कहता है "completion लौटाओ या raise करो", तो fallback logic कभी trigger नहीं होता और evals चुपचाप ख़राब होते जाते हैं।
:::

:::question[Dependency inversion बनाम dependency injection?]
Dependency inversion एक design principle है: high-level policy को उन abstractions पर depend करना चाहिए जो उसकी अपनी हैं, low-level concrete classes पर नहीं। Dependency injection एक technique है: object की dependencies को अंदर construct करने की जगह बाहर से देना (constructor parameters, FastAPI का Depends)। Inversion हासिल करने का आम तरीका injection ही है।
:::

:::question[Polymorphism code को testable कैसे बनाता है?]
अगर orchestrator किसी interface पर depend करता है, तो tests एक fake implementation inject कर सकते हैं जो deterministic, offline और free है, और जो record करता है कि उसे क्या मिला। LLMProvider interface के साथ मैं prompt construction और pipeline logic को एक FakeProvider से test करता हूँ, और real-provider tests को एक छोटे, अलग integration suite तक सीमित रखता हूँ।
:::

## बोलकर बताइए

1. super-agent में providers असल में कैसे select होते हैं ये check करने के बाद, उसी का इस्तेमाल करके polymorphism वाला 90 seconds का जवाब दीजिए।
2. किसी junior developer को समझाइए कि मोटा `AIProvider` interface problem क्यों है, और उसका fix कैसा दिखता है।
3. दो minutes में पाँचों SOLID principles के नाम लीजिए, हर एक के साथ अपने code से एक example।
