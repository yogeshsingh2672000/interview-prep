---
title: Production में LLM Apps — Latency, Cost, Reliability
summary: किसी LLM request की latency और cost को हिस्सों में तोड़ें, हर हिस्से पर सही technique लगाएँ, calls को provider failures से बचाएँ, और "आपका RAG 8 seconds लेता है और बहुत महँगा है" का जवाब numbers और trade-offs के साथ दें।
week: 9
order: 1
minutes: 28
tags: [llm, production, latency, cost, reliability, rag]
source_hash: efdcd9a8da7c
---

Demo को बस एक बार चलना होता है। Production LLM app को महीने में 100,000 बार चलना होता है, उस cost पर जिसे किसी ने approve किया है, जबकि providers के बुरे दिन आते रहते हैं और users कुछ seconds में ही हार मान लेते हैं।

जैसे ही आप कहते हैं "मैंने एक LLM app बनाया है", interviewers चार चीज़ें टटोलते हैं: **latency**, **cost**, **reliability**, और क्या आपने इनमें से कुछ भी **measure** किया। यह lesson चारों को cover करता है और आख़िर में classic सवाल पर आता है: *"आपका RAG 8 seconds लेता है और बहुत महँगा है। इसे ठीक कीजिए।"*

## Latency की बनावट

एक LLM call के चार हिस्से होते हैं:

| हिस्सा | क्या होता है | किस पर निर्भर |
|---|---|---|
| **Network** | DNS, TLS, upload, download | Provider के region की दूरी, connection reuse |
| **Queueing** | आपकी request GPU slot का इंतज़ार करती है | Provider का load, आपका tier। आपके p99 में दिखता है |
| **Prefill** | Model **सारे input tokens** एक parallel pass में पढ़ता है और अपना attention (KV) cache बनाता है | Input की length; parallel होने की वजह से per token तेज़ |
| **Decode** | Model output **एक बार में एक token** लिखता है, हर token के लिए एक पूरा forward pass | Output length × per token time; sequential, आमतौर पर सबसे बड़ा हिस्सा |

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

- **TTFT (time to first token)** = network + queueing + prefill। Streaming करते समय user यही *महसूस* करता है।
- **Tokens per second** decode की speed है (इसका उल्टा time per output token है)।
- **Total time ≈ TTFT + output tokens ÷ tokens per second।**

:::example[Output length latency पर क्यों हावी रहती है]
TTFT 0.8 s, 50 tokens/s पर 400 output tokens: 0.8 + 400/50 = **8.8 s**। Input आधा करने से शायद 0.2 s का prefill बचे। Output आधा करने से **4 s** बचते हैं। Rule of thumb: input tokens **cost** तय करते हैं, output tokens **latency** तय करते हैं।
:::

Reasoning models छिपे हुए "thinking" tokens भी decode करते हैं, इसलिए पहला दिखने वाला token आने से पहले वे काफ़ी देर रुक सकते हैं, streaming में भी।

::video{id="9tvJ_GYJA-o" title="Mastering LLM Inference Optimization: From Theory to Cost-Effective Deployment — Mark Moyou (NVIDIA), AI Engineer"}

## इसे तेज़ बनाना

### Streaming (SSE)

Streaming से जवाब जल्दी ख़त्म नहीं होता। इससे **पहले शब्द** जल्दी पहुँचते हैं, ताकि model लिखता रहे और user पढ़ता रहे। Providers **Server-Sent Events** पर stream करते हैं: एक लंबा HTTP response जो `data: ...` lines से बना होता है, और हर line के बाद एक blank line। आपका backend इन्हें browser तक forward करता है:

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

:::warning[वो stream जो असल में stream नहीं है]
हर hop (reverse proxy, load balancer, API gateway, serverless runtime) को chunks आगे pass करने होंगे। कुछ default रूप से पूरा response buffer कर लेते हैं, और चुपचाप आपकी stream को फिर से एक blob बना देते हैं। और अगर किसी guardrail को **पूरा** output check करना है, तो आप उसे बिना बदले stream नहीं कर सकते: या तो बाद में check करके retract करें, या buffer करें और TTFT का फ़ायदा खो दें।
:::

