---
title: "Classic Problems I: URL Shortener और Rate Limiter"
summary: सबसे ज़्यादा पूछे जाने वाले दो design problems को 7-step framework से शुरू से आख़िर तक हल कीजिए — ID generation, redirect caching, atomic Redis rate limiting, multi-region limits, और LLM gateway के लिए token-based limiter समेत।
week: 12
order: 1
minutes: 30
tags: [system-design, url-shortener, rate-limiting, redis]
source_hash: 7ce7f7bc6ed7
---

## इस lesson को कैसे use करें

दोनों problems छोटे दिखते हैं, और यही जाल है। Interviewers इनसे देखते हैं कि क्या आप एक simple लगने वाले system में depth ढूँढ पाते हैं। हर एक की practice 45 मिनट के timer के साथ ज़ोर से बोलकर कीजिए, [framework](lesson:sd-framework) को follow करते हुए। Worked design पढ़िए, फिर page बंद करके याद से दोबारा कीजिए।

## Problem A: URL shortener

::video{id="iUU4O1sWtJA" title="Beginner System Design Interview: Design Bitly w/ a Ex-Meta Staff Engineer — Hello Interview"}

### Requirements

**Functional**
- एक long URL से short link बनाना, optionally custom alias और expiry date के साथ।
- Short link पर जाने से long URL पर redirect होना।
- Link owners समय के साथ click counts देख सकें।

**Out of scope** (बोलकर बताइए): user account management, links edit करना, link-preview service।

**Non-functional**
- Redirects ही product हैं: low latency (p99 पर server-side ~50 ms से कम) और बहुत high availability। टूटा हुआ redirect हर उस जगह दिखता है जहाँ link share हुआ था।
- Read-heavy: हर बनाए गए link पर करीब 100 redirects।
- Mappings कभी खोनी नहीं चाहिए।
- Short codes को आसानी से enumerate नहीं किया जा सकना चाहिए, ताकि लोग हर link scrape न कर सकें।

### Estimates

- **Writes**: महीने में 100M नए links ÷ 2.6M seconds ≈ **40 writes/s**, peak करीब 100। *तो writes किसी भी database के लिए आसान हैं।*
- **Reads**: 100:1 → average **4,000 redirects/s**; viral links peaks को 10–20k तक ले जाते हैं। *तो read path को cache चाहिए।*
- **Storage**: हर row ~500 bytes (URL, code, owner, timestamps, index overhead)। 100M × 500 B = 50 GB/month ≈ 600 GB/year ≈ **पाँच साल में 3 TB और 6B rows**। *एक सही size का database, या एक managed key-value store, काफ़ी है — बाद में shard करने की गुंजाइश के साथ।*
- **Code length**: base62 (a–z, A–Z, 0–9) से 62^6 ≈ 57 billion और 62^7 ≈ 3.5 trillion codes मिलते हैं। *Seven characters से भरपूर headroom मिलता है और codes बिखरे (sparse) रहते हैं, तो random guesses शायद ही कभी hit करते हैं।*
- **Cache size**: ~350M redirects/day, शायद 50M अलग-अलग links पर; सबसे hot 20% को 500 B each पर cache करें ≈ 5 GB। *एक Redis node।*
- **Analytics**: 350M click events/day × ~200 bytes ≈ **70 GB/day**। *Click data, link data से बड़ा है, इसलिए उसे अपनी अलग pipeline चाहिए।*

### API

```text
POST   /v1/links            { long_url, custom_alias?, expires_at? }   → 201 { code, short_url }
GET    /{code}                                                         → 302, Location: long_url
GET    /v1/links/{code}/stats?from=...&to=...&granularity=day          → { series: [...] }
DELETE /v1/links/{code}                                                → 204
```

Link बनाना authenticated है और हर user पर rate limited है (link shorteners spam को खींचते हैं)। Redirect endpoint public है।

### Data model

