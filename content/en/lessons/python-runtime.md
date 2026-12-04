---
title: "Python Runtime: GIL, asyncio, Generators and Gotchas"
summary: Explain how CPython executes code, what the GIL really does, when to use threads, processes or asyncio, and write production-grade async LLM code with rate limits, timeouts, retries and validated structured output.
week: 5
order: 3
minutes: 40
tags: [python, asyncio, gil, concurrency, pydantic]
---

## How CPython runs your code

"Python is interpreted" is half true. CPython (the standard implementation, written in C) **compiles** your source to **bytecode** first, then an **interpreter loop** executes that bytecode one instruction at a time.

```mermaid
flowchart LR
    S["source .py"] --> T["tokenizer and parser"]
    T --> A["AST"]
    A --> C["compiler"]
    C --> B["bytecode (cached as .pyc in __pycache__)"]
    B --> E["eval loop: executes bytecode on a stack machine"]
```

You can look at the bytecode with the `dis` module:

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

(That's Python 3.14 output. Instruction names change between versions, but the idea is stable: a stack machine pushes values, operates on them and returns.)

Facts worth knowing:
- `.pyc` files cache bytecode, so an unchanged module isn't recompiled on the next import. They make **startup** faster, not execution.
- Since **3.11**, CPython has a *specializing adaptive interpreter*: hot instructions get rewritten into type-specialized versions (for example an add specialized for ints). That's a large part of why 3.11+ is noticeably faster.
- 3.13 added an experimental JIT compiler, off by default.
- Every value is a heap-allocated **object** with a reference count. That detail is the key to the GIL.

## The GIL (Global Interpreter Lock)

### What it is

The GIL is a mutex inside CPython: **only one thread can execute Python bytecode at a time, per interpreter process**. You can start 8 threads, but at any instant only one of them is running Python code.

### Why it exists

CPython manages memory with **reference counting**: every object has a counter that goes up and down as references are created and dropped, and the object is freed at zero. If two threads changed a counter at the same moment without a lock, counts would get corrupted, leading to leaks or use-after-free crashes. One global lock is a simple, fast way to protect all of that (and the internals of C extensions) without fine-grained locks on every object. It also keeps single-threaded code fast.

### How it behaves

- A running thread **releases the GIL when it blocks on I/O** (socket reads, file reads, `time.sleep`) and periodically (every 5 ms by default, see `sys.getswitchinterval()`) so other threads get a turn.
- **C extensions can release it** during heavy work. NumPy, PyTorch, hashlib and many compression libraries do, so their number-crunching *can* run in parallel across threads.

### The impact: I/O-bound vs CPU-bound

| Workload | Threads help? | Why |
|---|---|---|
| **I/O-bound** (HTTP calls to LLM APIs, DB queries, S3) | **Yes** | The GIL is released while waiting on the network, so many threads can wait concurrently |
| **CPU-bound pure Python** (parsing, regex over a big corpus, tokenizing in Python) | **No** | Only one thread runs bytecode at a time. Threads add switching overhead |
| **CPU-bound in C extensions** (NumPy, PyTorch) | Often yes | The extension releases the GIL during the heavy work |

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

On one laptop this printed roughly `serial 8.7s`, `threads 12.2s`, `processes 6.2s`. Threads were *slower* than serial (GIL contention), and processes were faster. With more free cores, processes approach serial divided by the number of cores.

:::warning[The GIL does not make your code thread-safe]
`counter += 1` is several bytecode instructions (load, add, store), and a thread switch can happen between them, so updates can be lost. Recent CPython versions only switch threads at certain points, so a quick test often *looks* fine. That's luck, not safety, and on the free-threaded build it breaks readily. Protect shared mutable state with `threading.Lock`, or avoid sharing it (use queues).
:::

### Free-threaded Python (no GIL)

**PEP 703** made the GIL optional. Python **3.13** shipped an *experimental* free-threaded build (the `python3.13t` executable), and in **3.14** that build became *officially supported*, though still **a separate, optional build**: the default `python` still has a GIL. On the free-threaded build, CPU-bound threads really do run in parallel. Trade-offs: some single-threaded slowdown, and C extensions must declare compatibility, otherwise the GIL is re-enabled when they're imported. Interview line: *"The GIL is being phased out through an opt-in free-threaded build. For production today, I still choose processes for CPU-bound work and asyncio for I/O."*

::video{id="Obt-vMVdM8s" title="Understanding the Python GIL — David Beazley"}

## Threads vs processes vs asyncio

| | `threading` | `multiprocessing` / `ProcessPoolExecutor` | `asyncio` |
|---|---|---|---|
| Parallel CPU work | No (with the GIL) | **Yes**: each process has its own interpreter and GIL | No: single thread |
| Concurrent I/O | Yes | Yes, but heavy | **Yes, and the cheapest**: thousands of tasks on one thread |
| Memory cost per unit | ~MBs (OS thread stack) | Tens of MB (a whole interpreter) | ~KBs (a coroutine object) |
| Switching | Preemptive (OS decides) | Separate processes | **Cooperative**: only at `await` |
| Sharing data | Shared memory, so you need locks | Must pickle data between processes | Shared, and no locks needed between awaits |
| Best for | Sync-only I/O libraries (boto3, requests) | CPU-heavy pure Python: PDF parsing, feature extraction | Many concurrent network calls: LLM APIs, HTTP, async DB drivers |

Rule of thumb: **I/O-bound with async libraries → asyncio. I/O-bound with sync libraries → threads. CPU-bound → processes.**

## asyncio deep dive

### The model

- An `async def` function is a **coroutine function**. Calling it returns a **coroutine object** and runs *nothing* yet.
- `await x` means "pause me here until `x` is done, and let the event loop run other things meanwhile".
- The **event loop** is a single-threaded scheduler. It runs a task until that task hits an `await` on something not ready (like a network response), parks it, and runs another ready task. When the OS says the socket has data, the parked task becomes ready again.
- A **Task** wraps a coroutine and schedules it to run *concurrently* (`asyncio.create_task`). Awaiting coroutines one after another runs them **sequentially**.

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

Firing 500 LLM calls at once with `gather` will hit rate limits (HTTP 429). A **semaphore** caps how many are in flight:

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

A semaphore limits *concurrency*, not *rate per minute*. For hard RPM or TPM quotas, add a token-bucket limiter, and respect `Retry-After` headers.

**`gather` vs `TaskGroup`.** With `gather` (without `return_exceptions`), the first exception propagates but **the other tasks keep running**, orphaned. `asyncio.TaskGroup` (3.11+) gives *structured concurrency*: if one task fails, its siblings are **cancelled**, and errors surface together as an `ExceptionGroup`.

```python
async def enrich(doc: str) -> dict:
    async with asyncio.TaskGroup() as tg:
        summary = tg.create_task(call_llm(f"summarize: {doc}"))
        entities = tg.create_task(call_llm(f"extract entities: {doc}"))
    # Leaving the block means both are finished. If either failed, the other was cancelled.
    return {"summary": summary.result(), "entities": entities.result()}
```

### Cancellation

Cancelling a task (`task.cancel()`, a timeout expiring, or a client disconnecting from a streaming endpoint) raises `asyncio.CancelledError` **at the `await` where the task is paused**. Clean up and **re-raise**:

```python
async def stream_answer(prompt: str):
    try:
        ...  # stream tokens to the client
    except asyncio.CancelledError:
        # user pressed Stop or disconnected: record partial usage, then propagate
        raise
```

`CancelledError` inherits from `BaseException`, not `Exception`, so `except Exception` won't swallow it. A bare `except:` or `except BaseException:` will, and breaks cancellation and timeouts.

### The number-one asyncio bug: blocking the event loop

The loop is **one thread**. Any synchronous call that takes time freezes **every** request on that server: nothing else runs until it returns.

| Blocking call | Async-friendly replacement |
|---|---|
| `time.sleep(1)` | `await asyncio.sleep(1)` |
| `requests.get(url)` | `httpx.AsyncClient().get(url)` (or aiohttp) |
| boto3 (sync), other sync SDKs | `await asyncio.to_thread(client.converse, **kwargs)` |
| psycopg2 (sync DB driver) | asyncpg, psycopg 3 async, SQLAlchemy async |
| CPU-heavy work (PDF parsing, big JSON, tokenizing) | `loop.run_in_executor(process_pool, fn, arg)` |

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
Run with `PYTHONASYNCIODEBUG=1` (or `asyncio.run(main(), debug=True)`) and asyncio logs any callback that blocks the loop for more than 100 ms. It's a fast way to find the hidden `requests.get`.
:::

:::yourwork[Where this shows up in your code]
- **MeitY RAG assistant:** you run parallel LLM calls. Are they `gather`ed coroutines, threads, or both? What caps concurrency? What happens when one call times out: does the whole answer fail, or does it degrade?
- **Friday / super-agent:** if Bedrock is called through boto3 inside async code, it must go through `asyncio.to_thread` (or an async client), or it blocks the loop during every model call.
- **Tern (Node):** the same "don't block the single thread" rule applies to Node's event loop. See [JS runtime and React](lesson:js-runtime-react).
:::

## Generators and iterators

An **iterator** is any object with `__next__` (returning the next item, or raising `StopIteration`) and `__iter__`. A **generator** is the easy way to write one: a function containing `yield`.

- Calling a generator function returns a generator object. **Nothing runs** until you iterate.
- Each `next()` runs the function to the next `yield`, hands out the value, and **freezes** the function's state (locals, position) until the next call.
- It's **lazy** (values are produced on demand) and **single-pass** (once exhausted, it's done).

