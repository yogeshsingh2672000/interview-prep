---
title: LLM Apps in Production — Latency, Cost, Reliability
summary: Break an LLM request's latency and cost into parts, apply the right technique to each one, make calls survive provider failures, and answer "your RAG takes 8 seconds and costs too much" with numbers and trade-offs.
week: 9
order: 1
minutes: 28
tags: [llm, production, latency, cost, reliability, rag]
---

A demo has to work once. A production LLM app has to work 100,000 times a month, at a cost someone signed off on, while providers have bad days and users give up after a few seconds.

Interviewers probe four things once you say "I built an LLM app": **latency**, **cost**, **reliability**, and whether you **measured** any of it. This lesson covers all four and ends with the classic prompt: *"Your RAG takes 8 seconds and costs too much. Fix it."*

## Latency anatomy

One LLM call has four parts:

| Part | What happens | Driven by |
|---|---|---|
| **Network** | DNS, TLS, upload, download | Distance to the provider's region, connection reuse |
| **Queueing** | Your request waits for a GPU slot | Provider load, your tier. Shows up in your p99 |
| **Prefill** | The model reads **all input tokens** in one parallel pass and builds its attention (KV) cache | Input length; fast per token because it's parallel |
| **Decode** | The model writes output **one token at a time**, a full forward pass per token | Output length × time per token; sequential, usually the biggest part |

```mermaid
sequenceDiagram
    participant U as User
    participant A as Your API
    participant P as LLM provider
    U->>A: question
    A->>P: request over the network
    Note over P: waits in queue
    Note over P: prefill reads every input token
    P-->>A: first token arrives (TTFT)
    Note over P: decode emits one token at a time
    P-->>A: more tokens stream in
    A-->>U: tokens forwarded as they arrive
```

### TTFT, total time, tokens per second

- **TTFT (time to first token)** = network + queueing + prefill. What the user *feels* when you stream.
- **Tokens per second** is decode speed (its inverse is time per output token).
- **Total time ≈ TTFT + output tokens ÷ tokens per second.**

:::example[Why output length dominates latency]
TTFT 0.8 s, 400 output tokens at 50 tokens/s: 0.8 + 400/50 = **8.8 s**. Halving the input might save 0.2 s of prefill. Halving the output saves **4 s**. Rule of thumb: input tokens drive **cost**, output tokens drive **latency**.
:::

Reasoning models decode hidden "thinking" tokens too, so they can pause for a long time before the first visible token, even when streaming.

::video{id="9tvJ_GYJA-o" title="Mastering LLM Inference Optimization: From Theory to Cost-Effective Deployment — Mark Moyou (NVIDIA), AI Engineer"}

## Making it faster

### Streaming (SSE)

Streaming doesn't make the answer finish sooner. It makes the **first words** arrive sooner, so the user reads while the model writes. Providers stream over **Server-Sent Events**: one long HTTP response made of `data: ...` lines, each followed by a blank line. Your backend forwards them to the browser:

```python
# pip install fastapi uvicorn   ->   uvicorn app:app
import asyncio, json
from fastapi import FastAPI
from fastapi.responses import StreamingResponse

app = FastAPI()

async def fake_llm_stream(question: str):          # stand-in for your SDK's stream iterator
    for word in f"Here is an answer to: {question}".split():
        await asyncio.sleep(0.05)
        yield word + " "

@app.get("/chat")
async def chat(q: str):
    async def events():
        async for token in fake_llm_stream(q):
            yield f"data: {json.dumps({'token': token})}\n\n"
        yield "data: [DONE]\n\n"
    return StreamingResponse(events(), media_type="text/event-stream")
```