```text
links(code PK, long_url, owner_id, created_at, expires_at)
click_events → stream → daily_clicks(code, day, count)   in an analytics store
```

हर redirect `code` से एक single-key lookup है, तो key-value store (DynamoDB) naturally fit होता है, और 40 writes/s पर `code` को primary key बनाकर Postgres भी उतना ही अच्छा चलता है। Team जो पहले से चला रही है, मैं वही चुनूँगा। Click data एक columnar analytics store (ClickHouse, BigQuery) में जाता है, links table में कभी नहीं।

### High-level design

```mermaid
flowchart LR
  U["Creator"] --> LB["Load balancer"]
  LB --> W["Shorten service"]
  W --> A["ID range allocator"]
  W --> DB[("Links store")]
  V["Visitor browser"] --> R["Redirect service"]
  R --> RC[("Redis cache")]
  R --> DB
  R -.->|click event| K["Kafka or Kinesis"]
  K --> AG["Analytics consumers"]
  AG --> OL[("ClickHouse")]
```

**Write path**: shorten service अपनी local range से अगली ID लेती है, उसे base62 में encode करती है, row लिखती है, और code लौटाती है। **Read path**: redirect service Redis check करती है, miss पर store पर जाती है, 302 लौटाती है, और asynchronously एक click event भेजती है।

### Deep dive 1: short codes generate करना

| Approach | कैसे | Pros | Cons |
|---|---|---|---|
| URL को hash करना | SHA-256(long_url) के पहले 7 base62 characters लो | कोई coordination नहीं; एक ही URL को एक ही code मिलता है | Collisions: हर write पर check और retry करना पड़ता है |
| Global counter | DB sequence या Redis INCR, फिर base62-encode | Unique, छोटा, simple | एक contention point; sequential codes guess किए जा सकते हैं |
| Counter ranges | हर instance एक coordinator से block (मान लीजिए 10,000 IDs) lease करता है | Unique, छोटा, हर write पर coordination नहीं | Crash पर unused IDs बर्बाद (कोई नुकसान नहीं); फिर भी sequential |
| Snowflake-style | 41-bit timestamp + 10-bit machine ID + 12-bit sequence | पूरी तरह decentralized, time-sortable | 64-bit IDs ~11 base62 characters बन जाती हैं; clock skew की दिक्कतें |

**Hashing में collisions rare नहीं हैं।** Birthday paradox के हिसाब से, 3.5 trillion possible 7-character codes के साथ पहला collision सिर्फ़ करीब बीस लाख (two million) links के बाद ही expect कीजिए। तो hashing approach को retry के साथ check-then-insert चाहिए (salt जोड़कर rehash), जो हर write में एक read जोड़ देता है।

**मेरी pick: counter ranges के साथ scrambling।** Allocator एक single row है (`UPDATE id_ranges SET next = next + 10000 RETURNING next`) या etcd में एक key। हर shorten instance एक range lease करता है और IDs memory से बाँटता है, तो allocator पर हर 10,000 links में एक call आती है। Codes को non-sequential बनाने के लिए, हर ID को 7-character space के एक reversible permutation से गुज़ारिए (62^7 modulo किसी बड़े constant से गुणा, या एक छोटा Feistel cipher)। Output फिर भी unique रहता है, लेकिन लगातार IDs से ऐसे codes बनते हैं जो आपस में unrelated दिखते हैं।

**Custom aliases** एक conditional insert use करते हैं (unique constraint, या DynamoDB का `attribute_not_exists`), और अगर alias पहले से लिया हुआ है तो 409 लौटाते हैं। Generated codes भी यही conditional insert use करते हैं, तो अगर कोई custom alias किसी generated code की जगह पहले से घेर ले, तो generator बस अगली ID ले लेता है।

**एक ही long URL दो बार?** पूछिए। आमतौर पर हर creation को नया code मिलता है (अलग owners को अलग stats चाहिए)। Per-owner deduplication के लिए (owner_id, long_url का hash) पर index चाहिए।

