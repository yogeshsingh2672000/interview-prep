---
title: "Python Runtime: GIL, asyncio, Generators और Gotchas"
summary: समझाइए कि CPython code को कैसे execute करता है, GIL असल में क्या करता है, thread, process या asyncio कब इस्तेमाल करें, और rate limits, timeouts, retries और validated structured output के साथ production-grade async LLM code लिखिए।
week: 5
order: 3
minutes: 40
tags: [python, asyncio, gil, concurrency, pydantic]
source_hash: edd885900ffa
---

## CPython आपका code कैसे चलाता है

"Python interpreted है" यह बात आधी ही सच है। CPython (standard implementation, जो C में लिखा है) पहले आपके source को **bytecode** में **compile** करता है, फिर एक **interpreter loop** उस bytecode को एक-एक instruction करके execute करता है।

```mermaid
flowchart LR
    S["source .py"] --> T["tokenizer and parser"]
    T --> A["AST"]
    A --> C["compiler"]
    C --> B["bytecode (cached as .pyc in __pycache__)"]
    B --> E["eval loop: executes bytecode on a stack machine"]
```

Bytecode देखना हो तो `dis` module से देख सकते हैं:

```python
import dis


def add_tax(price, rate):
    return price * (1 + rate)


dis.dis(add_tax)
```

```text
  RESUME                   0
  LOAD_FAST_BORROW         0 (price)
  LOAD_SMALL_INT           1
  LOAD_FAST_BORROW         1 (rate)
  BINARY_OP                0 (+)
  BINARY_OP                5 (*)
  RETURN_VALUE
```

(यह Python 3.14 का output है। Instruction के नाम version के साथ बदलते रहते हैं, लेकिन idea वही रहता है: एक stack machine values को push करती है, उन पर operation करती है और return करती है।)

जानने लायक बातें:
- `.pyc` files bytecode को cache करती हैं, ताकि अगले import पर बिना बदले module को दोबारा compile न करना पड़े। इनसे **startup** तेज़ होता है, execution नहीं।
- **3.11** से CPython में एक *specializing adaptive interpreter* है: जो instructions बार-बार चलते हैं (hot instructions), उन्हें type-specialized versions में rewrite कर दिया जाता है (जैसे ints के लिए specialized add)। 3.11+ के काफ़ी तेज़ होने की एक बड़ी वजह यही है।
- 3.13 में एक experimental JIT compiler आया, जो default में बंद रहता है।
- हर value एक heap पर allocated **object** है, जिसका एक reference count होता है। GIL को समझने की चाबी यही detail है।

## GIL (Global Interpreter Lock)

### यह क्या है

GIL CPython के अंदर एक mutex है: **एक interpreter process में एक समय पर सिर्फ़ एक thread ही Python bytecode execute कर सकता है**। आप 8 threads start कर सकते हैं, लेकिन किसी भी पल उनमें से सिर्फ़ एक ही Python code चला रहा होता है।

### यह क्यों है

CPython memory को **reference counting** से manage करता है: हर object का एक counter होता है, जो references बनने पर बढ़ता है और हटने पर घटता है, और zero होते ही object free हो जाता है। अगर दो threads बिना lock के एक ही समय पर counter बदल दें, तो counts गड़बड़ हो जाएँगे, जिससे memory leak या use-after-free crash होंगे। हर object पर अलग-अलग fine-grained lock लगाने की बजाय एक global lock इन सबको (और C extensions के internals को) बचाने का सीधा और तेज़ तरीका है। इससे single-threaded code भी तेज़ रहता है।

### यह कैसे behave करता है

- चलता हुआ thread **I/O पर block होने पर GIL छोड़ देता है** (socket read, file read, `time.sleep`), और समय-समय पर भी छोड़ता है (default में हर 5 ms, देखें `sys.getswitchinterval()`), ताकि बाकी threads को भी मौका मिले।
- **C extensions भारी काम के दौरान इसे release कर सकते हैं।** NumPy, PyTorch, hashlib और कई compression libraries ऐसा करती हैं, इसलिए उनकी number-crunching threads में parallel *चल सकती है*।

### असर: I/O-bound बनाम CPU-bound

| Workload | Threads से फ़ायदा? | क्यों |
|---|---|---|
| **I/O-bound** (LLM APIs को HTTP calls, DB queries, S3) | **हाँ** | Network का इंतज़ार करते समय GIL release हो जाता है, इसलिए कई threads एक साथ इंतज़ार कर सकते हैं |
| **CPU-bound pure Python** (parsing, बड़े corpus पर regex, Python में tokenizing) | **नहीं** | एक समय पर सिर्फ़ एक thread bytecode चलाता है। Threads उल्टा switching overhead जोड़ देते हैं |
| **C extensions में CPU-bound** (NumPy, PyTorch) | अक्सर हाँ | भारी काम के दौरान extension GIL release कर देता है |