This is how you process a corpus far larger than RAM, one item at a time:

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

Nothing is read until the `for` loop pulls. Memory stays flat whether the folder has 10 files or 10 million. Related tools: generator expressions `(x * 2 for x in xs)`, `yield from other_generator`, and **async generators** (`async def` + `yield`, consumed with `async for`), which are the natural shape for streaming LLM tokens:

```python
async def stream_tokens(client, model: str, prompt: str):
    stream = await client.chat.completions.create(
        model=model, messages=[{"role": "user", "content": prompt}], stream=True)
    async for event in stream:
        if event.choices and event.choices[0].delta.content:
            yield event.choices[0].delta.content
```

## Decorators

A decorator is a function that takes a function and returns a new one. `@retry(...)` above `def f` means `f = retry(...)(f)`. It's the standard way to add cross-cutting behaviour such as retries, timing, caching or auth checks.

A production-grade **retry with exponential backoff and jitter**, for async LLM calls:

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

Why each piece matters:
- **Exponential backoff** (0.5 s, 1 s, 2 s, 4 s...) gives an overloaded provider room to recover.
- **Jitter** (random delay up to the cap) stops 1,000 clients that failed together from all retrying at the same instant (the *thundering herd*).
- **Only retry transient errors** (timeouts, 429, 5xx). Retrying a 400 Bad Request just fails five times.
- **`functools.wraps`**: without it, `ask.__name__` becomes `"wrapper"`. Logs, metrics and frameworks like FastAPI that inspect signatures all get confused.
- The OpenAI and Anthropic SDKs **already retry** (2 retries by default). Don't stack your own on top without adjusting `max_retries`, or one failure becomes 15 requests.