### Deep dive 2: redirect path

**301 या 302?**

| | 301 Moved Permanently | 302 Found (या 307) |
|---|---|---|
| Browser का behaviour | Redirect को cache करता है; बाद के clicks आपके server को skip करते हैं | हर बार आपके server से पूछता है |
| Load | कम | ज़्यादा |
| Analytics | Repeat clicks के लिए खो जाते हैं | पूरे |
| Link बदलना या expire करना | जिन browsers ने cache किया उनके लिए नामुमकिन | तुरंत |

चूँकि click analytics एक requirement है, मैं **302** use करूँगा और server path को तेज़ बनाऊँगा। अगर analytics की ज़रूरत न होती, तो 301 load को काफ़ी कम कर देता।

**Caching**: Redis में cache-aside, `code → long_url`, घंटों के TTL के साथ। Link popularity power law follow करती है, तो hit rates बहुत ऊँचे रहते हैं। दो extra बातें मायने रखती हैं:

- **Negative caching**: "not found" को छोटे TTL के लिए cache कीजिए, ताकि random codes guess करने वाले bots database तक न पहुँचें।
- **Hot links**: एक viral link एक Redis key को hot बना देता है। हर redirect instance में एक छोटा in-process LRU cache (कुछ seconds का TTL) जोड़िए।

Global latency के लिए आप redirects को CDN edge पर भी ले जा सकते हैं (replicated key-value store के साथ edge functions), लेकिन तब analytics edge logs से आने चाहिए।

### Deep dive 3: redirects को धीमा किए बिना analytics

Redirect को कभी भी analytics का इंतज़ार नहीं करना चाहिए। Redirect service एक click event (code, timestamp, referrer, IP से country, user agent) को एक local buffer में append करती है, जो batches में Kafka या Kinesis को जाता है। Consumers हर code के लिए per minute और per day aggregate करके ClickHouse में डालते हैं। Delivery at-least-once है, तो consumer retry के बाद counts थोड़े ज़्यादा हो सकते हैं; click stats के लिए ये चलता है, या आप event ID से deduplicate कर लीजिए। Unique visitors को HyperLogLog से सस्ते में approximate किया जा सकता है (Redis `PFADD`/`PFCOUNT`, हर counter करीब 12 KB, 1% से कम error के साथ)।

### Trade-offs और failure modes

- **Redis down**: 4–20k lookups/s store पर आ गिरते हैं। Read replicas (या DynamoDB की on-demand capacity) को इसी हिसाब से size करके रखिए, साथ में in-process cache।
- **Allocator down**: instances अपनी current range से IDs देते रहते हैं; current range 80% use हो जाए तो अगली range fetch कर लीजिए, ताकि छोटा outage दिखे ही नहीं।
- **Abuse**: link creation पर rate limit लगाइए, creation के समय long URLs को malicious-site list से scan कीजिए, और takedowns allow कीजिए (302 का एक और कारण)।
- **Expiry**: read पर `expires_at` check कीजिए (lazy) और background job में delete कीजिए।
- **Multi-region**: हर region से replicated read store के साथ redirects serve कीजिए (जैसे DynamoDB global tables); हर region को उसकी अपनी ID ranges दीजिए ताकि writes कभी conflict न करें।

:::warning[Interviewers किन बातों पर दबाव डालते हैं]
Hash collisions (और birthday paradox), instance crash होने पर leased range का क्या होता है, guess किए जा सकने वाले sequential codes, 301 vs 302 और analytics पर उसका असर, viral link से बनने वाली hot key, और जब दो users एक ही custom alias माँगें तब की race। हर एक के लिए एक sentence का जवाब तैयार रखिए।
:::

## Problem B: distributed rate limiter

::video{id="FU4WlwfS3G0" title="System Design Interview - Rate Limiting (local and distributed) — System Design Interview channel"}

### Requirements