### Independent calls को parallel में चलाएँ

अगर दो steps को एक-दूसरे के output की ज़रूरत नहीं है, तो उन्हें साथ चलाएँ। Latency **sum** की जगह **max** बन जाती है। Candidates: main pipeline के साथ एक input guardrail, retrieval के साथ router, per-chunk summaries, eval cases। `asyncio.gather` के साथ एक `asyncio.Semaphore` लगाएँ ताकि एक साथ चल रही calls की संख्या सीमित रहे, वरना आप provider का rate limit तोड़ देंगे (नीचे वाला resilient client दोनों दिखाता है)। Dependent steps parallel नहीं हो सकते: retrieve करने से पहले आपको rewritten query चाहिए।

### Sub-steps के लिए छोटे models

Query rewriting, intent classification और "क्या ये chunks इस सवाल का जवाब दे सकते हैं?" narrow tasks हैं। एक छोटा model इन्हें कई गुना तेज़ करता है और अक्सर 10–20× सस्ता पड़ता है। बड़े model को final answer के लिए रखें, और अपने eval set से confirm करें कि quality बनी रही।

### Prompt caching (prefix caching)

Providers किसी prompt के processed **prefix** को कुछ minutes के लिए cache कर सकते हैं। बाद की कोई request जो बिल्कुल उन्हीं tokens से शुरू होती है, उस हिस्से का prefill skip कर देती है: कम TTFT, और cached input पर भारी discount (कुछ providers पर लगभग 90% कम, cache लिखने के लिए थोड़ा surcharge)।

यह एक **prefix match** है: एक byte बदला और उसके बाद का सब invalid। इसलिए prompts को stable से volatile के क्रम में रखें: tools और system prompt (कोई timestamps या request IDs नहीं!) → few-shot examples और लंबा reference text → conversation history → retrieved chunks और सवाल। आमतौर पर एक minimum cacheable length और idle expiry होती है; hits confirm करने के लिए usage data में "cached tokens" field देखें।

### Semantic caching, और उसके risks

एक **semantic cache** हर query को embed करता है, बहुत मिलती-जुलती embedding वाली पुरानी query ढूँढता है (मान लीजिए cosine ≥ 0.95), और वही stored answer **model को call किए बिना** लौटा देता है। FAQ-heavy traffic में hits लगभग free और instant हो जाते हैं। Interviewers जो सुनना चाहते हैं, वो हैं इसके risks:

- **False hits:** "मैं अपना order cancel कैसे करूँ?" और "मैं अपना order cancel *न* कैसे करूँ?" की embedding लगभग एक जैसी होती है; "2023 rules" और "2024 rules" की भी।
- **Data leaks:** user A का answer, जो A के private documents से बना था, user B को serve हो जाए। Cache keys को tenant या permission set के हिसाब से scope करें।
- **Staleness:** documents बदलते हैं, cache नहीं बदलता। TTL लगाएँ और re-indexing पर invalidate करें।
- **Threshold tuning** labelled query pairs पर होनी चाहिए, अंदाज़े से नहीं।

शुरुआत normalised text पर एक **exact-match** cache से करें, जो सस्ता और safe है।

### छोटे prompts, छोटे outputs

कम पर बेहतर chunks retrieve करें (10 भेजने की जगह rerank करके top 4 रखें)। पुराने conversation turns को summarise या trim करें। Concise answers माँगें, एक समझदार `max_tokens` set करें, और जिन steps को machine पढ़ती है उनके लिए compact structured output इस्तेमाल करें।

### Speculative और पहले से किया गया काम

- **ज़रूरत पता चलने से पहले शुरू करें:** router जब तक classify कर रहा है, retrieval शुरू कर दें; अगर router कहे "greeting", तो उसे फेंक दें। थोड़ा wasted compute देकर कम latency मिलती है।
- **जल्दी बोलें:** voice apps में पहला पूरा sentence तुरंत text-to-speech को भेजें; एक छोटा सा "मैं check करता हूँ" किसी slow step को छिपा देता है।
- **Speculative decoding** अलग चीज़ है: यह inference-server की trick है जिसमें एक छोटा draft model tokens propose करता है और बड़ा model एक साथ कई tokens verify करता है। Output वही, decode तेज़। Self-hosting करते समय इससे सामना होता है।