```python
import time
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor


def cpu_work(n: int) -> int:
    total = 0
    for i in range(n):
        total += i * i
    return total


def timed(label, fn):
    t0 = time.perf_counter()
    fn()
    print(f"{label:<10} {time.perf_counter() - t0:.2f}s")


if __name__ == "__main__":  # required for process pools on Windows and macOS
    N, JOBS = 20_000_000, 4
    timed("serial", lambda: [cpu_work(N) for _ in range(JOBS)])
    with ThreadPoolExecutor(JOBS) as ex:
        timed("threads", lambda: list(ex.map(cpu_work, [N] * JOBS)))
    with ProcessPoolExecutor(JOBS) as ex:
        timed("processes", lambda: list(ex.map(cpu_work, [N] * JOBS)))
```

एक laptop पर इसका output लगभग `serial 8.7s`, `threads 12.2s`, `processes 6.2s` आया। Threads serial से भी *धीमे* थे (GIL contention की वजह से), और processes तेज़ थे। जितने ज़्यादा cores खाली हों, processes का time उतना ही serial को cores की संख्या से भाग देने के करीब पहुँचता है।

:::warning[GIL आपके code को thread-safe नहीं बनाता]
`counter += 1` कई bytecode instructions हैं (load, add, store), और इनके बीच thread switch हो सकता है, इसलिए updates खो सकते हैं। नए CPython versions सिर्फ़ कुछ खास points पर ही threads switch करते हैं, इसलिए जल्दी में किया गया test अक्सर ठीक *दिखता* है। यह किस्मत है, safety नहीं, और free-threaded build पर यह आसानी से टूट जाता है। Shared mutable state को `threading.Lock` से protect करें, या उसे share ही न करें (queues इस्तेमाल करें)।
:::

### Free-threaded Python (बिना GIL के)

**PEP 703** ने GIL को optional बना दिया। Python **3.13** में एक *experimental* free-threaded build आया (`python3.13t` executable), और **3.14** में यह build *officially supported* हो गया, लेकिन यह अभी भी **एक अलग, optional build** है: default `python` में GIL अभी भी है। Free-threaded build पर CPU-bound threads सच में parallel चलते हैं। Trade-offs: single-threaded code थोड़ा धीमा होता है, और C extensions को compatibility declare करनी पड़ती है, वरना उन्हें import करते ही GIL फिर से enable हो जाता है। Interview line: *"GIL को एक opt-in free-threaded build के ज़रिए धीरे-धीरे हटाया जा रहा है। आज production के लिए मैं CPU-bound काम के लिए अब भी processes और I/O के लिए asyncio चुनता हूँ।"*

::video{id="Obt-vMVdM8s" title="Understanding the Python GIL — David Beazley"}

## Threads बनाम processes बनाम asyncio

| | `threading` | `multiprocessing` / `ProcessPoolExecutor` | `asyncio` |
|---|---|---|---|
| Parallel CPU काम | नहीं (GIL के साथ) | **हाँ**: हर process का अपना interpreter और अपना GIL होता है | नहीं: single thread |
| Concurrent I/O | हाँ | हाँ, लेकिन भारी | **हाँ, और सबसे सस्ता**: एक thread पर हज़ारों tasks |
| हर unit की memory cost | ~MBs (OS thread stack) | दसियों MB (पूरा interpreter) | ~KBs (एक coroutine object) |
| Switching | Preemptive (OS तय करता है) | अलग-अलग processes | **Cooperative**: सिर्फ़ `await` पर |
| Data sharing | Shared memory, इसलिए locks चाहिए | Processes के बीच data को pickle करना पड़ता है | Shared, और awaits के बीच locks की ज़रूरत नहीं |
| किसके लिए best | सिर्फ़ sync वाली I/O libraries (boto3, requests) | CPU-heavy pure Python: PDF parsing, feature extraction | बहुत सारी concurrent network calls: LLM APIs, HTTP, async DB drivers |

Rule of thumb: **async libraries वाला I/O-bound काम → asyncio। sync libraries वाला I/O-bound काम → threads। CPU-bound → processes।**

## asyncio को गहराई से समझें

### Model