**Functional**
- हर identity पर requests limit करना: authenticated user, API key, या unauthenticated endpoints के लिए IP address।
- हर endpoint और हर plan के लिए अलग limits (free: 60/min, pro: 1,000/min; login: हर IP और हर account पर 5 attempts/min)।
- Reject हुई requests को `Retry-After` header के साथ **429 Too Many Requests** मिलता है।
- Rules बिना deploy के बदल सकें।

**Non-functional**
- p99 पर ज़्यादा से ज़्यादा 1–2 ms जोड़े।
- Limiter fail हो तो उसे API को down नहीं करना चाहिए।
- लगभग accurate: थोड़ा overshoot चलेगा; ज़्यादा नहीं।
- Scale: पूरे fleet में peak पर 500k requests/s, 10M active keys।

### Estimates

- **Checks**: 500k/s, हर एक एक Redis round trip जिसमें एक छोटा Lua script चलता है। Conservatively plan कीजिए, हर Redis shard पर ~50k scripted operations/s। *तो Redis Cluster में करीब 10–20 shards, key hash से फैले हुए।*
- **Memory**: token bucket हर key के लिए दो numbers है, overhead के साथ करीब 100–150 bytes। 10M keys ≈ **1–1.5 GB**। *बहुत छोटा।* हर key के लिए 1,000 timestamps तक store करने वाले sliding-window log को 100 GB से काफ़ी ज़्यादा चाहिए होगा (10M × 1,000 × कम से कम 16 bytes), इसीलिए scale पर ये शायद ही use होता है।

### Limiter कहाँ रहता है

| Placement | Pros | Cons |
|---|---|---|
| Client side | Free | भरोसा नहीं किया जा सकता |
| API gateway या edge | एक जगह, काम होने से पहले ही reject | Gateway को identities और rules पता होने चाहिए |
| हर service में middleware | Fine-grained, per-endpoint rules | हर service को library चाहिए |
| अलग limiter service | Language-agnostic | हर request पर एक extra network hop |

मैं इसे **gateway में middleware के रूप में** रखूँगा, एक shared Redis cluster के साथ, और rules gateway memory में cache होंगे।

### API और data model

```text
check(identity_key, rule_id, cost=1) → { allowed, remaining, reset_at, retry_after_s }

Redis key:  rl:{rule_id}:{identity}  → hash { tokens, ts }   with a TTL
Rule:       { match: { route: "/v1/search", plan: "free" }, key_by: "api_key",
              algorithm: "token_bucket", capacity: 60, refill_per_sec: 1 }
```

Responses में `X-RateLimit-Limit`, `X-RateLimit-Remaining` और `X-RateLimit-Reset` होते हैं (एक बहुत फैली हुई convention; एक IETF draft इन्हें `RateLimit` headers के रूप में standardize करता है), और rejection पर `Retry-After`।

### High-level design

```mermaid
flowchart LR
  C["Clients"] --> GW["API gateway with rate-limit middleware"]
  GW -->|atomic check| R[("Redis cluster")]
  GW -->|allowed| S["Backend services"]
  GW -->|rejected| X["429 with Retry-After"]
  CFG[("Rules store")] -.->|push or poll| GW
  GW -.->|metrics| M["Monitoring"]
```

### Deep dive 1: algorithm

Token bucket default है: capacity B bursts allow करती है, refill rate r sustained rate तय करता है, और इसे हर key के लिए सिर्फ़ दो numbers चाहिए। अगर product को बिना bursts के smooth limits चाहिए, तो **sliding window counter** use कीजिए:

> estimate = current window count + previous window count × (1 − current window का बीत चुका हिस्सा)

100/min की limit के साथ, current minute के 30 seconds बीत चुके हैं, पिछले minute में 80 requests और अब तक 50: 50 + 80 × 0.5 = 90, तो request allow होती है। ये सिर्फ़ दो counters के साथ fixed window के boundaries पर होने वाले double burst से बचाता है। [Building blocks](lesson:sd-building-blocks) में algorithm table देखिए।