## Cost

Cost per call = input tokens × input price + output tokens × output price। Output tokens एक-एक करके कई गुना महँगे होते हैं, लेकिन RAG prompts में input बहुत ज़्यादा होता है, इसलिए अक्सर input ही हावी रहता है।

:::example[एक RAG assistant की cost per query]
Illustrative prices (हमेशा current prices check करें): **large model** $3 / $15 per million input / output tokens; **small model** $0.25 / $1.25। Traffic: महीने में 100,000 queries।

**पहले:** दोनों steps large model पर।

| Step | Input tokens | Output | Cost |
|---|---|---|---|
| Query rewrite | 1,550 | 60 | $0.00465 + $0.00090 = $0.00555 |
| Answer | 6,750 (1,500 system + 1,200 history + 8 chunks × 500 + 50 question) | 400 | $0.02025 + $0.00600 = $0.02625 |
| **Per query** | | | **$0.0318 → $3,180 / month** |

**बाद में:** rewrite small model पर; rerank करके 4 chunks; 1,500-token का system prompt एक cached prefix है (यहाँ 10% पर billed); concise 250-token answers; एक router उन 25% messages का जवाब static text से देता है जो greetings या off-topic हैं।

| Step | Cost |
|---|---|
| **हर** query पर router (small model, ~300 in / 5 out) | $0.00008 |
| Rewrite, small model | $0.00046 |
| Answer: 1,500 cached + 3,250 uncached input, 250 output | $0.00045 + $0.00975 + $0.00375 = $0.01395 |
| **Per query** = 0.00008 + 0.75 × (0.00046 + 0.01395) | **$0.0109 → ~$1,090 / month (−66%)** |

हर बदलाव के बाद एक eval run ज़रूरी है। 66% की बचत जो correctness को 90% से 75% पर गिरा दे, वो बचत नहीं है।
:::

### Routing और cascades

- **Routing:** एक सस्ता classifier हर request को static reply, small model, या पूरी pipeline की तरफ़ भेजता है।
- **Cascade:** पहले सस्ता model try करें; अगर कोई check fail हो (schema error, low confidence, judge कहे "not grounded"), तो escalate करें।

Router तब फ़ायदेमंद है जब **short-circuit हुआ हिस्सा × skip हुई pipeline की cost > per query router cost** (जो *हर* request पर लगती है), और जब misroutes कम हों। नुकसानदेह misroute वो है जिसमें असली सवाल को "greeting" classify कर दिया जाए: user को एक canned reply मिलता है। यह rate ख़ास तौर पर measure करें।

:::yourwork[आपका MeitY intent router एक cost-routing case study है]
आपका router (greeting / harmful / question) non-questions को महँगी retrieval pipeline से बाहर रखता है: बिल्कुल यही pattern। इसे defend करने के लिए आपको तीन numbers चाहिए: **कितना हिस्सा यह short-circuit करता है**, **per pipeline call cost**, और **misroute rate** (ख़ासकर वो questions जिन्हें greeting label किया गया)। Plan [अपने काम को ईमानदारी से measure करना](lesson:honest-metrics) में है। दो design answers तैयार रखें: क्या यह हर सवाल पर latency जोड़ता है (क्या यह retrieval के साथ parallel में चल सकता है?), और क्या इसे LLM की ज़रूरत भी है, या एक छोटा classifier काफ़ी होगा ([Fine-tuning](lesson:fine-tuning) देखें)?
:::

### Batch APIs और caching

ज़्यादातर providers एक asynchronous **batch API** देते हैं: बहुत सारी requests submit करें, results कुछ घंटों में पाएँ (अक्सर 24 h तक), लगभग **आधी कीमत** पर। इसे हर उस काम के लिए इस्तेमाल करें जिसका कोई इंतज़ार नहीं कर रहा: eval suites, back-fills, रात भर में document corpus को re-validate करना। Prompt caching (हर call पर सस्ता prefix) और exact/semantic caches (calls पूरी तरह हट जाती हैं) के साथ मिलाकर, ये आमतौर पर सबसे सस्ती जीत होती हैं, क्योंकि model जो देखता है उसमें कोई बदलाव नहीं होता।

