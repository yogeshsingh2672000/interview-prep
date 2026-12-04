---
title: AI Backends के लिए Design Patterns
summary: उन patterns को पहचानिए, implement कीजिए और justify कीजिए जिनके बारे में interviewers पूछते हैं (Strategy, Factory, Adapter, Facade, Decorator, Observer, Singleton, DI, Builder, Chain of Responsibility, Repository), हर एक LLM-backend code के साथ और "इसे कब इस्तेमाल न करें" के साथ।
week: 5
order: 2
minutes: 35
tags: [design-patterns, python, typescript, architecture]
source_hash: 1c0b18bfa4eb
---

## Patterns क्या हैं (और क्या नहीं)

Design pattern किसी **बार-बार आने वाली design problem का एक named, reusable solution** है। इसकी असली value ज़्यादातर **vocabulary** में है: "हर vendor SDK को एक adapter में wrap करो और factory से एक चुनो" कहने से एक वाक्य में पूरा design समझ आ जाता है।

Patterns ख़ुद में मकसद नहीं हैं। Interviewers तब impress होते हैं जब आप बता सकें कि **आपके code में किसी pattern ने कौन सी problem solve की, और आप उसे कब skip करेंगे**। `AbstractSingletonProxyFactoryBean` से वो impress नहीं होते।

Classic "Gang of Four" (GoF) book इन्हें तीन families में बाँटती है:

| Family | किससे मतलब है | इस lesson के patterns |
|---|---|---|
| **Creational** | Objects कैसे बनते हैं | Factory (+ registry), Singleton, Builder |
| **Structural** | Objects कैसे compose होते हैं | Adapter, Facade, Decorator |
| **Behavioral** | Objects कैसे interact करते हैं और काम बाँटते हैं | Strategy, Observer, Chain of Responsibility |
| *Architectural (GoF नहीं)* | Application कैसे wire होती है | Dependency Injection, Repository |

इनमें से ज़्यादातर एक realistic LLM gateway में साथ-साथ दिखते हैं:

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

**Problem:** आपके पास एक काम करने के कई interchangeable तरीके हैं (chunking, retrieval, model चुनना), और आप पूरे code में बिखरी `if/elif` chains के बिना उनके बीच switch करना चाहते हैं।

**Solution:** हर algorithm को एक ही interface के पीछे रखो और जो चाहिए उसे pass कर दो। Python में strategy अक्सर बस एक **function** होती है।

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

**आपके stack में:** [OOP और polymorphism](lesson:oop-polymorphism-solid) वाला `LLMProvider` interface ही strategy pattern है: super-agent एक interface के पीछे Bedrock, OpenAI या Ollama चुनता है। आपका W8 eval harness chunking strategies को बिल्कुल ऐसे ही compare करेगा।

**कब इस्तेमाल न करें:** जब सिर्फ़ एक algorithm है और कोई realistic दूसरा नहीं है। ऐसा interface जिसका हमेशा एक ही implementation रहे, वो बस बेवजह की indirection है।

::video{id="n2b_Cxh20Fw" title="How to Implement the Strategy Design Pattern in Python — ArjanCodes"}

## Factory (और registry वाला variant)

**Problem:** जो code किसी object को *इस्तेमाल* करता है, उसे ये जानने की ज़रूरत नहीं होनी चाहिए कि *कौन सी concrete class बनानी है* या कैसे। ये चुनाव config ("provider: bedrock") या input (file type) पर depend करता है।

**Solution:** construction की ज़िम्मेदारी एक function या class के पास होती है। **Registry** variant में नई classes ख़ुद को register कर लेती हैं, तो factory को भी कभी बदलना नहीं पड़ता (open/closed)।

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

`__init_subclass__` से auto-discovery: हर subclass define होते ही ख़ुद को register कर लेती है।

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

**आपके stack में:** super-agent startup पर config से provider चुनता है; self-learning-agent `BaseTool` subclasses discover करता है। Check कीजिए कि दोनों असल में कौन सा mechanism इस्तेमाल करते हैं।

**कब इस्तेमाल न करें:** जब caller को हमेशा पता है कि कौन सी class चाहिए। अगर कुछ भी configurable नहीं है, तो `OpenAIProvider(model)` `create_provider("openai", ...)` से ज़्यादा साफ़ है।

## Adapter

**Problem:** किसी third-party API की *shape* आपके code के लिए गलत है: अलग method names, response formats या error types। आप नहीं चाहते कि vendor की shapes हर जगह leak हों।