- `async def` function एक **coroutine function** है। इसे call करने पर एक **coroutine object** मिलता है, और अभी कुछ भी *नहीं* चलता।
- `await x` का मतलब है "मुझे यहाँ तब तक रोक दो जब तक `x` पूरा न हो जाए, और इस बीच event loop को बाकी चीज़ें चलाने दो"।
- **Event loop** एक single-threaded scheduler है। यह एक task को तब तक चलाता है जब तक वह किसी ऐसी चीज़ पर `await` न करे जो अभी ready नहीं है (जैसे network response), फिर उसे किनारे रखकर कोई दूसरा ready task चलाता है। जब OS बताता है कि socket में data आ गया है, तो रुका हुआ task फिर से ready हो जाता है।
- **Task** एक coroutine को wrap करता है और उसे *concurrently* चलने के लिए schedule करता है (`asyncio.create_task`)। Coroutines को एक के बाद एक await करेंगे तो वे **sequentially** चलेंगे।

```python
import asyncio
import time


async def call_llm(prompt: str) -> str:
    await asyncio.sleep(1)  # stands in for a 1-second network call
    return f"answer to {prompt}"


async def sequential():
    return [await call_llm(p) for p in ["a", "b", "c"]]  # ~3 s: one after another


async def concurrent():
    return await asyncio.gather(*(call_llm(p) for p in ["a", "b", "c"]))  # ~1 s: overlapped


t0 = time.perf_counter()
asyncio.run(concurrent())
print(f"{time.perf_counter() - t0:.1f}s")  # 1.0s
```

::video{id="GpqAQxH1Afc" title="Next-Level Concurrent Programming In Python With Asyncio — ArjanCodes"}

### Production pattern: bounded concurrency, timeouts, partial failure

`gather` से एक साथ 500 LLM calls भेजेंगे तो rate limits (HTTP 429) लग जाएँगी। एक **semaphore** यह limit तय करता है कि एक समय पर कितनी requests in flight रहें:

```python
import asyncio
import random


async def call_llm(prompt: str) -> str:  # stand-in for an SDK call
    await asyncio.sleep(random.uniform(0.2, 1.0))
    return f"summary of {prompt!r}"


async def summarize_all(docs: list[str], max_concurrency: int = 5) -> list:
    sem = asyncio.Semaphore(max_concurrency)  # at most 5 requests in flight

    async def one(doc: str) -> str:
        async with sem:
            async with asyncio.timeout(10):  # Python 3.11+: a per-call deadline
                return await call_llm(doc)

    # return_exceptions=True: one failed doc doesn't throw away the other 19 results
    return await asyncio.gather(*(one(d) for d in docs), return_exceptions=True)


results = asyncio.run(summarize_all([f"doc {i}" for i in range(20)]))
failures = [r for r in results if isinstance(r, Exception)]
```

Semaphore *concurrency* को limit करता है, *rate per minute* को नहीं। Hard RPM या TPM quotas के लिए एक token-bucket limiter जोड़ें, और `Retry-After` headers का पालन करें।

**`gather` बनाम `TaskGroup`.** `gather` में (`return_exceptions` के बिना) पहला exception ऊपर propagate होता है, लेकिन **बाकी tasks चलते रहते हैं**, बिना किसी की निगरानी के (orphaned)। `asyncio.TaskGroup` (3.11+) *structured concurrency* देता है: अगर एक task fail होता है, तो उसके siblings **cancel** हो जाते हैं, और errors एक साथ एक `ExceptionGroup` के रूप में सामने आते हैं।

```python
async def enrich(doc: str) -> dict:
    async with asyncio.TaskGroup() as tg:
        summary = tg.create_task(call_llm(f"summarize: {doc}"))
        entities = tg.create_task(call_llm(f"extract entities: {doc}"))
    # Leaving the block means both are finished. If either failed, the other was cancelled.
    return {"summary": summary.result(), "entities": entities.result()}
```

### Cancellation

किसी task को cancel करने पर (`task.cancel()`, timeout expire होना, या streaming endpoint से client का disconnect होना) `asyncio.CancelledError` **उसी `await` पर raise होता है जहाँ task रुका हुआ है**। Cleanup करें और फिर **re-raise** करें:

```python
async def stream_answer(prompt: str):
    try:
        ...  # stream tokens to the client
    except asyncio.CancelledError:
        # user pressed Stop or disconnected: record partial usage, then propagate
        raise
```

`CancelledError` `Exception` से नहीं, `BaseException` से inherit करता है, इसलिए `except Exception` उसे नहीं निगलेगा। लेकिन bare `except:` या `except BaseException:` उसे निगल लेंगे, और cancellation और timeouts दोनों टूट जाएँगे।

### asyncio का नंबर-एक bug: event loop को block करना

Loop **एक thread** है। कोई भी synchronous call जो समय लेती है, उस server की **हर** request को freeze कर देती है: जब तक वह return नहीं करती, और कुछ नहीं चलता।

