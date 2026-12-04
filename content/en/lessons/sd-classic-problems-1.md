---
title: "Classic Problems I: URL Shortener and Rate Limiter"
summary: Work two of the most-asked design problems end to end with the 7-step framework, including ID generation, redirect caching, atomic Redis rate limiting, multi-region limits, and a token-based limiter for an LLM gateway.
week: 12
order: 1
minutes: 30
tags: [system-design, url-shortener, rate-limiting, redis]
---

## How to use this lesson

Both problems look small, which is the trap. Interviewers use them to see whether you can find depth in a simple-sounding system. Practise each one out loud with a 45-minute timer, following the [framework](lesson:sd-framework). Read the worked design, then close the page and redo it from memory.

## Problem A: URL shortener

::video{id="iUU4O1sWtJA" title="Beginner System Design Interview: Design Bitly w/ a Ex-Meta Staff Engineer — Hello Interview"}

### Requirements

**Functional**
- Create a short link from a long URL, optionally with a custom alias and an expiry date.
- Visiting the short link redirects to the long URL.
- Link owners can see click counts over time.

**Out of scope** (say it): user account management, editing links, a link-preview service.

**Non-functional**
- Redirects are the product: low latency (under ~50 ms server-side at p99) and very high availability. A broken redirect is visible everywhere the link was shared.
- Read-heavy: about 100 redirects per link created.
- Mappings are never lost.
- Short codes shouldn't be easy to enumerate, so people can't scrape every link.

### Estimates

- **Writes**: 100M new links a month ÷ 2.6M seconds ≈ **40 writes/s**, peak around 100. *So writes are easy for any database.*
- **Reads**: 100:1 → **4,000 redirects/s** average; viral links push peaks to 10–20k. *So the read path needs a cache.*
- **Storage**: ~500 bytes per row (URL, code, owner, timestamps, index overhead). 100M × 500 B = 50 GB/month ≈ 600 GB/year ≈ **3 TB and 6B rows over five years**. *Fits a single well-sized database, or a managed key-value store, with room to shard later.*
- **Code length**: base62 (a–z, A–Z, 0–9) gives 62^6 ≈ 57 billion and 62^7 ≈ 3.5 trillion codes. *Seven characters gives ample headroom and makes codes sparse, so random guesses rarely hit.*
- **Cache size**: ~350M redirects/day over perhaps 50M distinct links; caching the hottest 20% at 500 B each ≈ 5 GB. *One Redis node.*
- **Analytics**: 350M click events/day × ~200 bytes ≈ **70 GB/day**. *The click data is bigger than the link data, so it needs its own pipeline.*

### API

```text
POST   /v1/links            { long_url, custom_alias?, expires_at? }   → 201 { code, short_url }
GET    /{code}                                                         → 302, Location: long_url
GET    /v1/links/{code}/stats?from=...&to=...&granularity=day          → { series: [...] }
DELETE /v1/links/{code}                                                → 204
```

Creation is authenticated and rate limited per user (link shorteners attract spam). The redirect endpoint is public.

### Data model

```text
links(code PK, long_url, owner_id, created_at, expires_at)
click_events → stream → daily_clicks(code, day, count)   in an analytics store
```

Every redirect is a single-key lookup by `code`, so a key-value store (DynamoDB) is a natural fit, and Postgres with `code` as the primary key works just as well at 40 writes/s. I'd pick whichever the team already runs. Click data goes to a columnar analytics store (ClickHouse, BigQuery), never to the links table.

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

**Write path**: the shorten service takes the next ID from its local range, encodes it in base62, writes the row, and returns the code. **Read path**: the redirect service checks Redis, falls back to the store on a miss, returns a 302, and emits a click event asynchronously.

### Deep dive 1: generating short codes