:::warning[The stream that isn't a stream]
Every hop (reverse proxy, load balancer, API gateway, serverless runtime) must pass chunks through. Some buffer the whole response by default, silently turning your stream back into one blob. And if a guardrail must check the **complete** output, you can't stream it unchanged: either check afterwards and retract, or buffer and lose the TTFT win.
:::

### Run independent calls in parallel

If two steps don't need each other's output, run them together. Latency becomes the **max** instead of the **sum**. Candidates: an input guardrail alongside the main pipeline, the router alongside retrieval, per-chunk summaries, eval cases. Use `asyncio.gather` with an `asyncio.Semaphore` to cap how many are in flight, or you'll trip the provider's rate limit (the resilient client below shows both). Dependent steps can't be parallelised: you need the rewritten query before you can retrieve with it.

### Smaller models for sub-steps

Query rewriting, intent classification and "can these chunks answer this?" are narrow tasks. A small model does them several times faster and often 10–20× cheaper. Keep the large model for the final answer, and confirm with your eval set that quality held.

### Prompt caching (prefix caching)

Providers can cache the processed **prefix** of a prompt for a few minutes. A later request that starts with exactly the same tokens skips prefill for that part: lower TTFT and cached input billed at a steep discount (on some providers around 90% off, with a small surcharge to write the cache).

It's a **prefix match**: one changed byte invalidates everything after it. So order prompts from stable to volatile: tools and system prompt (no timestamps or request IDs!) → few-shot examples and long reference text → conversation history → retrieved chunks and the question. There's usually a minimum cacheable length and an idle expiry; check the "cached tokens" field in the usage data to confirm hits.

### Semantic caching, and its risks

A **semantic cache** embeds each query, finds a past query with very similar embedding (say cosine ≥ 0.95), and returns that stored answer **without calling the model**. For FAQ-heavy traffic, hits become nearly free and instant. The risks are what interviewers want to hear:

- **False hits:** "How do I cancel my order?" vs "How do I *not* cancel my order?" embed almost identically; so do "2023 rules" and "2024 rules".
- **Data leaks:** user A's answer, built from A's private documents, served to user B. Scope cache keys by tenant or permission set.
- **Staleness:** documents change, the cache doesn't. Use a TTL and invalidate on re-indexing.
- **Threshold tuning** must be done on labelled query pairs, not by feel.

Start with an **exact-match** cache on normalised text, which is cheap and safe.

### Shorter prompts, shorter outputs

Retrieve fewer, better chunks (rerank and keep the top 4 rather than sending 10). Summarise or trim old conversation turns. Ask for concise answers, set a sensible `max_tokens`, and use compact structured output for machine-read steps.

### Speculative and early work

- **Start before you know you need it:** kick off retrieval while the router is still classifying; discard it if the router says "greeting". A little wasted compute buys lower latency.
- **Speak early:** in voice apps, send the first complete sentence to text-to-speech immediately; a short "Let me check that" hides a slow step.
- **Speculative decoding** is different: an inference-server trick where a small draft model proposes tokens and the large model verifies several at once. Same output, faster decode. You meet it when self-hosting.

## Cost

Cost per call = input tokens × input price + output tokens × output price. Output tokens cost several times more each, but RAG prompts carry far more input, so input often dominates.

:::example[Cost per query for a RAG assistant]
Illustrative prices (always check current ones): **large model** $3 / $15 per million input / output tokens; **small model** $0.25 / $1.25. Traffic: 100,000 queries a month.

**Before:** both steps on the large model.

| Step | Input tokens | Output | Cost |
|---|---|---|---|
| Query rewrite | 1,550 | 60 | $0.00465 + $0.00090 = $0.00555 |
| Answer | 6,750 (1,500 system + 1,200 history + 8 chunks × 500 + 50 question) | 400 | $0.02025 + $0.00600 = $0.02625 |
| **Per query** | | | **$0.0318 → $3,180 / month** |

**After:** rewrite on the small model; rerank to 4 chunks; the 1,500-token system prompt is a cached prefix (billed at 10% here); concise 250-token answers; a router answers the 25% of messages that are greetings or off-topic with static text.

| Step | Cost |
|---|---|
| Router on **every** query (small model, ~300 in / 5 out) | $0.00008 |
| Rewrite, small model | $0.00046 |
| Answer: 1,500 cached + 3,250 uncached input, 250 output | $0.00045 + $0.00975 + $0.00375 = $0.01395 |
| **Per query** = 0.00008 + 0.75 × (0.00046 + 0.01395) | **$0.0109 → ~$1,090 / month (−66%)** |

Each change needs an eval run. A 66% saving that drops correctness from 90% to 75% isn't a saving.
:::

### Routing and cascades

- **Routing:** a cheap classifier sends each request to a static reply, a small model, or the full pipeline.
- **Cascade:** try the cheap model; if a check fails (schema error, low confidence, judge says "not grounded"), escalate.

A router pays off when **share short-circuited × cost of the skipped pipeline > router cost per query** (paid on *every* request), and when misroutes are rare. The harmful misroute is a real question classified as "greeting": the user gets a canned reply. Measure that rate specifically.

:::yourwork[Your MeitY intent router is a cost-routing case study]
Your router (greeting / harmful / question) keeps non-questions out of the costly retrieval pipeline: exactly this pattern. To defend it you need three numbers: the **share it short-circuits**, the **cost per pipeline call**, and the **misroute rate** (questions labelled as greetings especially). The plan is in [Measuring your work honestly](lesson:honest-metrics). Prepare two design answers: does it add latency to every question (could it run in parallel with retrieval?), and does it need an LLM at all, or would a small classifier do (see [Fine-tuning](lesson:fine-tuning))?
:::

### Batch APIs and caching

Most providers offer an asynchronous **batch API**: submit many requests, get results within hours (often up to 24 h), at roughly **half price**. Use it for anything nobody is waiting on: eval suites, back-fills, re-validating a document corpus overnight. Combined with prompt caching (cheaper prefix on every call) and exact/semantic caches (calls removed entirely), these are usually the cheapest wins because they don't change what the model sees.

## Reliability

LLM providers fail more often than your database: overload errors, 429s, timeouts on long generations, full outages.

**Timeouts.** Without one, a hung request holds a worker until the platform kills it. Set a connect timeout, a **TTFT timeout** for streams (no first token in N seconds → fall back), an idle timeout between chunks, and an overall deadline. SDKs often retry timeouts themselves, so worst-case time is about timeout × (retries + 1).

**Retries with exponential backoff and jitter.** Retry only what can succeed next time: **429, 5xx, overloaded, timeouts, dropped connections**. Never retry 400, 401/403 or a policy refusal. Double the wait after each failure (0.5 s, 1 s, 2 s…, capped), and add **jitter**, a random wait between 0 and that value ("full jitter"). Otherwise every client that failed together retries together and knocks the provider over again (a *thundering herd*). Respect `Retry-After` when present.

**Idempotency.** Retrying a pure generation is safe; you just pay twice. Retrying a **side effect** isn't: an agent's "send email", a payment, a DB insert. Give each logical operation an **idempotency key**; the server stores key → result and returns the stored result on a repeat. A broken stream can't be resumed: restart cleanly (clear the partial text) or keep it and show an error.

**Rate limits.** Providers cap requests and tokens per minute (some count your `max_tokens` up front). On a 429, back off and respect `Retry-After`. Better, throttle yourself first with a client-side **token bucket**: a bucket refills at a fixed rate and each request takes tokens out or waits. For bulk work, drain a queue at a controlled rate.

**Provider fallback.** If the primary fails after retries, call a secondary model, ideally another vendor, since outages rarely hit two at once. The catch: prompts tuned for one model behave differently on another, so **run your eval set on the fallback too** and keep per-model prompt variants if needed.

**Circuit breakers.** When a provider is clearly down, don't make every request rediscover it through three slow retries. After N consecutive failures, **open** the circuit and skip that provider for a cooldown; then let one probe through (**half-open**). Success closes it; failure re-opens it.

```mermaid
flowchart LR
    C["Closed: send traffic"] -->|"N failures in a row"| O["Open: skip this provider"]
    O -->|"cooldown passes"| H["Half-open: send one probe"]
    H -->|"probe succeeds"| C
    H -->|"probe fails"| O
```

**Graceful degradation.** When everything fails, fail usefully: serve a cached answer, return the **retrieved passages** without a generated answer, switch off non-essential LLM features, show an honest message instead of an endless spinner.

### A resilient async client

This runs as-is with fake providers, so you can watch retries and fallback happen. Replace `Provider.complete` with a real SDK call.

```python
import asyncio, random, time
from dataclasses import dataclass

class RetryableError(Exception):          # 429, 5xx, overloaded, dropped connection
    def __init__(self, msg: str, retry_after: float | None = None):
        super().__init__(msg)
        self.retry_after = retry_after

class FatalError(Exception):              # 400, 401, policy refusal: never retry
    pass

@dataclass
class CircuitBreaker:
    failure_threshold: int = 5
    cooldown_s: float = 30.0
    failures: int = 0
    opened_at: float | None = None

    def allow(self) -> bool:
        if self.opened_at is None:
            return True                                                # closed
        return time.monotonic() - self.opened_at >= self.cooldown_s    # half-open probe

    def record_success(self) -> None:
        self.failures, self.opened_at = 0, None

    def record_failure(self) -> None:
        self.failures += 1
        if self.failures >= self.failure_threshold:
            self.opened_at = time.monotonic()                          # open / re-open

@dataclass
class Provider:
    name: str
    fail_rate: float = 0.0                # demo only
    breaker: CircuitBreaker | None = None

    async def complete(self, prompt: str) -> str:
        await asyncio.sleep(random.uniform(0.05, 0.2))
        if random.random() < self.fail_rate:
            raise RetryableError(f"{self.name}: overloaded")
        return f"[{self.name}] answer to: {prompt}"

async def call_with_retries(p: Provider, prompt: str, *, timeout_s=10.0,
                            max_attempts=3, base_delay=0.5, max_delay=8.0) -> str:
    for attempt in range(max_attempts):
        try:
            return await asyncio.wait_for(p.complete(prompt), timeout=timeout_s)
        except FatalError:
            raise
        except (asyncio.TimeoutError, RetryableError) as err:
            if attempt == max_attempts - 1:
                raise
            delay = random.uniform(0, min(max_delay, base_delay * 2 ** attempt))  # full jitter
            if isinstance(err, RetryableError) and err.retry_after:
                delay = max(delay, err.retry_after)
            await asyncio.sleep(delay)
    raise RuntimeError("unreachable")

async def complete_with_fallback(providers: list[Provider], prompt: str) -> str:
    last_err: Exception | None = None
    for p in providers:
        p.breaker = p.breaker or CircuitBreaker()
        if not p.breaker.allow():
            continue                                   # circuit open: skip instantly
        try:
            result = await call_with_retries(p, prompt, timeout_s=5.0)
            p.breaker.record_success()
            return result
        except FatalError:
            raise
        except Exception as err:                       # retries exhausted
            p.breaker.record_failure()
            last_err = err
    raise RuntimeError("all providers failed") from last_err

async def main() -> None:
    providers = [Provider("primary", fail_rate=0.6), Provider("secondary", fail_rate=0.05)]
    sem = asyncio.Semaphore(4)                         # at most 4 calls in flight

    async def bounded(q: str) -> str:
        async with sem:
            return await complete_with_fallback(providers, q)

    results = await asyncio.gather(*(bounded(f"question {i}") for i in range(10)),
                                   return_exceptions=True)   # one failure doesn't cancel the rest
    for r in results:
        print(r)

asyncio.run(main())
```

:::yourwork[Relate and super-agent]
Relate (your outage notifier, still in progress) and a circuit breaker solve the same problem at different scales. The breaker is **local**: one process learns from its own failures. Relate is **global**: it detects a degraded provider and tells subscribers. A natural extension: let apps read Relate's status to open their breaker *before* users hit the outage. super-agent already puts Bedrock, OpenAI, Ollama and LM Studio behind one interface, the prerequisite for fallback. Check whether it actually falls back at runtime or only picks a provider at startup, and say exactly that.
:::

## Measuring: percentiles, not averages

Report latency as **p50, p95, p99**: the time under which 50%, 95% and 99% of requests finish. p50 is the typical experience; the tail is what your unhappiest users see.

**Averages lie.** If 90 requests take 2 s and 10 take 20 s, the mean is 3.8 s, a time no request actually took. Only p95 (20 s) shows that a tenth of users wait 20 seconds.

```python
import statistics

def percentile(values: list[float], p: int) -> float:   # p in 1..99
    return statistics.quantiles(values, n=100, method="inclusive")[p - 1]

latencies = [2.0] * 90 + [20.0] * 10
print(f"mean={statistics.mean(latencies):.1f}s")        # mean=3.8s
for p in (50, 95, 99):
    print(f"p{p}={percentile(latencies, p):.1f}s")      # p50=2.0s  p95=20.0s  p99=20.0s
```

:::warning[Percentile traps]
- **Percentiles don't add:** pipeline p95 ≠ the sum of stage p95s. Measure end to end, and per stage for diagnosis.
- **p99 needs data:** with 50 samples, "p99" is just your worst request. Report n.
- **Measure TTFT and total time separately** when streaming; different fixes move them.
- **Compare like with like:** same queries, similar time of day, caches equally warm.
:::

## Playbook: "Your RAG takes 8 seconds and costs too much"

The shape interviewers want: **measure first, fix the biggest slice, protect quality with evals, name each trade-off.**

**Step 0: trace one request per stage.** Suppose you find:

```mermaid
flowchart LR
    Q["Question"] --> R["Rewrite, large model: 1.4 s"]
    R --> S["Embed and search: 0.25 s"]
    S --> G["Answer TTFT, 6,750 input tokens: 0.9 s"]
    G --> D["Decode 400 tokens: 5.3 s"]
```

Total ≈ 8 s, and without streaming the user sees nothing until the end. Then, cheapest and safest first:

| # | Fix | Effect | Trade-off |
|---|---|---|---|
| 1 | **Stream** the answer | Perceived wait 8 s → ~2.5 s | Guardrails must handle streams; every hop must support it |
| 2 | **Small model for the rewrite**; skip it on the first turn | −1 s, cheaper | Check retrieval recall didn't drop |
| 3 | **Shorter output** (instructions, `max_tokens`) | Decode 5.3 s → ~3.3 s | Answers may lose useful detail |
| 4 | **Rerank, keep top 4 chunks** | Smaller prefill, less input cost | Reranker adds ~0.1–0.4 s; recall must hold |
| 5 | **Prompt caching** on the static prefix | Lower TTFT, cheaper input | Needs stable → volatile ordering; expires when idle |
| 6 | **Router / exact cache** for greetings and FAQs | Those become near-instant and free | Misroutes, stale answers |
| 7 | **Parallelise** guardrails and router with retrieval | Removes serial steps | Wasted work when the router short-circuits |
| 8 | **Smaller answer model** or a cascade | Big cost and latency drop | Biggest quality risk; needs strong eval evidence |

End state here: first token in about 1.3 s, full answer in about 4.5 s, cost down about two-thirds. **Re-run the eval suite after every step**, so you know which change cost quality, if any.

:::interview[Model answer: the 8-second RAG]
"First I'd trace a request stage by stage instead of guessing. Usually decode dominates, because output tokens come one at a time, and there are serial steps like query rewriting on a large model. My first move is streaming: perceived latency drops to time-to-first-token without touching quality. Then I'd move the rewrite to a small model and skip it when there's no history, tighten output length, and rerank so I send four strong chunks instead of eight, which cuts prefill time and input cost. For cost I'd add prompt caching on the static prefix and a router or exact-match cache for greetings and FAQs. I'd change the answer model last, because it carries the most quality risk. After each change I re-run the eval set and compare p50/p95 latency and cost per query, so every gain comes with evidence that correctness held."
:::

::video{id="qBHfQT3YtyY" title="Lessons From A Year Building With LLMs — Eugene Yan, Hamel Husain, Jason Liu and co-authors, AI Engineer"}

Next: wiring the traces and dashboards that produce these numbers, in [Safety, guardrails and observability](lesson:llm-safety-observability). For the system-design version, see [LLM and RAG systems at scale](lesson:sd-llm-rag-at-scale).

## Check yourself

:::question[What is time to first token, and what determines it?]
TTFT is the time from sending the request to receiving the first output token. It's network time, plus queueing at the provider, plus prefill, where the model processes all input tokens in one parallel pass. Longer prompts and busy providers raise it; prompt caching lowers it by skipping prefill for a cached prefix. With streaming, TTFT is the latency the user actually feels.
:::

:::question[Why does output length usually matter more for latency than input length?]
Input tokens are processed in parallel during prefill, so they're cheap in time. Output tokens are decoded one at a time, each needing a full forward pass, so total time grows linearly with output length. Halving a 400-token answer at 50 tokens/s saves 4 seconds; halving the input might save a fraction of a second.
:::

:::question[Does streaming reduce latency?]
It doesn't reduce total generation time. It reduces perceived latency, because the user starts reading at TTFT instead of waiting for the whole answer. The cost is complexity: every proxy and gateway must pass chunks through, and output guardrails must work on partial text or run afterwards.
:::

:::question[What's the difference between prompt caching and semantic caching?]
Prompt caching is done by the provider: if a request starts with exactly the same prefix as a recent one, the processed prefix is reused, so TTFT and input cost drop, but the model still generates a fresh answer. Semantic caching lives in my app: I embed the query, find a very similar past query, and return its stored answer without calling the model. It saves more, but risks wrong answers for near-duplicates with different meaning, cross-user leaks, and stale answers.
:::

:::question[How would you decide whether an intent router is worth it?]
I compare share of traffic short-circuited × cost of the pipeline it skips against the router's own cost, which is paid on every request, plus any latency it adds. Then I measure the misroute rate, especially real questions sent to the canned path, because that's the error users feel. If the router is an LLM call, I'd check whether a small classifier could do it cheaper.
:::

:::question[Which errors would you retry, and how?]
429s, 5xx and overloaded errors, timeouts and dropped connections, but never 400s, auth errors or policy refusals, which fail the same way every time. I use exponential backoff with full jitter so clients don't retry in lockstep, respect Retry-After, and cap attempts. Anything with side effects gets an idempotency key so a retry can't perform the action twice.
:::

:::question[What is a circuit breaker and why use one with LLM providers?]
It counts failures per provider. After N consecutive failures it opens and the app skips that provider for a cooldown, then lets one probe request through; success closes it again. Without it, during an outage every request wastes seconds on retries before falling back. With it, traffic goes straight to the fallback after the first few failures.
:::

:::question[Why do averages lie about latency?]
Latency distributions have long tails. If 90% of requests take 2 s and 10% take 20 s, the mean is 3.8 s, a number no user experienced, and it hides that one in ten users waits 20 s. Percentiles show the typical case (p50) and the tail (p95, p99) separately, and the tail is what users complain about.
:::

:::question[When would you use a batch API?]
For work nobody is waiting on: eval suites, back-filling summaries or embeddings, re-validating a document set overnight. Batch APIs are typically about half price with results within hours. They're wrong for anything interactive.
:::

## Say it out loud

1. Explain the four parts of LLM latency and which fix targets each, in under two minutes, without notes.
2. Walk through the 8-second RAG playbook with one trade-off per step.
3. Do the cost-per-query maths for your MeitY RAG using its real prompt sizes, and say what the router saves.