**Solution:** एक पतली class जो **आपका** interface implement करती है, **उनके** interface में और उससे translate करके।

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

**आपके stack में:** `LLMProvider` example की हर class एक adapter है (ये `Message` को OpenAI के dicts, Anthropic के अलग `system` field, और Bedrock के `content` blocks में map करती है)। Tern में Azure AI Language, OpenAI और Gemini बिल्कुल अलग response shapes लौटाते हैं, और adapters ही उन्हें comparable बनाते हैं।

**कब इस्तेमाल न करें:** अगर आप एक vendor को एक ही जगह इस्तेमाल करते हैं और उसके types ठीक हैं, तो उसे wrap करने से बिना किसी फ़ायदे के maintain करने के लिए एक और layer बढ़ जाती है।

## Facade

**Problem:** callers को एक simple operation चाहिए, लेकिन उसे करने में कई subsystems शामिल होते हैं (provider चुनना, retries, caching, token accounting, tracing)।

**Solution:** एक class जिसकी API छोटी और आसान हो, और जो उसके पीछे के subsystems को coordinate करे।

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

**Adapter बनाम Facade:** adapter **एक** interface को किसी दूसरे expected interface में बदलता है। Facade **कई** components के ऊपर एक **ज़्यादा simple** interface देता है।

**कब इस्तेमाल न करें:** facade को ऐसा "god object" मत बनने दीजिए जिस पर सब कुछ depend करे और हर बदलाव उसे छुए। इसे पतला रखिए: ये coordinate करता है, business logic इसके अंदर नहीं होता।

## Decorator

Python में "decorator" के दो मतलब हैं, और interviewers check करना पसंद करते हैं कि आपको दोनों पता हैं।

| | Python `@decorator` | GoF Decorator pattern |
|---|---|---|
| किसे wrap करता है | एक **function** (या class) को, definition के समय | एक **object** को, runtime पर |
| Mechanism | `f = deco(f)`: एक higher-order function | एक wrapper class जो **वही interface** implement करती है और अंदर वाला object रखती है |
| Stacking | Source code में fix | Dynamically compose होता है: `Caching(Retrying(OpenAI()))` |
| Example | `@retry`, `@lru_cache`, `@app.get("/")` | `CachingProvider(provider)`, `LoggingProvider(provider)` |

दोनों एक ही problem solve करते हैं: **wrapped code को बदले बिना behaviour जोड़ना (retries, caching, timing, logging)।**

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

GoF version, TypeScript में, जहाँ ये ज़्यादा natural form है:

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

Exponential backoff के साथ पूरा retry decorator [Python runtime](lesson:python-runtime) में step by step बनाया गया है। `CachingProvider` और `FallbackProvider` OOP lesson में हैं।

**कब इस्तेमाल न करें:** decorators के गहरे stacks से stack traces और debugging मुश्किल हो जाती है, और order मायने रखता है: `@cache` के बाहर `@retry` का behaviour उल्टे order से अलग होता है।

:::warning[Async caching वाला जाल]
`async def` पर `functools.lru_cache` लगाने से **coroutine object** cache होता है, उसका result नहीं। दूसरी call को पहले से awaited coroutine मिलता है और `RuntimeError: cannot reuse already awaited coroutine` raise होता है। Async-aware cache इस्तेमाल कीजिए (async wrapper के अंदर arguments से keyed एक dict, या कोई library), या `CachingProvider` की तरह provider level पर cache कीजिए।
:::

## Observer और pub/sub

**Problem:** जब कुछ होता है (कोई model down हो जाता है, interview ख़त्म होता है), तो कई independent हिस्सों को react करना होता है: Slack alert, status page, email, metrics। जो चीज़ event detect करती है, उसे इन सबके बारे में पता नहीं होना चाहिए।

**Solution:** subscribers अपनी interest register करते हैं, और subject उन सबको notify करता है।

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

Node में `EventEmitter` built-in observer है। ध्यान दीजिए कि इसके listeners **synchronously** चलते हैं, registration के order में:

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
| कौन किसे जानता है | Subject अपने observers की list रखता है | Publishers और subscribers सिर्फ़ एक **topic** जानते हैं, बीच में एक broker होता है |
| कहाँ | In-process | Processes और services के पार |
| Delivery | सीधी function calls | Broker के ज़रिए: Redis pub/sub, SNS, EventBridge, Kafka |
| Failure handling | आपका code | Broker features: retries, DLQs, durability (broker पर depend करता है) |