## Reliability

LLM providers आपके database से ज़्यादा बार fail होते हैं: overload errors, 429s, लंबी generations पर timeouts, पूरे outages।

**Timeouts.** इसके बिना एक hung request किसी worker को तब तक पकड़े रहती है जब तक platform उसे kill न कर दे। एक connect timeout, streams के लिए एक **TTFT timeout** (N seconds में पहला token नहीं आया → fallback), chunks के बीच एक idle timeout, और एक overall deadline set करें। SDKs अक्सर timeouts को ख़ुद retry करते हैं, इसलिए worst-case time लगभग timeout × (retries + 1) होता है।

**Exponential backoff और jitter के साथ retries.** सिर्फ़ वही retry करें जो अगली बार succeed हो सकता है: **429, 5xx, overloaded, timeouts, dropped connections**। 400, 401/403 या policy refusal को कभी retry न करें। हर failure के बाद wait दोगुना करें (0.5 s, 1 s, 2 s…, एक cap के साथ), और **jitter** जोड़ें, यानी 0 और उस value के बीच एक random wait ("full jitter")। वरना जो भी clients साथ fail हुए थे, वो साथ retry करेंगे और provider को फिर गिरा देंगे (एक *thundering herd*)। `Retry-After` मौजूद हो तो उसका सम्मान करें।

**Idempotency.** किसी pure generation को retry करना safe है; बस आप दो बार pay करते हैं। किसी **side effect** को retry करना safe नहीं है: agent का "send email", एक payment, एक DB insert। हर logical operation को एक **idempotency key** दें; server key → result store करता है और repeat पर stored result लौटा देता है। टूटी हुई stream resume नहीं हो सकती: साफ़ तरीके से restart करें (partial text clear करें) या उसे रखें और एक error दिखाएँ।

**Rate limits.** Providers प्रति minute requests और tokens पर cap लगाते हैं (कुछ आपके `max_tokens` को पहले ही गिन लेते हैं)। 429 पर back off करें और `Retry-After` का सम्मान करें। इससे बेहतर, client-side **token bucket** से ख़ुद को पहले ही throttle करें: bucket एक fixed rate पर refill होता है और हर request उसमें से tokens लेती है या इंतज़ार करती है। Bulk काम के लिए एक queue को controlled rate पर drain करें।

**Provider fallback.** अगर retries के बाद primary fail हो जाए, तो एक secondary model call करें, बेहतर हो कि किसी दूसरे vendor का, क्योंकि outages शायद ही कभी दोनों पर एक साथ आते हैं। पेच यह है: एक model के लिए tune किए गए prompts दूसरे पर अलग behave करते हैं, इसलिए **अपना eval set fallback पर भी चलाएँ** और ज़रूरत हो तो per-model prompt variants रखें।

**Circuit breakers.** जब कोई provider साफ़ तौर पर down है, तो हर request को तीन slow retries से यह दोबारा पता लगाने न दें। लगातार N failures के बाद circuit को **open** करें और cooldown तक उस provider को skip करें; फिर एक probe को जाने दें (**half-open**)। Success उसे close करता है; failure फिर से open करता है।

```mermaid
flowchart LR
    C["Closed: send traffic"] -->|"N failures in a row"| O["Open: skip this provider"]
    O -->|"cooldown passes"| H["Half-open: send one probe"]
    H -->|"probe succeeds"| C
    H -->|"probe fails"| O
```

**Graceful degradation.** जब सब कुछ fail हो जाए, तो काम का fail करें: एक cached answer serve करें, generated answer के बिना **retrieved passages** लौटाएँ, non-essential LLM features बंद करें, कभी न रुकने वाले spinner की जगह एक ईमानदार message दिखाएँ।

### एक resilient async client