| Blocking call | Async-friendly replacement |
|---|---|
| `time.sleep(1)` | `await asyncio.sleep(1)` |
| `requests.get(url)` | `httpx.AsyncClient().get(url)` (या aiohttp) |
| boto3 (sync), दूसरे sync SDKs | `await asyncio.to_thread(client.converse, **kwargs)` |
| psycopg2 (sync DB driver) | asyncpg, psycopg 3 async, SQLAlchemy async |
| CPU-heavy काम (PDF parsing, बड़ा JSON, tokenizing) | `loop.run_in_executor(process_pool, fn, arg)` |

```python
import asyncio
from concurrent.futures import ProcessPoolExecutor


def parse_pdf(path: str) -> str:  # CPU-heavy and synchronous
    return f"text of {path}"


async def ingest(paths: list[str]) -> list[str]:
    loop = asyncio.get_running_loop()
    with ProcessPoolExecutor() as pool:  # true parallelism for CPU work
        return await asyncio.gather(*(loop.run_in_executor(pool, parse_pdf, p) for p in paths))


if __name__ == "__main__":  # process pools need this guard on Windows and macOS
    print(asyncio.run(ingest(["a.pdf", "b.pdf"])))

# I/O-bound sync code goes to the default thread pool instead:
#   text = await asyncio.to_thread(sync_function, arg)
```

:::tip
`PYTHONASYNCIODEBUG=1` (या `asyncio.run(main(), debug=True)`) के साथ चलाइए, तो asyncio हर उस callback को log करेगा जो loop को 100 ms से ज़्यादा block करता है। छुपा हुआ `requests.get` ढूँढने का यह तेज़ तरीका है।
:::

:::yourwork[आपके code में यह कहाँ दिखता है]
- **MeitY RAG assistant:** आप parallel LLM calls चलाते हैं। क्या वे `gather` किए गए coroutines हैं, threads हैं, या दोनों? Concurrency को कौन cap करता है? जब एक call timeout हो जाती है तो क्या होता है: पूरा answer fail होता है, या वह degrade होकर भी चलता रहता है?
- **Friday / super-agent:** अगर async code के अंदर Bedrock को boto3 से call किया जा रहा है, तो उसे `asyncio.to_thread` (या async client) से होकर जाना चाहिए, वरना हर model call के दौरान loop block रहेगा।
- **Tern (Node):** "single thread को block मत करो" वाला यही rule Node के event loop पर भी लागू होता है। देखें [JS runtime और React](lesson:js-runtime-react)।
:::

## Generators और iterators

**Iterator** कोई भी ऐसा object है जिसमें `__next__` (जो अगला item देता है, या `StopIteration` raise करता है) और `__iter__` हो। **Generator** इसे लिखने का आसान तरीका है: एक function जिसमें `yield` हो।

- Generator function को call करने पर generator object मिलता है। जब तक आप iterate नहीं करते, **कुछ नहीं चलता**।
- हर `next()` function को अगले `yield` तक चलाता है, value दे देता है, और function की state (locals, position) को अगली call तक **freeze** कर देता है।
- यह **lazy** है (values ज़रूरत पड़ने पर बनती हैं) और **single-pass** है (एक बार ख़त्म हुआ, तो ख़त्म)।

RAM से कहीं बड़े corpus को एक-एक item करके process करने का तरीका यही है:

```python
import itertools
from pathlib import Path
from typing import Iterable, Iterator


def read_docs(folder: str) -> Iterator[tuple[str, str]]:
    for path in Path(folder).glob("*.txt"):
        yield path.name, path.read_text(encoding="utf-8")  # one file in memory at a time


def chunk(docs: Iterable[tuple[str, str]], size: int = 1000) -> Iterator[dict]:
    for name, text in docs:
        for i in range(0, len(text), size):
            yield {"source": name, "text": text[i:i + size]}


def batched(items: Iterable[dict], n: int) -> Iterator[list[dict]]:
    it = iter(items)
    while batch := list(itertools.islice(it, n)):
        yield batch  # Python 3.12+ has itertools.batched (it yields tuples)


for batch in batched(chunk(read_docs("./corpus")), 64):
    print(len(batch), "chunks, ready for one embedding API call")
```

जब तक `for` loop खींचता नहीं, कुछ भी पढ़ा नहीं जाता। Folder में 10 files हों या 10 million, memory flat रहती है। इससे जुड़े tools: generator expressions `(x * 2 for x in xs)`, `yield from other_generator`, और **async generators** (`async def` + `yield`, जिन्हें `async for` से consume किया जाता है), जो LLM tokens को stream करने के लिए सबसे natural shape हैं:

```python
async def stream_tokens(client, model: str, prompt: str):
    stream = await client.chat.completions.create(
        model=model, messages=[{"role": "user", "content": prompt}], stream=True)
    async for event in stream:
        if event.choices and event.choices[0].delta.content:
            yield event.choices[0].delta.content
```

## Decorators

Decorator एक function है जो एक function लेता है और एक नया function return करता है। `def f` के ऊपर `@retry(...)` का मतलब है `f = retry(...)(f)`। Retries, timing, caching या auth checks जैसे cross-cutting behaviour जोड़ने का यही standard तरीका है।

Async LLM calls के लिए एक production-grade **retry with exponential backoff and jitter**:

```python
import asyncio
import functools
import random


def retry(*, attempts: int = 4, base_delay: float = 0.5, max_delay: float = 8.0,
          retry_on: tuple[type[BaseException], ...] = (TimeoutError, ConnectionError)):
    """Retry an async function with exponential backoff and full jitter."""
    def decorator(fn):                      # layer 2: receives the function
        @functools.wraps(fn)                # keep __name__, __doc__, signature
        async def wrapper(*args, **kwargs):  # layer 3: receives each call's arguments
            for attempt in range(1, attempts + 1):
                try:
                    return await fn(*args, **kwargs)
                except retry_on:
                    if attempt == attempts:
                        raise               # out of attempts: surface the real error
                    delay = min(max_delay, base_delay * 2 ** (attempt - 1))
                    await asyncio.sleep(random.uniform(0, delay))  # jitter spreads retries out
        return wrapper
    return decorator                        # layer 1, retry(...), receives configuration


@retry(attempts=5)
async def ask(prompt: str) -> str:
    ...
```

हर हिस्सा क्यों ज़रूरी है:
- **Exponential backoff** (0.5 s, 1 s, 2 s, 4 s...) overloaded provider को संभलने का समय देता है।
- **Jitter** (cap तक का random delay) उन 1,000 clients को, जो एक साथ fail हुए थे, ठीक एक ही पल में retry करने से रोकता है (इसे *thundering herd* कहते हैं)।
- **सिर्फ़ transient errors पर retry करें** (timeouts, 429, 5xx)। 400 Bad Request को retry करने से वह बस पाँच बार fail होगा।
- **`functools.wraps`**: इसके बिना `ask.__name__` `"wrapper"` बन जाता है। Logs, metrics और FastAPI जैसे frameworks, जो signatures inspect करते हैं, सब confuse हो जाते हैं।
- OpenAI और Anthropic के SDKs **पहले से retry करते हैं** (default में 2 retries)। `max_retries` adjust किए बिना उनके ऊपर अपना retry मत लगाइए, वरना एक failure 15 requests बन जाएगा।

::video{id="FsAPt_9Bf3U" title="Python Tutorial: Decorators - Dynamically Alter The Functionality Of Your Functions — Corey Schafer"}

## Context managers

`with` setup और teardown की guarantee देता है, exceptions आने पर भी। Context manager `__enter__` और `__exit__` implement करता है (`async with` के लिए `__aenter__` और `__aexit__`)। इसे लिखने का सबसे आसान तरीका `contextlib.contextmanager` है:

```python
import time
from contextlib import contextmanager


@contextmanager
def span(name: str):
    t0 = time.perf_counter()
    try:
        yield  # the body of the `with` block runs here
    finally:
        print(f"{name}: {(time.perf_counter() - t0) * 1000:.0f}ms")


with span("retrieval"):
    time.sleep(0.05)  # retrieval: 50ms
```

रोज़ के examples: `with open(...)`, `with lock:`, DB transactions (`with conn.transaction():` commit या rollback करता है), `async with httpx.AsyncClient() as client:` (connections बंद करता है), और FastAPI का `lifespan`, जो startup पर shared clients बनाता है और shutdown पर उन्हें बंद करता है। अगर `__exit__` `True` return करे, तो exception **suppress** हो जाता है, जो आप शायद ही कभी चाहते हैं।

## dataclasses बनाम Pydantic

| | `@dataclass` | Pydantic `BaseModel` |
|---|---|---|
| मकसद | **भरोसेमंद** internal data के लिए एक typed container | **Untrusted** external data को **validate और parse** करना |
| Runtime पर type checking | कोई नहीं: `Point(x="oops")` भी accept हो जाता है | Validate और coerce करता है, `ValidationError` raise करता है |
| JSON parsing | Manual | `Model.model_validate_json(raw)` |
| JSON Schema | नहीं | `Model.model_json_schema()` |
| Speed | Construct करने में बहुत तेज़ | तेज़ (v2 में Rust core), लेकिन validation की कुछ cost है |
| किसके लिए | Internal value objects (`Message`, `Completion`) | API bodies, config, **LLM structured output** |