:::yourwork[Relate outage notifier]
आपका Relate notifier (realtime-downtime-structured-alerts-server) किसी model का status बदलने पर subscribers को notify करता है। यही observer pattern है। Check कीजिए: क्या ये in-process emitter है, या ये Redis, SNS या WebSockets से होकर जाता है (जिससे ये pub/sub बन जाता है)? अगर किसी एक subscriber का webhook hang हो जाए तो क्या होता है? क्या वो बाकियों को block कर देता है, और क्या कोई timeout या retry है? आपसे ठीक यही follow-up सवाल पूछे जाएँगे।
:::

**कब इस्तेमाल न करें:** अगर सिर्फ़ एक ही ज़रूरी reaction है, तो सीधी call ज़्यादा साफ़ है। Event-driven flows को trace करना मुश्किल होता है ("ये event कौन handle करता है?"), और in-process observers crash होने पर events खो देते हैं।

## Singleton (और ये अक्सर anti-pattern क्यों है)

**Problem:** आपको ठीक एक shared instance चाहिए: config, connection pool, SDK client।

GoF तरीका construction को override करता है ताकि `Config()` हमेशा वही object लौटाए। **Python में इसकी ज़रूरत शायद ही पड़ती है**, क्योंकि **modules ख़ुद singletons हैं**: एक module एक बार execute होता है, फिर `sys.modules` में cache हो जाता है।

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

इसी problem का Next.js version: dev में hot reload modules को दोबारा execute करता है, जिससे हर बार नया database client बनता है। आम fix इसे `globalThis` पर cache करता है:

```ts
import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };
export const prisma = globalForPrisma.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
```

**इसे anti-pattern क्यों माना जाता है:**
- ये **छुपा हुआ global state** है: कोई भी function इस तक पहुँच सकता है, तो dependencies signatures में दिखती ही नहीं।
- इसे **test करना मुश्किल** है: आप आसानी से एक test को fake और दूसरे को असली चीज़ नहीं दे सकते।
- **Import-time side effects**: module import होते ही DB से connect करने से cold starts slow होते हैं और tests टूटते हैं।
- Threads या tasks के बीच shared mutable state race conditions को न्योता देता है।

**कब ठीक है:** stateless या thread-safe shared resources, जैसे HTTP connection pool या SDK client। **AWS Lambda** में SDK clients को handler के *बाहर* बनाइए ताकि warm invocations उन्हें reuse करें। ये एक सोचा-समझा, समझदारी वाला singleton है।

## Dependency Injection (DI)

**Problem:** अगर कोई class अपनी dependencies ख़ुद बनाती है (`self.llm = AsyncOpenAI()`), तो आप उन्हें tests, दूसरे environments या दूसरे vendors के लिए बदल नहीं सकते।

**Solution:** dependencies को **बाहर से अंदर** pass कीजिए, आम तौर पर constructor के ज़रिए। Object बताता है कि उसे क्या चाहिए, और बाहर की कोई चीज़ (आपका `main`, कोई framework, कोई container) उसे wire करती है।

FastAPI में `Depends` के साथ DI built-in है, और `dependency_overrides` से fakes के साथ testing बहुत आसान हो जाती है:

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

(`create_provider`, `Message` और `FakeProvider` पिछले examples से आते हैं। Production में आप `get_provider` को cache करेंगे ताकि हर request पर client दोबारा न बने।)

**कब इस्तेमाल न करें:** भारी-भरकम DI *containers* (auto-wiring frameworks) Python और TypeScript में आम तौर पर overkill हैं। Plain constructor parameters और एक composition root (`main.py`) 95% ज़रूरतें पूरी कर देते हैं।

::video{id="2ejbLVkCndI" title="Dependency INVERSION vs Dependency INJECTION in Python — ArjanCodes"}

## Builder

**Problem:** किसी complex object को step by step बनाना, optional parts, ordering rules और validation के साथ। System message, few-shot examples, retrieved context (एक size budget के अंदर) और सवाल वाला prompt इसका perfect case है।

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

**आपके stack में:** MeitY RAG assistant history, retrieved chunks और instructions को जोड़ता है। Builder उस logic को handlers में बिखरे f-strings की जगह एक tested जगह पर रखता है।

**कब इस्तेमाल न करें:** simple objects के लिए Python के keyword arguments और dataclasses पहले से ही named, optional parameters देते हैं। तीन fields वाले object के लिए builder बस दिखावा है।

## Chain of Responsibility