| Approach | How | Pros | Cons |
|---|---|---|---|
| Hash the URL | Take the first 7 base62 characters of SHA-256(long_url) | No coordination; the same URL gets the same code | Collisions: must check and retry on every write |
| Global counter | DB sequence or Redis INCR, then base62-encode | Unique, short, simple | One contention point; sequential codes are guessable |
| Counter ranges | Each instance leases a block (say 10,000 IDs) from a coordinator | Unique, short, no per-write coordination | Unused IDs wasted on crash (harmless); still sequential |
| Snowflake-style | 41-bit timestamp + 10-bit machine ID + 12-bit sequence | Fully decentralized, time-sortable | 64-bit IDs become ~11 base62 characters; clock skew issues |

**Collisions with hashing are not rare.** By the birthday paradox, with 3.5 trillion possible 7-character codes you'd expect the first collision after only about two million links. So the hashing approach needs a check-then-insert with retry (append a salt and rehash), which adds a read to every write.

**My pick: counter ranges plus scrambling.** The allocator is a single row (`UPDATE id_ranges SET next = next + 10000 RETURNING next`) or a key in etcd. Each shorten instance leases a range and hands out IDs from memory, so the allocator sees one call per 10,000 links. To make codes non-sequential, pass each ID through a reversible permutation of the 7-character space (multiplying by a large constant modulo 62^7, or a small Feistel cipher). The output is still unique, but consecutive IDs produce unrelated-looking codes.