### Deep dive 2: Redis में atomicity

Naive approach count पढ़ता है, decide करता है, फिर लिखता है। दो gateways दोनों "1 token बचा है" पढ़ सकते हैं और दोनों allow कर देते हैं, और load में ये overshoot बढ़ता जाता है। Fix है read-decide-write को Redis के अंदर एक atomic operation बनाना। Redis एक Lua script को बीच में दूसरे commands घुसाए बिना execute करता है, तो script atomic है:

```python
import redis

TOKEN_BUCKET_LUA = """
local key = KEYS[1]
local capacity = tonumber(ARGV[1])
local refill_per_ms = tonumber(ARGV[2])
local cost = tonumber(ARGV[3])

-- use Redis's clock so gateways with skewed clocks agree
local t = redis.call('TIME')
local now_ms = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)

local state = redis.call('HMGET', key, 'tokens', 'ts')
local tokens = tonumber(state[1]) or capacity
local ts = tonumber(state[2]) or now_ms

tokens = math.min(capacity, tokens + (now_ms - ts) * refill_per_ms)

local allowed = 0
if tokens >= cost then
  tokens = tokens - cost
  allowed = 1
end

redis.call('HSET', key, 'tokens', tokens, 'ts', now_ms)
redis.call('PEXPIRE', key, math.ceil(capacity / refill_per_ms) + 1000)
return {allowed, math.floor(tokens)}
"""

r = redis.Redis(host="localhost", port=6379)
token_bucket = r.register_script(TOKEN_BUCKET_LUA)

def allow(rule_id: str, identity: str, capacity: int, per_minute: int, cost: int = 1):
    refill_per_ms = per_minute / 60_000
    allowed, remaining = token_bucket(
        keys=[f"rl:{rule_id}:{identity}"], args=[capacity, refill_per_ms, cost]
    )
    return bool(allowed), remaining
```

हर bucket एक single key है, तो script Redis Cluster पर बिना बदलाव के काम करती है। TTL से idle keys गायब हो जाती हैं, जिससे memory bounded रहती है। Fixed window के लिए अकेला `INCR` atomic है, लेकिन `INCR` के बाद अलग से `EXPIRE` atomic नहीं है: दोनों के बीच crash हो जाए तो ऐसी key बच जाती है जो कभी expire नहीं होती, इसलिए दोनों को एक script में रखिए।

### Deep dive 3: identities

- **API key**: paid APIs के लिए मुख्य key; limits plans से map होती हैं।
- **User ID**: logged-in product traffic के लिए; devices के पार user के साथ चलती है।
- **IP**: login और signup जैसे unauthenticated endpoints के लिए। कई users एक IP share कर सकते हैं (offices, mobile carrier NAT), इसलिए IP limits उदार रखिए और उन्हें account-level limits के साथ जोड़िए। IPv6 के लिए /64 prefix से limit कीजिए, क्योंकि एक user पूरा prefix रख सकता है।
- **एक साथ कई rules**: एक login request को per-IP rule *और* per-account rule दोनों पास करने पड़ सकते हैं। सब check कीजिए और कोई भी fail हो तो reject कीजिए।

### Deep dive 4: multiple regions

एक global Redis हर request में cross-region round trip (~100 ms या ज़्यादा) जोड़ देगा, जो latency requirement तोड़ देता है। Options:

1. **Quota को region के हिसाब से बाँटिए** (1,000/min वाली key को traffic के हिसाब से हर region में एक हिस्सा मिलता है)। Simple और तेज़; जिस user का traffic एक region में केंद्रित है, वो जल्दी limit हो सकता है।
2. **Locally गिनिए, asynchronously sync कीजिए**: हर region अपने counts और पिछली sync (हर second या उसके आसपास) से मिले बाकी regions के counts के साथ enforce करता है। Overshoot sync interval गुणा rate तक सीमित रहता है।
3. **हर key का home region**: हर API key का traffic एक region पर route कीजिए। Accurate, लेकिन दूर के clients के लिए latency की कीमत।