::video{id="FsAPt_9Bf3U" title="Python Tutorial: Decorators - Dynamically Alter The Functionality Of Your Functions — Corey Schafer"}

## Context managers

`with` guarantees setup and teardown, even when exceptions happen. A context manager implements `__enter__` and `__exit__` (or `__aenter__` and `__aexit__` for `async with`). The easiest way to write one is `contextlib.contextmanager`:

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

Everyday examples: `with open(...)`, `with lock:`, DB transactions (`with conn.transaction():` commits or rolls back), `async with httpx.AsyncClient() as client:` (closes connections), and FastAPI's `lifespan`, which creates shared clients at startup and closes them at shutdown. If `__exit__` returns `True`, the exception is **suppressed**, which is rarely what you want.

## dataclasses vs Pydantic

| | `@dataclass` | Pydantic `BaseModel` |
|---|---|---|
| Purpose | A typed container for **trusted** internal data | **Validating and parsing untrusted** external data |
| Type checking at runtime | None: `Point(x="oops")` is accepted | Validates and coerces, raising `ValidationError` |
| Parsing JSON | Manual | `Model.model_validate_json(raw)` |
| JSON Schema | No | `Model.model_json_schema()` |
| Speed | Very fast to construct | Fast (Rust core in v2), but validation costs something |
| Use for | Internal value objects (`Message`, `Completion`) | API bodies, config, **LLM structured output** |