यह fake providers के साथ जैसा है वैसा ही चलता है, ताकि आप retries और fallback होते हुए देख सकें। `Provider.complete` को असली SDK call से बदलें।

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

:::yourwork[Relate और super-agent]
Relate (आपका outage notifier, अभी बन रहा है) और एक circuit breaker एक ही problem को अलग-अलग scale पर solve करते हैं। Breaker **local** है: एक process अपनी ही failures से सीखता है। Relate **global** है: यह degraded provider को detect करता है और subscribers को बताता है। एक natural extension: apps को Relate का status पढ़ने दें ताकि users के outage से टकराने *से पहले* ही उनका breaker open हो जाए। super-agent पहले से Bedrock, OpenAI, Ollama और LM Studio को एक interface के पीछे रखता है, जो fallback की पहली शर्त है। Check करें कि यह असल में runtime पर fallback करता है या सिर्फ़ startup पर एक provider चुनता है, और ठीक वही बताएँ।
:::

## Measure करना: percentiles, averages नहीं

Latency को **p50, p95, p99** के रूप में report करें: वो time जिसके अंदर 50%, 95% और 99% requests पूरी हो जाती हैं। p50 typical experience है; tail वो है जो आपके सबसे नाख़ुश users देखते हैं।

**Averages झूठ बोलते हैं।** अगर 90 requests 2 s लेती हैं और 10 requests 20 s, तो mean 3.8 s है, एक ऐसा time जो किसी भी request ने असल में नहीं लिया। सिर्फ़ p95 (20 s) दिखाता है कि हर दस में से एक user 20 seconds इंतज़ार करता है।

```python
import statistics

def percentile(values: list[float], p: int) -> float:   # p in 1..99
    return statistics.quantiles(values, n=100, method="inclusive")[p - 1]

latencies = [2.0] * 90 + [20.0] * 10
print(f"mean={statistics.mean(latencies):.1f}s")        # mean=3.8s
for p in (50, 95, 99):
    print(f"p{p}={percentile(latencies, p):.1f}s")      # p50=2.0s  p95=20.0s  p99=20.0s
```

:::warning[Percentile के जाल]
- **Percentiles जुड़ते नहीं:** pipeline का p95 ≠ stages के p95s का sum। End to end measure करें, और diagnosis के लिए per stage।
- **p99 को data चाहिए:** 50 samples के साथ "p99" बस आपकी सबसे खराब request है। n भी report करें।
- Streaming में **TTFT और total time अलग-अलग measure करें**; दोनों को अलग fixes हिलाते हैं।
- **बराबर चीज़ों की तुलना करें:** वही queries, दिन का मिलता-जुलता समय, caches बराबर warm।
:::

## Playbook: "आपका RAG 8 seconds लेता है और बहुत महँगा है"

Interviewers जो shape चाहते हैं: **पहले measure करें, सबसे बड़ा हिस्सा ठीक करें, evals से quality बचाएँ, हर trade-off का नाम लें।**

**Step 0: एक request को per stage trace करें।** मान लीजिए आपको यह मिलता है:

```mermaid
flowchart LR
    Q["Question"] --> R["Rewrite, large model: 1.4 s"]
    R --> S["Embed and search: 0.25 s"]
    S --> G["Answer TTFT, 6,750 input tokens: 0.9 s"]
    G --> D["Decode 400 tokens: 5.3 s"]
```

Total ≈ 8 s, और streaming के बिना user को आख़िर तक कुछ नहीं दिखता। फिर, सबसे सस्ते और safe से शुरू करके:

| # | Fix | असर | Trade-off |
|---|---|---|---|
| 1 | Answer को **stream** करें | महसूस होने वाला wait 8 s → ~2.5 s | Guardrails को streams handle करने होंगे; हर hop को support करना होगा |
| 2 | **Rewrite के लिए small model**; पहले turn पर इसे skip करें | −1 s, सस्ता | Check करें कि retrieval recall नहीं गिरा |
| 3 | **छोटा output** (instructions, `max_tokens`) | Decode 5.3 s → ~3.3 s | Answers में काम की detail छूट सकती है |
| 4 | **Rerank करें, top 4 chunks रखें** | छोटा prefill, कम input cost | Reranker ~0.1–0.4 s जोड़ता है; recall बना रहना चाहिए |
| 5 | Static prefix पर **prompt caching** | कम TTFT, सस्ता input | Stable → volatile ordering चाहिए; idle रहने पर expire होता है |
| 6 | Greetings और FAQs के लिए **router / exact cache** | ये लगभग instant और free हो जाते हैं | Misroutes, stale answers |
| 7 | Guardrails और router को retrieval के साथ **parallel** करें | Serial steps हटते हैं | Router short-circuit करे तो काम बेकार जाता है |
| 8 | **छोटा answer model** या एक cascade | Cost और latency में बड़ी गिरावट | सबसे बड़ा quality risk; मज़बूत eval evidence चाहिए |

यहाँ end state: पहला token लगभग 1.3 s में, पूरा answer लगभग 4.5 s में, cost लगभग दो-तिहाई कम। **हर step के बाद eval suite दोबारा चलाएँ**, ताकि आपको पता रहे कि किस बदलाव ने quality घटाई, अगर घटाई।

:::interview[Model answer: 8-second वाला RAG]
"सबसे पहले मैं अंदाज़ा लगाने की बजाय एक request को stage by stage trace करूँगा। आमतौर पर decode हावी रहता है, क्योंकि output tokens एक-एक करके आते हैं, और कुछ serial steps होते हैं जैसे large model पर query rewriting। मेरा पहला कदम streaming है: quality को छुए बिना महसूस होने वाली latency time-to-first-token तक आ जाती है। फिर मैं rewrite को small model पर ले जाऊँगा और जब history न हो तो उसे skip करूँगा, output length कसूँगा, और rerank करूँगा ताकि आठ की जगह चार मज़बूत chunks भेजूँ, जिससे prefill time और input cost दोनों घटते हैं। Cost के लिए मैं static prefix पर prompt caching जोड़ूँगा और greetings और FAQs के लिए एक router या exact-match cache। Answer model को मैं सबसे आख़िर में बदलूँगा, क्योंकि उसमें सबसे ज़्यादा quality risk है। हर बदलाव के बाद मैं eval set दोबारा चलाता हूँ और p50/p95 latency और cost per query compare करता हूँ, ताकि हर gain के साथ यह evidence हो कि correctness बनी रही।"
:::

::video{id="qBHfQT3YtyY" title="Lessons From A Year Building With LLMs — Eugene Yan, Hamel Husain, Jason Liu and co-authors, AI Engineer"}

आगे: वो traces और dashboards जोड़ना जो ये numbers देते हैं, [Safety, guardrails और observability](lesson:llm-safety-observability) में। System-design version के लिए [Scale पर LLM और RAG systems](lesson:sd-llm-rag-at-scale) देखें।

## खुद को जाँचें

:::question[Time to first token क्या है, और इसे क्या तय करता है?]
TTFT request भेजने से लेकर पहला output token मिलने तक का time है। यह network time, plus provider पर queueing, plus prefill है, जहाँ model सारे input tokens एक parallel pass में process करता है। लंबे prompts और busy providers इसे बढ़ाते हैं; prompt caching cached prefix का prefill skip करके इसे घटाती है। Streaming में TTFT ही वो latency है जो user असल में महसूस करता है।
:::

:::question[Latency के लिए output length आमतौर पर input length से ज़्यादा क्यों मायने रखती है?]
Input tokens prefill के दौरान parallel में process होते हैं, इसलिए time में सस्ते हैं। Output tokens एक-एक करके decode होते हैं, हर एक को पूरा forward pass चाहिए, इसलिए total time output length के साथ linearly बढ़ता है। 50 tokens/s पर 400-token answer को आधा करने से 4 seconds बचते हैं; input आधा करने से शायद एक second का छोटा सा हिस्सा।
:::

:::question[क्या streaming latency कम करती है?]
यह total generation time कम नहीं करती। यह महसूस होने वाली latency कम करती है, क्योंकि user पूरे answer का इंतज़ार करने की बजाय TTFT पर ही पढ़ना शुरू कर देता है। कीमत है complexity: हर proxy और gateway को chunks आगे pass करने होंगे, और output guardrails को partial text पर काम करना होगा या बाद में चलना होगा।
:::