ज़्यादातर असली systems option 1 या 2 के साथ approximate global limits accept करते हैं।

### Trade-offs और failure modes

- **Redis slow या down**: एक tight timeout (कुछ ms) रखिए। Normal endpoints के लिए **fail open** कीजिए, हर gateway पर एक local in-memory limiter पर fallback करते हुए (global limit ÷ gateways की संख्या) ताकि backends को मोटी-मोटी protection मिलती रहे। Login, OTP और password reset के लिए **fail closed** कीजिए, जहाँ limiter outage से brute force का रास्ता खुल जाएगा।
- **Hot keys**: एक बहुत बड़े customer की key एक shard पर आती है। Local token cache use कीजिए: gateway Redis से एक बार में 10 tokens लेता है और उन्हें locally खर्च करता है — थोड़ी accuracy के बदले काफ़ी कम round trips।
- **Rules changes**: rules को version कीजिए और gateways पर push कीजिए; हर rejection को rule ID के साथ log कीजिए ताकि support किसी 429 को समझा सके।

:::interview[Fail-open vs fail-closed समझाना]
"अगर Redis unavailable हो जाए, तो मैं नहीं चाहता कि rate limiter ही outage बन जाए, इसलिए default रूप से middleware 5 ms timeout के बाद fail open करता है और एक local per-instance limit पर switch करता है, जो मोटे तौर पर global limit को gateways की संख्या से divide करके आती है। इससे shared store के बिना भी approximate protection बनी रहती है। Exception हैं authentication endpoints जैसे login और OTP verification: वहाँ fail open करने से attacker outage के दौरान brute-force कर सकता है, इसलिए वो fail closed करते हैं और Retry-After के साथ 503 लौटाते हैं।"
:::

## Variant: LLM gateway में token-based rate limiting

LLM gateway आपकी apps और model providers के बीच बैठता है। यहाँ request counts एक कमज़ोर limit है: एक request 200 tokens use कर सकती है और अगली 100,000। Providers खुद हर model और हर account पर **requests per minute (RPM)** और **tokens per minute (TPM)** लागू करते हैं, और business को हर tenant या team के लिए **spend budgets** चाहिए।

### क्या limit करें

| Limit | Key | क्यों |
|---|---|---|
| RPM | tenant, model | Request floods से बचाता है |
| TPM | tenant, model | Load और cost का असली पैमाना |
| Concurrent streams | tenant | लंबी streams कम RPM पर भी capacity घेरे रहती हैं |
| Spend per day या month | tenant या team | Cost पर सख़्त control |
| Upstream RPM और TPM | provider, model, API key | Provider की अपनी limits के अंदर रहना |

### Unknown-cost वाली problem

Model call करने से पहले आपको output length पता नहीं होती। Standard जवाब है **reserve, then reconcile**:

1. **Admission**: model के tokenizer से input tokens गिनिए, `max_tokens` (या इस route की typical output length) जोड़िए, और उतने tokens tenant की TPM bucket से और upstream bucket से लीजिए। अगर किसी में भी tokens कम हों, तो request को queue कीजिए (batch traffic) या 429 लौटाइए (interactive traffic)।
2. **Completion**: provider के response से असली usage पढ़िए (streams के लिए, आख़िरी usage event से) और फ़र्क refund कीजिए, या ज़्यादा हुआ तो charge कीजिए।
3. **Spend**: model की price से actual usage को cost में बदलिए और tenant के budget counter में जोड़िए; threshold के ऊपर warn कीजिए, सस्ते model पर downgrade कीजिए, या block कीजिए।