LLM output is untrusted external data, so validate it:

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

Even with providers' native structured-output modes, keep the Pydantic validation: it catches semantic constraints (ranges, enums) and guards against provider changes. (`Message` and `provider` are the types from [OOP and polymorphism](lesson:oop-polymorphism-solid).)

## Type hints that matter

Type hints are **not enforced at runtime** by Python itself. They're for type checkers (mypy, pyright), your editor, and libraries that read them on purpose (Pydantic, FastAPI).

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

Use `TypedDict` for dict-shaped data you pass to SDKs, `Protocol` for interfaces, `Literal` for fixed string sets, and Pydantic when you need runtime validation.

## Gotchas interviewers love

**1. Mutable default arguments.** Defaults are evaluated **once**, when the function is defined:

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

The same trap catches `def log(ts=datetime.now())`: the timestamp is frozen at import. In dataclasses use `field(default_factory=list)`.

**2. Late-binding closures.** Closures look variables up when **called**, not when created:

```python
handlers = [lambda: i for i in range(3)]
print([h() for h in handlers])  # [2, 2, 2]
handlers = [lambda i=i: i for i in range(3)]  # bind the current value as a default
print([h() for h in handlers])  # [0, 1, 2]
```

**3. `is` vs `==`.** `is` checks identity (the same object), `==` checks equality. `a is b` may be true for small ints (-5 to 256 are cached) and false for larger ones. Use `is` only for `None` and sentinels.

**4. Modifying a list while iterating it** skips elements. Build a new list instead: `[x for x in xs if keep(x)]`.

**5. Shallow copies.** `copy.copy` and `list(xs)` copy the outer container only, and nested objects are shared. `[[0] * 3] * 3` creates three references to **one** inner list. Use `copy.deepcopy` or a comprehension.

**6. Swallowing exceptions.** `except Exception: pass` hides real bugs. A bare `except:` also catches `KeyboardInterrupt` and `asyncio.CancelledError`.

## Memory and references

- **Variables are names bound to objects**: `a = b` copies a *reference*, never the object.
- **Arguments are passed by object reference** ("call by sharing"). If a function *mutates* a list you passed in, the caller sees it. If it *rebinds* the parameter (`xs = []`), the caller doesn't.
- **Mutable** types: `list`, `dict`, `set`, most custom objects. **Immutable**: `int`, `float`, `str`, `tuple`, `frozenset`, frozen dataclasses. Only hashable (typically immutable) objects can be dict keys.
- **Reference counting** frees most objects the instant their count hits zero. A **cyclic garbage collector** (the `gc` module, generational) cleans up reference cycles that refcounting can't. `del x` removes a *name*, not necessarily the object.
- **Python objects are big.** A float is a 24-byte object, plus 8 bytes for the list pointer. A 1,536-dimension embedding stored as a Python list takes about 49 KB, but as a NumPy `float32` array about 6 KB. Store vectors in NumPy arrays, or in the database, never as huge lists of floats.

:::interview[Explain the GIL and how you handle concurrency in Python.]
"The GIL is a lock in CPython that lets only one thread execute Python bytecode at a time. It exists mainly because reference counting isn't thread-safe, and one global lock keeps single-threaded code fast and C extensions simple. It's released during blocking I/O, and many C extensions release it during heavy computation. So my rule is: for I/O-bound work like LLM API calls I use asyncio, with a semaphore to cap concurrency, timeouts and retries with backoff. If I'm stuck with a sync SDK like boto3, I push it to a thread with `asyncio.to_thread`. For CPU-bound pure-Python work like parsing large PDFs, I use a process pool, because each process has its own GIL. Python 3.13 introduced an optional free-threaded build without the GIL, which 3.14 made officially supported, but it's still opt-in, so in production I design around the GIL."
:::