:::question[Prompt caching और semantic caching में क्या फ़र्क है?]
Prompt caching provider करता है: अगर कोई request किसी हाल की request के बिल्कुल उसी prefix से शुरू होती है, तो processed prefix reuse होता है, इसलिए TTFT और input cost घटते हैं, लेकिन model फिर भी नया answer generate करता है। Semantic caching मेरे app में रहती है: मैं query को embed करता हूँ, बहुत मिलती-जुलती पुरानी query ढूँढता हूँ, और model को call किए बिना उसका stored answer लौटा देता हूँ। इसमें बचत ज़्यादा है, लेकिन risks भी हैं: अलग मतलब वाले near-duplicates पर गलत answers, users के बीच leaks, और stale answers।
:::

:::question[आप कैसे तय करेंगे कि intent router का फ़ायदा है या नहीं?]
मैं short-circuit हुए traffic का हिस्सा × skip हुई pipeline की cost को router की अपनी cost से compare करता हूँ, जो हर request पर लगती है, plus जो भी latency वो जोड़ता है। फिर मैं misroute rate measure करता हूँ, ख़ासकर असली सवाल जो canned path पर भेज दिए गए, क्योंकि users को यही error महसूस होता है। अगर router एक LLM call है, तो मैं check करूँगा कि क्या एक छोटा classifier इसे सस्ते में कर सकता है।
:::

:::question[आप कौन से errors retry करेंगे, और कैसे?]
429s, 5xx और overloaded errors, timeouts और dropped connections, लेकिन 400s, auth errors या policy refusals कभी नहीं, क्योंकि वो हर बार एक ही तरह fail होते हैं। मैं full jitter के साथ exponential backoff इस्तेमाल करता हूँ ताकि clients एक साथ कदम मिलाकर retry न करें, Retry-After का सम्मान करता हूँ, और attempts पर cap लगाता हूँ। जिस भी चीज़ के side effects हैं, उसे idempotency key मिलती है ताकि retry से action दो बार न हो।
:::

:::question[Circuit breaker क्या है और LLM providers के साथ इसे क्यों इस्तेमाल करें?]
यह हर provider की failures गिनता है। लगातार N failures के बाद यह open हो जाता है और app cooldown तक उस provider को skip करता है, फिर एक probe request को जाने देता है; success पर यह फिर close हो जाता है। इसके बिना, outage के दौरान हर request fallback पर जाने से पहले retries पर seconds बर्बाद करती है। इसके साथ, शुरुआती कुछ failures के बाद traffic सीधे fallback पर जाता है।
:::

:::question[Latency के बारे में averages झूठ क्यों बोलते हैं?]
Latency distributions की tails लंबी होती हैं। अगर 90% requests 2 s लेती हैं और 10% requests 20 s, तो mean 3.8 s है, एक ऐसा number जो किसी user ने experience नहीं किया, और यह छिपा देता है कि हर दस में से एक user 20 s इंतज़ार करता है। Percentiles typical case (p50) और tail (p95, p99) को अलग-अलग दिखाते हैं, और users की शिकायत tail को लेकर ही होती है।
:::

:::question[आप batch API कब इस्तेमाल करेंगे?]
उस काम के लिए जिसका कोई इंतज़ार नहीं कर रहा: eval suites, summaries या embeddings का back-fill, रात भर में document set को re-validate करना। Batch APIs आमतौर पर लगभग आधी कीमत पर होती हैं और results कुछ घंटों में आते हैं। Interactive चीज़ों के लिए ये गलत हैं।
:::

## बोलकर बताइए

1. LLM latency के चार हिस्से और हर हिस्से को कौन सा fix target करता है, दो minute से कम में, बिना notes के समझाइए।
2. 8-second RAG playbook को हर step पर एक trade-off के साथ walk through कीजिए।
3. अपने MeitY RAG के असली prompt sizes से cost-per-query का हिसाब लगाइए, और बताइए कि router कितना बचाता है।