```mermaid
flowchart LR
  A["App request"] --> GW["LLM gateway"]
  GW -->|reserve estimated tokens| RB[("Redis buckets: tenant and upstream")]
  GW -->|admitted| P1["Primary model provider"]
  GW -.->|on 429 or outage| P2["Fallback provider or region"]
  P1 -->|usage| GW
  GW -->|reconcile and record spend| RB
  GW -.->|tokens, cost, latency| OBS["Usage and cost dashboards"]
```

### Extra deep-dive points

- **Priority**: interactive user requests को upstream capacity पर पहला हक़ मिलता है; batch jobs (evals, backfills, embeddings) queue में इंतज़ार करते हैं और headroom होने पर निकलते हैं।
- **Provider 429s**: provider के retry hint का सम्मान कीजिए, jitter के साथ back off कीजिए, और जब कोई deployment या provider saturated या down हो तो fallback पर route कीजिए। यही model routing और fallback है, जिसे LLM designs में आपको हमेशा उठाना चाहिए ([LLM in production](lesson:llm-production) देखिए)।
- **काम के headers लौटाइए**: reset times के साथ बचे हुए requests और tokens, जैसा बड़े providers लौटाते हैं, ताकि clients अपनी रफ़्तार खुद संभाल सकें।

:::yourwork[ये आपके projects में कहाँ दिखता है]
Promitly model APIs पर बहुत सारे prompt tests चलाता है, और ठीक यहीं आप provider की TPM limits से टकराएँगे; अगर आपने वहाँ concurrency caps या backoff जोड़े थे, तो उन्हें describe कीजिए, और अगर नहीं, तो यही design है जिससे आप उन्हें जोड़ेंगे। Relate, जो outage notifier आप बना रहे हैं, उसी problem की दूसरी तरफ़ बैठता है: 429s या 5xx लौटाता provider उन signals में से एक है जिन्हें outage detector देखता है। साफ़-साफ़ बताइए कि कौन से हिस्से आज मौजूद हैं और कौन से planned हैं।
:::

:::warning[Interviewers किन बातों पर दबाव डालते हैं]
Read-then-write race और Lua उसे कैसे fix करता है, fail-open बनाम fail-closed, regions के पार accuracy, NAT के पीछे IP limits, hot keys, और LLM gateways के लिए — जब output length पता न हो तो tokens पर limit कैसे लगाते हैं।
:::

## खुद को जाँचें

:::question[Short code के लिए सीधे long URL को hash क्यों न कर दें?]
Hash को 7 base62 characters तक काटने से करीब 3.5 trillion codes बचते हैं, और birthday paradox के हिसाब से लगभग बीस लाख links के बाद collisions शुरू हो जाते हैं। तो हर write पर check और salt के साथ retry चाहिए, जो हर write पर एक database read जोड़ता है। Leased ranges वाला counter collisions से पूरी तरह बचाता है, और मैं IDs को scramble करता हूँ ताकि codes sequential न हों।
:::

:::question[Redirect के लिए 301 या 302, और क्यों?]
301 को browsers cache कर लेते हैं, तो repeat clicks कभी मेरे servers तक नहीं पहुँचते: load कम, लेकिन analytics खो जाते हैं और मैं link को बदल या expire नहीं कर सकता। 302 हर click को मेरी service से होकर भेजता है, जिससे पूरे analytics और तुरंत takedowns मिलते हैं। चूँकि click stats एक requirement है, मैं 302 use करूँगा और Redis व in-process cache से redirect path को तेज़ बनाऊँगा।
:::

:::question[Counter ranges कैसे काम करती हैं, और अगर कोई instance crash हो जाए तो क्या होता है?]
हर shorten instance allocator row पर एक atomic update से IDs का एक block lease करता है, मान लीजिए 10,000, फिर उन्हें memory से बाँटता है। अगर instance crash हो जाए, तो उसके block का बाकी हिस्सा बस कभी use नहीं होता, जो trillions के space में कोई नुकसान नहीं है। Instances current range ख़त्म होने से पहले ही अगली range fetch कर लेते हैं, तो allocator का छोटा outage writes नहीं रोकता।
:::