**Custom aliases** use a conditional insert (a unique constraint, or DynamoDB's `attribute_not_exists`), returning 409 if taken. Generated codes use the same conditional insert, so if a custom alias happens to occupy a generated code, the generator just takes the next ID.

**Same long URL twice?** Ask. Usually each creation gets a new code (different owners want separate stats). Per-owner deduplication needs an index on (owner_id, hash of long_url).

### Deep dive 2: the redirect path

**301 or 302?**

| | 301 Moved Permanently | 302 Found (or 307) |
|---|---|---|
| Browser behaviour | Caches the redirect; later clicks skip your server | Asks your server every time |
| Load | Lower | Higher |
| Analytics | Lost for repeat clicks | Complete |
| Change or expire a link | Impossible for browsers that cached it | Immediate |

Since click analytics is a requirement, I'd use **302** and make the server path fast. If analytics weren't required, 301 would cut load considerably.

**Caching**: cache-aside in Redis, `code → long_url`, with a TTL of hours. Link popularity follows a power law, so hit rates are very high. Two extras matter:

- **Negative caching**: cache "not found" for a short TTL, so bots guessing random codes don't reach the database.
- **Hot links**: a viral link makes one Redis key hot. Add a small in-process LRU cache (a few seconds TTL) in each redirect instance.

You can push redirects to the CDN edge (edge functions with a replicated key-value store) for global latency, but then analytics must come from edge logs.

### Deep dive 3: analytics without slowing redirects

The redirect must never wait on analytics. The redirect service appends a click event (code, timestamp, referrer, country from IP, user agent) to a local buffer that ships to Kafka or Kinesis in batches. Consumers aggregate per code per minute and per day into ClickHouse. Delivery is at-least-once, so counts may be slightly high after a consumer retry; that's acceptable for click stats, or you deduplicate by event ID. Unique visitors can be approximated cheaply with HyperLogLog (Redis `PFADD`/`PFCOUNT`, about 12 KB per counter with under 1% error).

### Trade-offs and failure modes

- **Redis down**: 4–20k lookups/s fall on the store. Keep read replicas (or DynamoDB's on-demand capacity) sized for that, plus the in-process cache.
- **Allocator down**: instances keep issuing from their current range; fetch the next range when the current one is 80% used, so a short outage is invisible.
- **Abuse**: rate limit link creation, scan long URLs against a malicious-site list on creation, and allow takedowns (another reason for 302).
- **Expiry**: check `expires_at` on read (lazy) and delete in a background job.
- **Multi-region**: serve redirects from every region with a replicated read store (for example DynamoDB global tables); give each region its own ID ranges so writes never conflict.

:::warning[What interviewers push on]
Hash collisions (and the birthday paradox), what happens to a leased range if an instance crashes, guessable sequential codes, 301 vs 302 and its effect on analytics, a viral link creating a hot key, and the race when two users request the same custom alias. Have a one-sentence answer for each.
:::

## Problem B: distributed rate limiter

::video{id="FU4WlwfS3G0" title="System Design Interview - Rate Limiting (local and distributed) — System Design Interview channel"}

### Requirements

**Functional**
- Limit requests per identity: authenticated user, API key, or IP address for unauthenticated endpoints.
- Different limits per endpoint and per plan (free: 60/min, pro: 1,000/min; login: 5 attempts/min per IP and per account).
- Rejected requests get **429 Too Many Requests** with a `Retry-After` header.
- Rules change without a deploy.

**Non-functional**
- Adds at most 1–2 ms at p99.
- The limiter must not take the API down if it fails.
- Approximately accurate: a small overshoot is fine; a large one isn't.
- Scale: 500k requests/s at peak across the fleet, 10M active keys.

### Estimates

- **Checks**: 500k/s, each one Redis round trip running a short Lua script. Plan conservatively at ~50k scripted operations/s per Redis shard. *So about 10–20 shards in a Redis Cluster, spread by key hash.*
- **Memory**: a token bucket is two numbers per key, about 100–150 bytes with overhead. 10M keys ≈ **1–1.5 GB**. *Tiny.* A sliding-window log storing up to 1,000 timestamps per key would need well over 100 GB (10M × 1,000 × at least 16 bytes), which is why it's rarely used at scale.

### Where the limiter lives

| Placement | Pros | Cons |
|---|---|---|
| Client side | Free | Can't be trusted |
| API gateway or edge | One place, rejects before work is done | Gateway must know identities and rules |
| Middleware in each service | Fine-grained, per-endpoint rules | Every service needs the library |
| Separate limiter service | Language-agnostic | An extra network hop on every request |

I'd put it in the **gateway as middleware**, backed by a shared Redis cluster, with rules cached in gateway memory.

### API and data model

```text
check(identity_key, rule_id, cost=1) → { allowed, remaining, reset_at, retry_after_s }

Redis key:  rl:{rule_id}:{identity}  → hash { tokens, ts }   with a TTL
Rule:       { match: { route: "/v1/search", plan: "free" }, key_by: "api_key",
              algorithm: "token_bucket", capacity: 60, refill_per_sec: 1 }
```

Responses carry `X-RateLimit-Limit`, `X-RateLimit-Remaining` and `X-RateLimit-Reset` (a widespread convention; an IETF draft standardizes them as `RateLimit` headers), and on rejection `Retry-After`.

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

Token bucket is the default: capacity B allows bursts, refill rate r sets the sustained rate, and it needs only two numbers per key. If the product wants smooth limits without bursts, use a **sliding window counter**:

> estimate = current window count + previous window count × (1 − fraction of current window elapsed)

With a limit of 100/min, 30 seconds into the current minute, 80 requests last minute and 50 so far: 50 + 80 × 0.5 = 90, so the request is allowed. It avoids the fixed window's double burst at boundaries with just two counters. See the algorithm table in [building blocks](lesson:sd-building-blocks).

### Deep dive 2: atomicity in Redis

The naive approach reads the count, decides, then writes. Two gateways can both read "1 token left" and both allow, and under load that overshoot grows. The fix is to make read-decide-write one atomic operation inside Redis. Redis executes a Lua script without interleaving other commands, so a script is atomic:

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

Each bucket is a single key, so the script works unchanged on Redis Cluster. The TTL lets idle keys disappear, which keeps memory bounded. For a fixed window, `INCR` alone is atomic, but `INCR` followed by a separate `EXPIRE` is not: a crash between them leaves a key that never expires, so put both in a script.

### Deep dive 3: identities

- **API key**: the main key for paid APIs; limits map to plans.
- **User ID**: for logged-in product traffic; follows the user across devices.
- **IP**: for unauthenticated endpoints such as login and signup. Many users can share one IP (offices, mobile carrier NAT), so keep IP limits generous and combine them with account-level limits. For IPv6, limit by /64 prefix, because one user can hold a whole prefix.
- **Several rules at once**: a login request might need to pass a per-IP rule *and* a per-account rule. Check all and reject if any fails.

### Deep dive 4: multiple regions

One global Redis would add a cross-region round trip (~100 ms or more) to every request, which breaks the latency requirement. Options:

1. **Split the quota per region** (a 1,000/min key gets a share in each region based on traffic). Simple and fast; a user whose traffic is concentrated in one region may be limited early.
2. **Count locally, sync asynchronously**: each region enforces using its own counts plus the other regions' counts from the last sync (every second or so). Overshoot is bounded by the sync interval times the rate.
3. **Home region per key**: route each API key's traffic to one region. Accurate, but costs latency for distant clients.

Most real systems accept approximate global limits with option 1 or 2.

### Trade-offs and failure modes

- **Redis slow or down**: set a tight timeout (a few ms). **Fail open** for normal endpoints, falling back to a local in-memory limiter per gateway (global limit ÷ number of gateways) so backends keep rough protection. **Fail closed** for login, OTP and password reset, where a limiter outage would enable brute force.
- **Hot keys**: one huge customer's key lands on one shard. Use a local token cache: the gateway takes 10 tokens at a time from Redis and spends them locally, trading a little accuracy for far fewer round trips.
- **Rules changes**: version the rules and push them to gateways; log every rejection with the rule ID so support can explain a 429.

:::interview[Explaining fail-open vs fail-closed]
"If Redis becomes unavailable, I don't want the rate limiter to become the outage, so by default the middleware fails open after a 5 ms timeout and switches to a local per-instance limit, roughly the global limit divided by the number of gateways. That keeps approximate protection without a shared store. The exception is authentication endpoints like login and OTP verification: there, failing open would let an attacker brute-force during the outage, so those fail closed and return 503 with Retry-After."
:::

## Variant: token-based rate limiting in an LLM gateway

An LLM gateway sits between your apps and model providers. Request counts are a poor limit here: one request might use 200 tokens and the next 100,000. Providers themselves enforce **requests per minute (RPM)** and **tokens per minute (TPM)** per model and per account, and the business wants **spend budgets** per tenant or team.

### What to limit

| Limit | Key | Why |
|---|---|---|
| RPM | tenant, model | Protects against request floods |
| TPM | tenant, model | The real measure of load and cost |
| Concurrent streams | tenant | Long streams hold capacity even at low RPM |
| Spend per day or month | tenant or team | Hard cost control |
| Upstream RPM and TPM | provider, model, API key | Stay under the provider's own limits |

### The unknown-cost problem

You don't know the output length before calling the model. The standard answer is **reserve, then reconcile**:

1. **Admission**: count input tokens with the model's tokenizer, add `max_tokens` (or a typical output length for this route), and take that many tokens from the tenant's TPM bucket and from the upstream bucket. If either lacks tokens, queue the request (batch traffic) or return 429 (interactive traffic).
2. **Completion**: read the real usage from the provider's response (for streams, from the final usage event) and refund the difference, or charge the overage.
3. **Spend**: convert actual usage to cost with the model's price and add it to the tenant's budget counter; above a threshold, warn, downgrade to a cheaper model, or block.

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

- **Priority**: interactive user requests get first claim on upstream capacity; batch jobs (evals, backfills, embeddings) wait in a queue and drain when there's headroom.
- **Provider 429s**: honour the provider's retry hint, back off with jitter, and route to a fallback deployment or provider when one is saturated or down. This is model routing and fallback, which you should always raise in LLM designs (see [LLM in production](lesson:llm-production)).
- **Return useful headers**: remaining requests and tokens with reset times, similar to what the major providers return, so clients can pace themselves.

:::yourwork[Where this shows up in your projects]
Promitly runs many prompt tests against model APIs, which is exactly where you'd hit provider TPM limits; if you added concurrency caps or backoff there, describe them, and if not, this design is how you'd add them. Relate, the outage notifier you're building, sits on the other side of the same problem: a provider returning 429s or 5xx is one of the signals an outage detector watches. Be precise about which parts exist today and which are planned.
:::

:::warning[What interviewers push on]
The read-then-write race and how Lua fixes it, fail-open versus fail-closed, accuracy across regions, IP limits behind NAT, hot keys, and for LLM gateways, how you limit on tokens when the output length is unknown.
:::

## Check yourself

:::question[Why not just hash the long URL to get a short code?]
Truncating a hash to 7 base62 characters leaves about 3.5 trillion codes, and by the birthday paradox collisions start after roughly two million links. So every write needs a check and a retry with a salt, which adds a database read per write. A counter with leased ranges avoids collisions entirely, and I scramble the IDs so codes aren't sequential.
:::

:::question[301 or 302 for the redirect, and why?]
A 301 is cached by browsers, so repeat clicks never reach my servers: lower load, but I lose analytics and can't change or expire the link. A 302 sends every click through my service, which gives complete analytics and immediate takedowns. Since click stats are a requirement, I'd use 302 and make the redirect path fast with Redis and an in-process cache.
:::

:::question[How do counter ranges work, and what happens if an instance crashes?]
Each shorten instance leases a block of IDs, say 10,000, with one atomic update on an allocator row, then hands them out from memory. If the instance crashes, the rest of its block is simply never used, which is harmless in a space of trillions. Instances fetch the next range before the current one runs out, so a short allocator outage doesn't stop writes.
:::

:::question[How do you keep analytics from slowing down redirects?]
The redirect never waits on analytics. It returns the 302 and appends a click event to a local buffer that ships in batches to Kafka or Kinesis. Consumers aggregate counts per link per minute and day into a columnar store like ClickHouse. Delivery is at-least-once, which can slightly overcount; that's fine for click stats, or I deduplicate by event ID.
:::

:::question[Why does a naive Redis rate limiter overshoot, and how do you fix it?]
If the gateway reads the count, decides, and then writes, two gateways can read the same remaining token and both allow the request. The fix is to make read-decide-write atomic inside Redis with a Lua script, which Redis runs without interleaving other commands. I also use Redis's own clock inside the script so gateways with skewed clocks agree.
:::

:::question[Should a rate limiter fail open or fail closed?]
It depends on the endpoint. For normal API traffic I fail open after a tight timeout, with a local per-instance limit as a fallback, so the limiter never becomes the outage. For login, OTP and password reset I fail closed, because failing open there would allow brute-force attacks during the outage.
:::

:::question[How do you rate limit across multiple regions?]
A single global counter adds a cross-region round trip to every request, so I avoid it. I'd either split each key's quota across regions by traffic share, or count locally and sync counts between regions every second or so, accepting a small overshoot. If exact limits matter more than latency, I'd route each key to a home region.
:::

:::question[How does a token-based rate limiter in an LLM gateway handle unknown output length?]
It reserves at admission: input tokens counted with the tokenizer plus max_tokens, taken from both the tenant's bucket and the upstream provider's bucket. When the response finishes, it reads the actual usage and refunds or charges the difference, and adds the real cost to the tenant's spend budget. Interactive requests get priority; batch jobs queue for headroom.
:::

:::question[Why are IP-based limits tricky?]
Many legitimate users can share one IP behind office networks or mobile carrier NAT, so a strict IP limit blocks real users. Meanwhile an attacker can rotate IPs, and with IPv6 one user can hold a huge range. So I keep IP limits generous, limit IPv6 by /64 prefix, and combine IP limits with per-account limits on sensitive endpoints.
:::

## Say it out loud

1. Run the URL shortener from requirements to deep dives in 20 minutes, with a timer. Did you mention the birthday paradox and the analytics pipeline?
2. Explain, in 90 seconds, why a token bucket in Redis needs a Lua script, then explain fail-open vs fail-closed.
3. Describe the reserve-then-reconcile pattern for an LLM gateway to an imaginary interviewer who asks "but you don't know the output length".