LLM output untrusted external data है, इसलिए उसे validate कीजिए:

```python
import json
from typing import Literal

from pydantic import BaseModel, Field, ValidationError


class Assessment(BaseModel):
    cefr_level: Literal["A1", "A2", "B1", "B2", "C1", "C2"]
    fluency: float = Field(ge=0, le=1)
    strengths: list[str] = Field(max_length=5)
    summary: str


raw = '{"cefr_level": "B2", "fluency": 1.3, "strengths": ["vocabulary"], "summary": "Clear."}'
try:
    Assessment.model_validate_json(raw)
except ValidationError as e:
    print(e.errors()[0]["loc"], e.errors()[0]["msg"])  # ('fluency',) Input should be less than or equal to 1


async def get_assessment(provider, transcript: str, max_attempts: int = 3) -> Assessment:
    schema = json.dumps(Assessment.model_json_schema())
    messages = [Message("system", f"Return ONLY JSON matching this schema: {schema}"),
                Message("user", transcript)]
    for _ in range(max_attempts):
        raw = (await provider.complete(messages)).text
        try:
            return Assessment.model_validate_json(raw)
        except ValidationError as e:  # feed the exact error back so the model can fix it
            messages += [Message("assistant", raw),
                         Message("user", f"That JSON was invalid: {e}. Return corrected JSON only.")]
    raise ValueError("model failed to produce valid output")
```

Providers के native structured-output modes होने पर भी Pydantic validation रखिए: यह semantic constraints (ranges, enums) पकड़ता है और provider की तरफ़ से होने वाले बदलावों से बचाता है। (`Message` और `provider` वही types हैं जो [OOP और polymorphism](lesson:oop-polymorphism-solid) में हैं।)

## Type hints जो मायने रखते हैं

Python ख़ुद type hints को **runtime पर enforce नहीं करता**। ये type checkers (mypy, pyright), आपके editor, और उन libraries के लिए हैं जो इन्हें जानबूझकर पढ़ती हैं (Pydantic, FastAPI)।

```python
from typing import Literal, NotRequired, Protocol, TypedDict, TypeVar


class ChatMessage(TypedDict):  # a dict with known keys: matches what SDKs accept
    role: Literal["system", "user", "assistant"]
    content: str
    name: NotRequired[str]  # optional key (3.11+)


class Retriever(Protocol):  # structural interface
    def search(self, query: str, k: int = 5) -> list[str]: ...


T = TypeVar("T")


def first_or_none(items: list[T]) -> T | None:  # generic: the return type follows the input
    return items[0] if items else None
```

SDKs को pass किए जाने वाले dict-shaped data के लिए `TypedDict`, interfaces के लिए `Protocol`, fixed string sets के लिए `Literal`, और runtime validation की ज़रूरत हो तो Pydantic इस्तेमाल करें।

## Gotchas जो interviewers को पसंद हैं

**1. Mutable default arguments.** Defaults सिर्फ़ **एक बार** evaluate होते हैं, जब function define होता है:

```python
def add_message(msg, history=[]):  # one list, shared by every call
    history.append(msg)
    return history


add_message("hi")     # ['hi']
add_message("there")  # ['hi', 'there']  <- leaked between calls, or between users


def add_message_fixed(msg, history=None):
    history = [] if history is None else history
    history.append(msg)
    return history
```

यही जाल `def log(ts=datetime.now())` में भी है: timestamp import के समय ही freeze हो जाता है। Dataclasses में `field(default_factory=list)` इस्तेमाल करें।

**2. Late-binding closures.** Closures variables को **call होने पर** lookup करते हैं, बनने पर नहीं:

```python
handlers = [lambda: i for i in range(3)]
print([h() for h in handlers])  # [2, 2, 2]
handlers = [lambda i=i: i for i in range(3)]  # bind the current value as a default
print([h() for h in handlers])  # [0, 1, 2]
```

**3. `is` बनाम `==`.** `is` identity check करता है (वही object), `==` equality check करता है। छोटे ints के लिए `a is b` true हो सकता है (-5 से 256 तक cached होते हैं) और बड़े ints के लिए false। `is` सिर्फ़ `None` और sentinels के लिए इस्तेमाल करें।

**4. List पर iterate करते हुए उसे modify करना** elements को skip कर देता है। इसकी बजाय नई list बनाइए: `[x for x in xs if keep(x)]`।