:::question[Analytics को redirects धीमा करने से कैसे रोकते हैं?]
Redirect कभी analytics का इंतज़ार नहीं करता। वो 302 लौटाता है और एक click event को local buffer में append करता है, जो batches में Kafka या Kinesis को जाता है। Consumers हर link के लिए per minute और day counts aggregate करके ClickHouse जैसे columnar store में डालते हैं। Delivery at-least-once है, जिससे थोड़ी ज़्यादा गिनती हो सकती है; click stats के लिए ये ठीक है, या मैं event ID से deduplicate करता हूँ।
:::

:::question[Naive Redis rate limiter overshoot क्यों करता है, और इसे कैसे fix करते हैं?]
अगर gateway count पढ़ता है, decide करता है, फिर लिखता है, तो दो gateways एक ही बचा हुआ token पढ़कर दोनों request allow कर सकते हैं। Fix है read-decide-write को Redis के अंदर Lua script से atomic बनाना, जिसे Redis बीच में दूसरे commands घुसाए बिना चलाता है। मैं script के अंदर Redis की अपनी clock भी use करता हूँ ताकि skewed clocks वाले gateways सहमत रहें।
:::

:::question[Rate limiter को fail open करना चाहिए या fail closed?]
ये endpoint पर निर्भर है। Normal API traffic के लिए मैं tight timeout के बाद fail open करता हूँ, fallback के रूप में local per-instance limit के साथ, ताकि limiter कभी outage न बने। Login, OTP और password reset के लिए मैं fail closed करता हूँ, क्योंकि वहाँ fail open करने से outage के दौरान brute-force attacks हो सकते हैं।
:::

:::question[कई regions में rate limit कैसे करते हैं?]
एक single global counter हर request में cross-region round trip जोड़ता है, इसलिए मैं उससे बचता हूँ। मैं या तो हर key का quota traffic share के हिसाब से regions में बाँटूँगा, या locally गिनकर हर second के आसपास regions के बीच counts sync करूँगा, थोड़ा overshoot accept करते हुए। अगर latency से ज़्यादा exact limits मायने रखती हैं, तो मैं हर key को एक home region पर route करूँगा।
:::

:::question[LLM gateway में token-based rate limiter unknown output length को कैसे संभालता है?]
ये admission पर reserve करता है: tokenizer से गिने input tokens और max_tokens, जो tenant की bucket और upstream provider की bucket दोनों से लिए जाते हैं। Response पूरा होने पर ये actual usage पढ़ता है और फ़र्क refund या charge करता है, और असली cost को tenant के spend budget में जोड़ता है। Interactive requests को priority मिलती है; batch jobs headroom के लिए queue में रहते हैं।
:::

:::question[IP-based limits tricky क्यों हैं?]
Office networks या mobile carrier NAT के पीछे कई असली users एक IP share कर सकते हैं, तो सख़्त IP limit असली users को block कर देती है। वहीं attacker IPs बदलता रह सकता है, और IPv6 में एक user के पास बहुत बड़ी range हो सकती है। इसलिए मैं IP limits उदार रखता हूँ, IPv6 को /64 prefix से limit करता हूँ, और sensitive endpoints पर IP limits को per-account limits के साथ जोड़ता हूँ।
:::

## बोलकर बताइए

1. Timer लगाकर URL shortener को requirements से deep dives तक 20 मिनट में चलाइए। क्या आपने birthday paradox और analytics pipeline का ज़िक्र किया?
2. 90 seconds में समझाइए कि Redis में token bucket को Lua script क्यों चाहिए, फिर fail-open vs fail-closed समझाइए।
3. LLM gateway के reserve-then-reconcile pattern को एक काल्पनिक interviewer को समझाइए जो पूछता है "लेकिन आपको output length तो पता ही नहीं"।