## Check yourself

:::question[Is Python compiled or interpreted?]
Both. CPython compiles source to bytecode (cached in `.pyc` files) and then an interpreter loop executes that bytecode on a stack machine. Since 3.11 the interpreter specializes hot instructions by type, and 3.13 added an experimental JIT, but standard CPython is still essentially a bytecode interpreter.
:::

:::question[What is the GIL, and why does Python have it?]
A global mutex that lets only one thread execute Python bytecode at a time in a process. It protects CPython's internals, chiefly reference counts, which aren't thread-safe, and keeps single-threaded performance and C extensions simple. It's released on blocking I/O and by many C extensions, so I/O-bound threads still overlap, but CPU-bound pure-Python threads don't run in parallel.
:::

:::question[When would you use threads, processes or asyncio?]
Asyncio for many concurrent network calls with async libraries: LLM APIs, HTTP, async DB drivers. Threads for I/O with sync-only libraries like boto3 or requests, because the GIL is released while waiting. Processes for CPU-bound pure-Python work, since each process has its own GIL. In an async service, CPU work goes to `run_in_executor` with a process pool so it doesn't block the loop.
:::

:::question[How would you make 1,000 LLM calls without hitting rate limits or blocking forever?]
Run them as asyncio tasks, with a Semaphore capping in-flight requests (and a token bucket if there's a strict RPM or TPM quota). Give each call a timeout, wrap it in retry with exponential backoff and jitter for 429s and 5xx (honouring Retry-After), and use `gather(..., return_exceptions=True)` so one failure doesn't discard the rest. Then log and retry or report the failures.
:::

:::question[What's the difference between asyncio.gather and TaskGroup?]
`gather` runs awaitables concurrently and returns results in order. Without `return_exceptions`, the first exception propagates but the remaining tasks keep running unsupervised. `TaskGroup` (3.11+) is structured concurrency: if any task fails, its siblings are cancelled and the errors are raised together as an ExceptionGroup when the block exits.
:::

:::question[What happens if you call requests.get inside an async FastAPI endpoint?]
It blocks the event loop thread for the whole duration of the request, so every other request on that worker stalls, and latency collapses under load. Fix it by using an async client (httpx.AsyncClient), wrapping the call in `asyncio.to_thread`, or declaring the endpoint as a plain `def`, which FastAPI runs in a threadpool.
:::

:::question[Why use generators for document processing?]
They're lazy: each stage (read, chunk, batch) produces items on demand, so only the current item is in memory, whether the corpus has ten files or ten million. They also compose into clean pipelines and let downstream work, like embedding batches, start before upstream work finishes.
:::

:::question[Write the shape of a retry decorator. Why functools.wraps?]
Three layers: `retry(**config)` returns `decorator(fn)`, which returns `wrapper(*args, **kwargs)`. The wrapper loops over attempts, catches only transient errors, and sleeps with exponential backoff plus jitter, re-raising on the last attempt. `functools.wraps` copies the original name, docstring and signature onto the wrapper, so logs, debuggers and frameworks like FastAPI still see the real function.
:::

:::question[Dataclass or Pydantic for parsing LLM JSON output?]
Pydantic. LLM output is untrusted external data, and Pydantic validates types, enums and ranges at runtime, parses JSON directly, and can emit a JSON Schema for the prompt. Dataclasses do no runtime validation. On a ValidationError I feed the error message back to the model and retry a bounded number of times.
:::

:::question[What's the mutable default argument bug?]
Default values are evaluated once, at function definition, so `def f(history=[])` shares one list across all calls, and state leaks between calls or even between users. Use `None` as the default and create a new list inside the function, or `field(default_factory=list)` in dataclasses.
:::

## Say it out loud

1. Explain the GIL to a backend engineer who only knows Node. Cover why it exists, what it blocks, what it doesn't, and what free-threading changes.
2. Walk through your async code for "summarize 1,000 documents with an LLM": concurrency cap, timeouts, retries, partial failures.
3. Name three Python gotchas and the bug each one would cause in an LLM backend.