**5. Shallow copies.** `copy.copy` और `list(xs)` सिर्फ़ बाहरी container को copy करते हैं, nested objects shared रहते हैं। `[[0] * 3] * 3` **एक ही** inner list के तीन references बनाता है। `copy.deepcopy` या comprehension इस्तेमाल करें।

**6. Exceptions को निगल जाना.** `except Exception: pass` असली bugs को छुपा देता है। Bare `except:` तो `KeyboardInterrupt` और `asyncio.CancelledError` को भी पकड़ लेता है।

## Memory और references

- **Variables objects से bound नाम हैं**: `a = b` एक *reference* copy करता है, object को कभी नहीं।
- **Arguments object reference से pass होते हैं** ("call by sharing")। अगर function आपकी pass की हुई list को *mutate* करता है, तो caller को बदलाव दिखेगा। अगर वह parameter को *rebind* करता है (`xs = []`), तो caller को नहीं दिखेगा।
- **Mutable** types: `list`, `dict`, `set`, ज़्यादातर custom objects। **Immutable**: `int`, `float`, `str`, `tuple`, `frozenset`, frozen dataclasses। सिर्फ़ hashable (आमतौर पर immutable) objects ही dict keys बन सकते हैं।
- **Reference counting** ज़्यादातर objects को उसी पल free कर देती है जब उनका count zero होता है। एक **cyclic garbage collector** (`gc` module, generational) उन reference cycles को साफ़ करता है जिन्हें refcounting नहीं कर सकती। `del x` एक *नाम* हटाता है, ज़रूरी नहीं कि object भी हटे।
- **Python objects बड़े होते हैं।** एक float 24-byte का object है, ऊपर से list pointer के 8 bytes। 1,536-dimension वाला embedding Python list के रूप में लगभग 49 KB लेता है, लेकिन NumPy `float32` array के रूप में लगभग 6 KB। Vectors को NumPy arrays में या database में रखिए, floats की बड़ी-बड़ी lists के रूप में कभी नहीं।

:::interview[GIL समझाइए और बताइए कि आप Python में concurrency कैसे handle करते हैं।]
"GIL CPython में एक lock है जो एक समय पर सिर्फ़ एक thread को Python bytecode execute करने देता है। यह मुख्य रूप से इसलिए है क्योंकि reference counting thread-safe नहीं है, और एक global lock single-threaded code को तेज़ और C extensions को simple रखता है। Blocking I/O के दौरान यह release हो जाता है, और कई C extensions भारी computation के दौरान इसे release कर देते हैं। इसलिए मेरा rule है: LLM API calls जैसे I/O-bound काम के लिए मैं asyncio इस्तेमाल करता हूँ, साथ में concurrency cap करने के लिए semaphore, timeouts और backoff वाले retries। अगर boto3 जैसे sync SDK के साथ फँसा हूँ, तो उसे `asyncio.to_thread` से thread में भेज देता हूँ। बड़े PDFs parse करने जैसे CPU-bound pure-Python काम के लिए process pool इस्तेमाल करता हूँ, क्योंकि हर process का अपना GIL होता है। Python 3.13 में बिना GIL वाला एक optional free-threaded build आया, जिसे 3.14 ने officially supported बना दिया, लेकिन यह अभी भी opt-in है, इसलिए production में मैं GIL को ध्यान में रखकर design करता हूँ।"
:::

## खुद को जाँचें

:::question[Python compiled है या interpreted?]
दोनों। CPython source को bytecode में compile करता है (जो `.pyc` files में cache होता है), और फिर एक interpreter loop उस bytecode को stack machine पर execute करता है। 3.11 से interpreter hot instructions को type के हिसाब से specialize करता है, और 3.13 में एक experimental JIT आया, लेकिन standard CPython अब भी मूल रूप से एक bytecode interpreter ही है।
:::

:::question[GIL क्या है, और Python में यह क्यों है?]
एक global mutex जो एक process में एक समय पर सिर्फ़ एक thread को Python bytecode execute करने देता है। यह CPython के internals को protect करता है, ख़ासकर reference counts को, जो thread-safe नहीं हैं, और single-threaded performance और C extensions को simple रखता है। Blocking I/O पर और कई C extensions द्वारा यह release होता है, इसलिए I/O-bound threads फिर भी overlap करते हैं, लेकिन CPU-bound pure-Python threads parallel नहीं चलते।
:::