**Problem:** एक request कई steps से होकर गुज़रती है, और कोई भी step उसे **handle करके रोक** सकता है, या **आगे pass** कर सकता है: authentication, guardrails, cache lookup, routing, और आख़िर में LLM।

**Solution:** हर handler को request और एक `next` function मिलता है। Express middleware (`(req, res, next)`) बिल्कुल यही pattern है।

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

**आपके stack में:** MeitY intent router (greeting / harmful / असली सवाल) retrieval से पहले short-circuit कर देता है, यही chain-of-responsibility वाली सोच है। LangChain का `prompt | model | parser` pipe इससे जुड़ा एक idea है, एक pipeline, जिसमें हर step हमेशा चलता है।

**कब इस्तेमाल न करें:** जब steps का order fixed है और कुछ भी short-circuit नहीं होता, तो function calls का एक सीधा sequence पढ़ने और debug करने में ज़्यादा आसान है।

## Repository

**Problem:** SQL में उलझा business logic test करना मुश्किल होता है, और आपको एक ही database से बाँध देता है।

**Solution:** collection जैसा एक interface (`get`, `add`, `list_for_candidate`) जो persistence को छुपाता है। Business code repository से बात करता है। Tests in-memory version इस्तेमाल करते हैं।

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

**कब इस्तेमाल न करें:** छोटे CRUD app में जहाँ आपका ORM (Prisma, SQLAlchemy, Django) पहले से repository की तरह काम करता है, उसे फिर से wrap करने से बस boilerplate बढ़ता है। ऐसी "generic repositories" मत बनाइए जो बस हर ORM method को दोबारा expose करें। वही queries expose कीजिए जिनकी आपके domain को सच में ज़रूरत है।

:::interview[आपने production में कौन से design patterns इस्तेमाल किए हैं?]
"जिन पर मैं सच में भरोसा करता हूँ वो हैं strategy, factory, adapter और decorator, आम तौर पर साथ-साथ। मेरे super-agent project में हर LLM vendor एक adapter में wrap है जो एक provider interface implement करता है, यही strategy है। एक factory startup पर config से सही वाला बनाती है। Retries, caching और fallback जैसा cross-cutting behaviour उन wrappers में रहता है जो वही interface implement करते हैं, इसलिए वो stack हो जाते हैं: यही decorator pattern है, जो vendor code को retry logic से आज़ाद रखता है। Notifications के लिए मेरा outage notifier observer pattern इस्तेमाल करता है, तो Slack, status page और email independent subscribers हैं। और मैं हर जगह constructor injection इस्तेमाल करता हूँ, ताकि tests में fake provider लगाया जा सके। Singletons को लेकर भी मैं सावधान रहता हूँ। Shared SDK clients को मैं module level पर रखता हूँ, जो stateless clients के लिए ठीक है, लेकिन global mutable state से बचता हूँ क्योंकि उससे testing बहुत मुश्किल हो जाती है।"
:::

## Summary table

| Pattern | AI backend में एक line का use case |
|---|---|
| Strategy | एक interface के पीछे chunking strategies या LLM providers बदलना |
| Factory (+ registry) | Config string से सही provider या tool बनाना। नई classes ख़ुद register होती हैं |
| Adapter | Azure, OpenAI और Gemini SDK responses को अपने types में wrap करना |
| Facade | `LLMGateway.ask()` routing, caching, retries और metrics को छुपाता है |
| Decorator | Functions पर `@retry` और `@timed`। Objects पर `CachingProvider(provider)` |
| Observer / pub-sub | Model status बदलने पर Slack, status page और email को अलग-अलग notify करना |
| Singleton | हर process में एक SDK client या settings object (module-level, GoF नहीं) |
| Dependency Injection | Providers और repositories बाहर से pass करना। Tests के लिए overrides के साथ FastAPI `Depends` |
| Builder | System text, examples, budget वाले context और सवाल से prompts बनाना |
| Chain of Responsibility | Guardrail, फिर cache, फिर router, फिर LLM। कोई भी step जवाब देकर रोक सकता है |
| Repository | Prod में Postgres पर `InterviewRepository`, tests में in-memory |

## खुद को जाँचें

:::question[Strategy और Factory में क्या फ़र्क है?]
Strategy behavioural है: एक interface के पीछे कई interchangeable algorithms, जिन्हें caller चुनता और बदलता है, जैसे LLM providers या chunkers। Factory creational है: ये encapsulate करती है कि *कौन सी* concrete class instantiate करनी है और कैसे, अक्सर config से। दोनों अक्सर साथ इस्तेमाल होते हैं: factory strategy object बनाती है, और बाकी code उसे interface के ज़रिए इस्तेमाल करता है।
:::