:::question[आप threads, processes या asyncio कब इस्तेमाल करेंगे?]
Async libraries के साथ बहुत सारी concurrent network calls के लिए asyncio: LLM APIs, HTTP, async DB drivers। boto3 या requests जैसी सिर्फ़-sync libraries वाले I/O के लिए threads, क्योंकि इंतज़ार के दौरान GIL release हो जाता है। CPU-bound pure-Python काम के लिए processes, क्योंकि हर process का अपना GIL होता है। Async service में CPU वाला काम process pool के साथ `run_in_executor` में जाता है, ताकि loop block न हो।
:::

:::question[आप 1,000 LLM calls rate limits से टकराए बिना और हमेशा के लिए block हुए बिना कैसे करेंगे?]
उन्हें asyncio tasks की तरह चलाइए, एक Semaphore के साथ जो in-flight requests को cap करे (और अगर strict RPM या TPM quota है तो token bucket भी)। हर call को timeout दीजिए, 429s और 5xx के लिए exponential backoff और jitter वाले retry में wrap कीजिए (Retry-After का पालन करते हुए), और `gather(..., return_exceptions=True)` इस्तेमाल कीजिए ताकि एक failure बाकी results को बर्बाद न करे। फिर failures को log करके retry या report कीजिए।
:::

:::question[asyncio.gather और TaskGroup में क्या फ़र्क है?]
`gather` awaitables को concurrently चलाता है और results को order में return करता है। `return_exceptions` के बिना पहला exception propagate होता है, लेकिन बाकी tasks बिना निगरानी के चलते रहते हैं। `TaskGroup` (3.11+) structured concurrency है: अगर कोई task fail होता है, तो उसके siblings cancel हो जाते हैं और block से बाहर निकलते समय सारे errors एक साथ ExceptionGroup के रूप में raise होते हैं।
:::

:::question[अगर आप async FastAPI endpoint के अंदर requests.get call करें तो क्या होगा?]
यह request के पूरे समय तक event loop thread को block कर देता है, इसलिए उस worker की बाकी हर request रुक जाती है, और load आने पर latency बिगड़ जाती है। इसे ठीक करने के लिए async client (httpx.AsyncClient) इस्तेमाल करें, call को `asyncio.to_thread` में wrap करें, या endpoint को plain `def` declare करें, जिसे FastAPI threadpool में चलाता है।
:::

:::question[Document processing के लिए generators क्यों इस्तेमाल करें?]
ये lazy होते हैं: हर stage (read, chunk, batch) ज़रूरत पड़ने पर items बनाती है, इसलिए memory में सिर्फ़ current item रहता है, चाहे corpus में दस files हों या दस million। ये साफ़-सुथरी pipelines में compose भी हो जाते हैं, और downstream काम, जैसे embedding batches, upstream काम ख़त्म होने से पहले ही शुरू हो सकता है।
:::

:::question[Retry decorator का shape लिखिए। functools.wraps क्यों?]
तीन layers: `retry(**config)` `decorator(fn)` return करता है, जो `wrapper(*args, **kwargs)` return करता है। Wrapper attempts पर loop चलाता है, सिर्फ़ transient errors पकड़ता है, और exponential backoff plus jitter के साथ sleep करता है, और आख़िरी attempt पर re-raise करता है। `functools.wraps` original नाम, docstring और signature को wrapper पर copy कर देता है, ताकि logs, debuggers और FastAPI जैसे frameworks को असली function ही दिखे।
:::

:::question[LLM के JSON output को parse करने के लिए dataclass या Pydantic?]
Pydantic। LLM output untrusted external data है, और Pydantic runtime पर types, enums और ranges validate करता है, JSON को सीधे parse करता है, और prompt के लिए JSON Schema भी निकाल सकता है। Dataclasses कोई runtime validation नहीं करते। ValidationError आने पर मैं error message model को वापस भेजता हूँ और गिनी-चुनी बार retry करता हूँ।
:::

:::question[Mutable default argument वाला bug क्या है?]
Default values सिर्फ़ एक बार, function definition के समय evaluate होती हैं, इसलिए `def f(history=[])` सभी calls में एक ही list share करता है, और state calls के बीच या users के बीच भी leak हो जाती है। Default के तौर पर `None` रखिए और function के अंदर नई list बनाइए, या dataclasses में `field(default_factory=list)` इस्तेमाल कीजिए।
:::

## बोलकर बताइए

1. GIL को एक ऐसे backend engineer को समझाइए जो सिर्फ़ Node जानता है। बताइए कि यह क्यों है, यह क्या block करता है, क्या नहीं करता, और free-threading से क्या बदलता है।
2. "1,000 documents को LLM से summarize करो" के लिए अपना async code walk through कीजिए: concurrency cap, timeouts, retries, partial failures।
3. Python के तीन gotchas बताइए और यह भी कि हर एक LLM backend में कौन-सा bug पैदा करेगा।