:::question[Adapter बनाम Facade बनाम Decorator?]
तीनों किसी चीज़ को wrap करते हैं। Adapter एक interface को दूसरे interface में बदलता है जो आपका code expect करता है, जैसे Azure के sentiment response को एक `score()` method में। Facade पूरे subsystem के ऊपर एक ज़्यादा simple interface रखता है, जैसे routing, caching और metrics के ऊपर `LLMGateway.ask()`। Decorator *वही* interface रखता है और behaviour जोड़ता है, जैसे किसी provider के चारों ओर caching या retries।
:::

:::question[Python decorator और GoF Decorator pattern में क्या फ़र्क है?]
Python decorator किसी function या class को definition के समय wrap करने का syntax है: `@deco` का मतलब है `f = deco(f)`। GoF decorator किसी object को runtime पर एक दूसरे object से wrap करता है जो वही interface implement करता है, तो wrappers को dynamically stack किया जा सकता है, जैसे `Caching(Retrying(provider))`। दोनों original code बदले बिना behaviour जोड़ते हैं।
:::

:::question[Singleton को अक्सर anti-pattern क्यों कहा जाता है? Python में आप इसकी जगह क्या इस्तेमाल करते हैं?]
ये छुपा हुआ global state है: dependencies function signatures में नहीं दिखतीं, tests आसानी से fakes नहीं लगा पाते, और import-time side effects और shared mutable state से bugs आते हैं। Python में मैं modules के cache होने पर भरोसा करता हूँ, तो मैं module-level instance या `get_settings()` जैसा `lru_cache` वाला getter इस्तेमाल करता हूँ, और जहाँ testability मायने रखती है वहाँ dependency injection से चीज़ें pass करता हूँ। Shared stateless clients (जैसे Lambda में SDK clients) एक ठीक-ठाक exception हैं।
:::

:::question[Observer बनाम pub/sub?]
Observer pattern में subject सीधे अपने observers को रखता और call करता है, in-process, जैसे Node के EventEmitter में। Pub/sub में publishers और subscribers एक broker से decoupled होते हैं और सिर्फ़ एक topic name share करते हैं: SNS, Redis pub/sub, Kafka। ये services के पार काम करता है और durability और retries जोड़ सकता है, लेकिन इसकी कीमत operational complexity है।
:::

:::question[FastAPI में dependency injection testing में कैसे मदद करता है?]
Endpoints अंदर clients construct करने की जगह `Depends(get_provider)` से dependencies declare करते हैं। Tests में `app.dependency_overrides[get_provider] = lambda: FakeProvider(...)` imports को patch किए बिना एक deterministic fake लगा देता है। फिर endpoint logic जल्दी, offline और मुफ़्त में test हो जाता है।
:::

:::question[अपने काम से Chain of Responsibility का एक example दीजिए।]
एक LLM request pipeline जिसमें हर handler जवाब देकर रोक सकता है, या request आगे pass कर सकता है: एक guardrail साफ़ दिखने वाली injection attempts block करता है, एक cache दोहराए गए जवाब लौटाता है, एक router greetings का सीधे जवाब देता है, और तभी जाकर महँगी RAG call होती है। `next()` वाला Express middleware भी यही pattern है। MeitY intent router का greetings और harmful queries को short-circuit करना मेरे काम से सबसे क़रीबी असली example है।
:::

:::question[आप Repository pattern कब इस्तेमाल नहीं करेंगे?]
एक छोटी CRUD service में जहाँ ORM पहले से एक साफ़, testable data-access layer देता है, वहाँ अलग repository बस methods duplicate करती है। ये तब काम की है जब domain logic काफ़ी हो, जब आपको fast in-memory tests चाहिए, या जब complex queries छुपानी हों या storage बदलना हो। तब भी generic CRUD wrapper की जगह domain-specific queries expose कीजिए।
:::

## बोलकर बताइए

1. तीन patterns चुनिए और बताइए कि हर एक super-agent, Relate या MeitY assistant में कहाँ दिखता है। जहाँ आप ये बता रहे हैं कि ये कैसा *होना चाहिए*, वहाँ ईमानदारी रखिए।
2. LLM gateway diagram याद से draw कीजिए और हर box पर pattern का नाम लिखिए।
3. Code review में singleton database client के ख़िलाफ़ argue कीजिए, फिर Lambda में module-level SDK client के पक्ष में argue कीजिए।
