---
title: System Design Building Blocks
summary: Know the standard components (load balancers, caches, replicas, shards, queues, rate limiters, APIs, real-time transports, object storage, observability) well enough to pick one, justify it, and name how it fails.
week: 11
order: 2
minutes: 32
tags: [system-design, caching, databases, queues, apis, real-time]
---

## How to use this lesson

Every design is assembled from about fifteen building blocks. For each, know **what it does**, **when to reach for it**, and **how it fails**. Interviewers rarely ask "what is a load balancer?"; they ask "why is that there, and what happens when it breaks?"

## DNS and CDNs

**DNS** turns a name into an IP address. Two properties matter. **TTL**: resolvers cache answers that long, so a low TTL (say 60 s) allows fast failover at the cost of more lookups. **Smart routing**: managed DNS (Route 53, Cloudflare) can answer by geography or latency and stop returning an unhealthy region, the simplest multi-region failover.

A **CDN** is a network of edge caches near users, serving static assets and shared API responses per the origin's `Cache-Control` headers. The failure mode is staleness, so use versioned asset names (`app.3f9a1c.js`) or explicit invalidation.

## Load balancers

A load balancer spreads requests across instances, removes unhealthy ones, and gives clients one stable address.

| | L4 (transport) | L7 (application) |
|---|---|---|
| Sees | IP addresses, ports, TCP/UDP | HTTP: paths, headers, cookies |
| Can do | Forward connections, very fast | Path routing (`/api` vs `/static`), TLS termination, header-based routing, retries |
| AWS example | Network Load Balancer | Application Load Balancer |
| Use when | Raw throughput, non-HTTP protocols, long-lived TCP | Most web APIs and microservices |

**Algorithms**: round robin (equal servers), weighted round robin (mixed sizes), least connections (long or uneven requests, like LLM streams), IP hash or consistent hashing (sticky routing for per-user caches), and "power of two choices" (pick two at random, use the less loaded; nearly as good as global least-connections, far cheaper).

**Health checks**: active checks poll `/health`; passive checks eject instances that return errors. Distinguish **liveness** (process up) from **readiness** (able to serve: DB connected, model loaded). **Connection draining** lets in-flight requests finish during deploys.

## Stateless services and horizontal scaling

A service is **stateless** when no user state lives in instance memory: sessions go to Redis or a signed token, files to object storage, data to the database. Then any instance can serve any request, and you scale **horizontally** by adding instances, automatically on CPU, request rate or queue depth. **Vertical** scaling (a bigger machine) is the right first move for databases but has a ceiling. In an interview, say: "the app tier is stateless, so it scales horizontally; the hard scaling problem is the data tier."

## Caching

A cache stores the results of expensive work closer to where they're needed. Caches exist at every layer: browser, CDN, in-process memory, a distributed cache like Redis, and the database's own buffer cache.

::video{id="dGAgxozNWFE" title="Cache Systems Every Developer Should Know — ByteByteGo"}

### Patterns

| Pattern | Read | Write | Good for | Risk |
|---|---|---|---|---|
| Cache-aside (lazy) | App checks cache; on miss reads DB and fills cache | App writes DB, then deletes the cache key | The default for most read-heavy APIs | First read after expiry is slow; stampedes |
| Read-through | Cache library loads from DB on miss | (paired with a write pattern) | Simpler app code | Same as cache-aside |
| Write-through | Reads hit warm cache | Write cache and DB synchronously | Data read soon after write | Slower writes; caches data never read |
| Write-back (write-behind) | Reads hit cache | Write cache; flush to DB later | Very write-heavy counters | Data loss if the cache dies before flush |
| Write-around | Cache-aside reads | Write DB only | Data rarely re-read | Misses right after writes |

```mermaid
sequenceDiagram
  participant App
  participant Cache as Redis
  participant DB as Postgres
  App->>Cache: GET user:42
  Cache-->>App: miss
  App->>DB: SELECT by id 42
  DB-->>App: row
  App->>Cache: SET user:42 with TTL 10 min
  Note over App,DB: On update, write the DB first, then DELETE user:42
```

### TTLs and invalidation

Every cache entry should have a **TTL**, even if you also invalidate explicitly: it bounds how stale data can get when invalidation fails. Add **jitter** (TTL ± 10%) so keys written together don't all expire together.

For invalidation, **delete the key on write rather than updating it**. If two writers race to update the cache, the older value can win and stay there; a delete forces the next reader to load fresh data. For lists or derived data, **versioned keys** (`feed:v17:user:42`) let you bump a version instead of finding every key.

### Stampedes and hot keys

A **cache stampede** (thundering herd) happens when a popular key expires and thousands of requests miss at once and hammer the database. Fixes: **request coalescing** (only one request recomputes; others wait for it, sometimes called single-flight), a short **lock** in Redis around recomputation, **stale-while-revalidate** (serve the old value while one request refreshes), and **early probabilistic refresh** before expiry.

A **hot key** is one key read so often that a single Redis node saturates. Fixes: a small in-process cache in front of Redis (even 1–5 seconds helps enormously), or replicate the key under several names and read a random one.

### Redis in one paragraph

Redis is an in-memory store with rich types: strings, hashes, sets, sorted sets (leaderboards, sliding-window limits), streams and pub/sub. Commands execute one at a time, so each command and each Lua script is atomic, which makes it the standard home for counters and rate limiters. It can persist and replicate, but treat it as a cache unless you've deliberately configured it as a store. Redis Cluster spreads 16,384 hash slots across nodes.

## Databases at scale

Scale a relational database in this order, and say the order out loud: **indexes and query fixes → connection pooling → vertical scaling → caching → read replicas → partitioning → sharding**. Each step adds complexity, so only take it when the numbers say so.

**Connection pooling.** Each Postgres connection is a server process, so a database handles hundreds of connections, not tens of thousands. Serverless functions that each open one can exhaust it in a spike; a pooler (PgBouncer, or RDS Proxy on AWS) multiplexes many clients over few connections.

**Read replicas.** The primary streams changes to replicas that serve reads. With asynchronous replication there is **replication lag**: usually milliseconds, seconds under load. The classic bug: a user edits their profile, refreshes, and sees the old value. Fixes: read a user's own data from the primary briefly after they write, or only read from a replica that has caught up to their write's log position.

**Partitioning vs sharding.** Partitioning splits a table inside one database (`messages` by month), keeping indexes small and making old data cheap to drop. Sharding splits data across *separate servers*. It raises the write ceiling but costs you cross-shard joins, cross-shard transactions and easy schema changes.

| Sharding strategy | How it works | Strength | Weakness |
|---|---|---|---|
| Range | Key ranges per shard (A–F, or by date) | Efficient range scans | Hot spots (all new writes hit the latest range) |
| Hash | hash(key) picks the shard | Even spread | Range queries hit every shard |
| Directory | A lookup table maps key to shard | Move individual tenants freely | The directory is a critical dependency |
| Geographic | By user region | Latency, data residency | Users who move or interact across regions |

**Choosing a shard key** is the real decision. You want high cardinality, even load, and the property that most queries touch one shard. For a chat app, `conversation_id` is good: messages are read per conversation. `user_id` is common for user-centric apps; `tenant_id` for B2B SaaS.

**Hot keys** (a celebrity, a huge tenant) break even distribution. Give whale tenants their own shard, spread a hot key's writes over sub-keys (`post:9:likes#0` … `#9`) and sum on read, or cache aggressively.

**Consistent hashing.** With `hash(key) mod N`, adding one server remaps almost every key, a disaster for caches. Consistent hashing puts servers and keys on a ring; each key belongs to the next server clockwise, so adding or removing a server moves only about 1/N of the keys. **Virtual nodes** (each server at many ring points) even out the load. Distributed caches, Cassandra and DynamoDB-style systems use it.

::video{id="UF9Iqmg94tk" title="Consistent Hashing | Algorithms You Should Know #1 — ByteByteGo"}

## SQL vs NoSQL

| Store | Model | Pick it when | Avoid when |
|---|---|---|---|
| Postgres / MySQL | Relational, ACID | Default choice: relationships, transactions, ad hoc queries | Massive write volume beyond one primary with no clean shard key |
| DynamoDB | Key-value / wide-column, managed | Known access patterns at any scale with predictable latency | Ad hoc queries, many-way joins |
| MongoDB | Documents | Nested, variable-shape records read as a whole | Heavy cross-document transactions |
| Cassandra | Wide-column, leaderless | Very high write throughput, time-series, multi-region | Strong consistency or flexible queries |
| Redis | In-memory structures | Caches, counters, rate limits, presence, queues | Primary durable store (usually) |
| OpenSearch / Elasticsearch | Inverted index | Full-text and log search, BM25 | Source of truth |
| Vector DB / pgvector | ANN indexes | Embedding similarity search | Everything else |

The interview rule: **start with Postgres and name the access pattern that would make you leave it**. NoSQL stores make you design tables around queries in advance; see [NoSQL modeling](lesson:db-modeling-nosql) and, for transaction guarantees, [transactions and isolation](lesson:db-transactions-isolation).

## Message queues and streams

Queues decouple producers from consumers: the API accepts work quickly and workers process it at their own pace, which absorbs spikes and lets each side scale and fail independently.

| | Queue (SQS, RabbitMQ) | Log / stream (Kafka, Kinesis) |
|---|---|---|
| Model | A message is deleted once processed | An append-only log; messages kept for a retention period regardless of reads |
| Consumers | Competing consumers share the work | Each consumer group reads every message; partitions split work inside a group |
| Ordering | SQS standard: best effort. SQS FIFO: per message group | Per partition, so choose the partition key (e.g. user_id) |
| Replay | No | Yes: reset the group's offset |
| Parallelism | Add consumers freely | Capped by partition count in each group |
| Typical use | Background jobs, task distribution | Event streams with several independent consumers, CDC, analytics |

```mermaid
flowchart LR
  P["Producers"] --> T0["Partition 0"]
  P --> T1["Partition 1"]
  P --> T2["Partition 2"]
  subgraph G1["Consumer group: indexer"]
    I1["Indexer 1"]
    I2["Indexer 2"]
  end
  subgraph G2["Consumer group: analytics"]
    A1["Analytics 1"]
  end
  T0 --> I1
  T1 --> I2
  T2 --> I2
  T0 --> A1
  T1 --> A1
  T2 --> A1
```

The mental model: **a queue is a to-do list; a log is a newspaper**. A to-do item is done once and crossed off; a newspaper is read by many subscribers at their own pace, and old issues stay on the shelf.

**SQS mechanics.** A received message becomes invisible for the **visibility timeout**. If the consumer deletes it, it's done; if the consumer crashes, it reappears for someone else. Set the timeout above your worst-case processing time, or extend it while working.

**Delivery guarantees.** At-most-once loses messages; at-least-once duplicates them; exactly-once end-to-end doesn't exist across external side effects. Real systems use **at-least-once delivery plus idempotent consumers**: record processed message IDs in a table with a unique constraint, use upserts and conditional writes, or derive the output key from the input so a rerun overwrites rather than duplicates.

**Dead-letter queues (DLQs).** After N failed attempts (SQS's `maxReceiveCount`), move the message to a DLQ so one poison message doesn't block or burn the system. Alarm on DLQ depth, inspect, fix, and **redrive** the messages back.

::video{id="DU8o-OTeoCc" title="Kafka System Design Deep Dive w/ a Ex-Meta Staff Engineer — Hello Interview"}

## Async workers and backpressure

**Backpressure** lets a slow downstream slow its upstream instead of drowning. Without it, a spike becomes timeouts everywhere.

- **Watch queue depth and oldest-message age**; autoscale workers on them.
- **Cap concurrency** so workers can't exceed the database's or a model provider's limits (on Lambda, reserved concurrency).
- **Shed load** at the edge with 429 or 503 plus `Retry-After`.
- **Retry with exponential backoff and jitter** so retries don't synchronize into a new spike.
- **Circuit breakers**: after repeated failures, stop calling a dependency for a cool-down and fail fast or fall back.

## Rate limiting

Rate limiters protect services from abuse and overload, and enforce plans and fairness.

| Algorithm | Idea | Bursts | Memory | Notes |
|---|---|---|---|---|
| Token bucket | Bucket of B tokens refills at r per second; each request takes one | Allows bursts up to B | Two numbers per key | The usual default (AWS, Stripe-style APIs) |
| Leaky bucket | Requests drain at a fixed rate from a queue | Smooths output | Queue per key | Good for protecting a fixed-rate downstream |
| Fixed window | Count per minute bucket | Up to 2x at window edges | One counter | Simplest; edge burst problem |
| Sliding window log | Store every timestamp | Exact | One entry per request | Accurate but memory-heavy |
| Sliding window counter | Weighted mix of current and previous window counts | Approximately smooth | Two counters | Good accuracy-to-cost balance |

The full distributed design, including Redis atomicity and a token-based limiter for LLM gateways, is in [classic problems 1](lesson:sd-classic-problems-1).

## CAP and PACELC in practical terms

**CAP**: when a network partition splits your nodes, each side either **refuses or delays requests** (consistency: nobody reads stale data) or **keeps answering** (availability: answers may be stale). Partitions happen, so "CA" isn't a real option; the question is what you do *during* one.

**PACELC** adds the everyday case: if Partitioned, **A** or **C**; **E**lse, **L**atency or **C**onsistency, because waiting for replicas costs latency even without failures. DynamoDB and Cassandra default to the latency side (a strongly consistent DynamoDB read is optional and costs twice as much). A Postgres primary with synchronous replicas sits on the consistency side.

Choose per feature, not per system. Payments, inventory and permissions want consistency. Like counts, view counts and presence want availability and low latency.

## Consistency models

| Model | Guarantee | Typical implementation |
|---|---|---|
| Strong (linearizable) | Every read sees the latest committed write | Reads from the primary; consensus (Raft, Paxos) |
| Read-your-writes | A user always sees their own writes | Read own data from primary after writing, or track write position |
| Monotonic reads | A user never sees data go backwards | Pin each user to one replica |
| Causal | If B depends on A, everyone sees A before B | Version vectors; a reply never appears before its message |
| Eventual | Replicas converge once writes stop | Async replicas, DNS, caches with TTLs |

:::interview[Choosing consistency per feature]
"I'll split this by feature. Order placement and payment go to the primary with a transaction, because double-charging or overselling is unacceptable. The order history page reads from replicas, which may lag by a second; to avoid confusing the user right after checkout, I'll read their own recent orders from the primary for a short window. Product view counts are eventually consistent and batched through a queue, since being off by a few for a few seconds doesn't matter."
:::

## API design

**REST basics**: nouns for resources (`/v1/documents/{id}`), verbs for actions, correct status codes (201 created, 202 accepted for async work, 400, 401, 403, 404, 409 conflict, 429 rate limited). Internal calls often use gRPC (typed, binary, streaming).

**Pagination.**

| | Offset (`?page=500&limit=20`) | Cursor / keyset (`?cursor=…&limit=20`) |
|---|---|---|
| Query | `LIMIT 20 OFFSET 10000` | `WHERE (created_at, id) < (:ts, :id) ORDER BY created_at DESC, id DESC LIMIT 20` |
| Deep pages | Slow: scans and discards skipped rows | Fast: an index seek every time |
| Concurrent inserts | Items skipped or duplicated | Stable |
| Jump to page N | Yes | No |
| Use for | Small admin tables | Feeds, messages, any large or live list |

Return the cursor as an opaque, encoded string so clients can't depend on its contents.

**Idempotency keys.** Networks fail after the server has acted but before the client hears back, so clients retry. For any non-idempotent operation (payments, sending a message, starting a job), the client sends an `Idempotency-Key` header with a unique value per logical operation. The server stores the key with the request hash and the response for about 24 hours. A retry with the same key returns the stored response without acting again; the same key with a different body is rejected; a retry while the first is still running gets a 409 or waits.

**Versioning.** Put the major version in the path (`/v1/`); only additive changes (new optional fields, new endpoints) ship without a bump.

**Webhooks** push events to a customer's URL. Sign each payload with an HMAC over timestamp and body; receivers verify it and reject old timestamps to stop replays. Retry with backoff over hours, include an event ID for deduplication, and don't promise ordering. Receivers should return 2xx immediately and process asynchronously.

## Real-time communication

| Technique | Direction | How | Best for | Watch out for |
|---|---|---|---|---|
| Short polling | Client pulls | Repeated HTTP requests | Rarely changing data | Wasted requests; delay equals the interval |
| Long polling | Client pulls, server waits | Server holds the request until data arrives or timeout | Fallback when nothing else works | Reconnect overhead per message |
| SSE | Server to client | One long HTTP response, `text/event-stream` | LLM token streaming, live status, notifications | One direction only; client sends via normal requests |
| WebSockets | Both ways | HTTP upgrade to a persistent TCP connection | Chat, collaboration, live dashboards with input | Stateful connections complicate load balancing and deploys |
| WebRTC | Both ways, peer or via a media server | UDP media (SRTP), NAT traversal with ICE/STUN/TURN | Voice and video with sub-second latency | Complex; needs signalling and TURN servers |

The major LLM providers stream tokens over SSE, and it's usually right for streaming an answer to a browser. WebSockets fit when the client also sends continuously (chat, typing indicators). For audio, TCP retransmissions add delay on packet loss, so WebRTC uses UDP and tolerates loss.

Beyond two participants, WebRTC usually goes through an **SFU** (selective forwarding unit), a server that forwards each participant's media to the others without decoding it. **LiveKit is an open-source WebRTC SFU**: clients signal over a WebSocket, send media over WebRTC, and an AI agent joins a room as another participant.

:::yourwork[Real-time in your own stack]
The Tern interview platform sits on LiveKit, so you can speak from experience about why voice needs WebRTC rather than WebSockets (UDP, loss tolerance, jitter buffers) and how an agent joins a room as a participant. If your MeitY RAG or Friday streamed tokens to the browser, be ready to say whether it used SSE or WebSockets and why. Check the code before you claim either.
:::

## Object storage and presigned URLs

Object storage (S3, GCS, Azure Blob) stores immutable objects by key. It's cheap, effectively unlimited, designed for eleven nines of durability, and S3 now gives strong read-after-write consistency. It's not a file system: no in-place partial updates, and listing is slow at scale.

**Presigned URLs** are short-lived signed URLs your API generates so clients upload or download directly, and large files never pass through your servers. Constrain them: expiry in minutes, a key your server chose, the content type. Use **multipart upload** for large files (parallel, resumable), **lifecycle rules** to tier or delete old objects, and **event notifications** to trigger processing.

:::warning[Trusting the upload]
A presigned upload means the client sent bytes you haven't checked. Validate after upload: file size, real type from the file's magic bytes (not the extension), malware scanning, and only then move the object from a quarantine prefix to the trusted one.
:::

## Observability

**Metrics** are cheap numeric time series. For services track **RED** (rate, errors, duration as p50/p95/p99); for resources, **USE** (utilization, saturation, errors). **Logs** are structured JSON events carrying a request or trace ID. **Traces** record a request as a tree of timed spans across services (OpenTelemetry is the standard) and answer "where did the 3 seconds go?"

**SLI, SLO, SLA.** An SLI is a measurement ("share of requests served under 300 ms without error"). An SLO is the internal target ("99.9% over 30 days"). An SLA is the contractual promise, set looser. The gap to 100% is the **error budget**: 99.9% over 30 days allows about 43 minutes of failure; when it's spent, reliability work comes first. Alert on symptoms that burn the budget, not every CPU spike.

For LLM systems, add tokens and cost per request, time to first token, cache hit rate, guardrail triggers and online eval scores. See [LLM safety and observability](lesson:llm-safety-observability).

:::warning[Averages hide pain]
A 200 ms average can hide a 4-second p99. Quote percentiles; a page making 10 backend calls feels each one's tail.
:::

## Check yourself

:::question[When would you use an L4 load balancer instead of an L7 one?]
L4 forwards TCP or UDP connections without looking inside, so it's faster and works for non-HTTP protocols and long-lived connections. L7 understands HTTP, so it can route by path or header, terminate TLS, and retry. For a normal web API I'd use L7; for raw throughput, UDP, or non-HTTP traffic, L4.
:::

:::question[Explain cache-aside and why you delete the key on write rather than update it.]
In cache-aside the app reads the cache, and on a miss reads the database and fills the cache with a TTL. On a write it updates the database, then deletes the cache key. Deleting avoids a race where two concurrent writers update the cache in the wrong order and leave a stale value there indefinitely; after a delete, the next read loads fresh data.
:::

:::question[What is a cache stampede and how do you prevent it?]
When a hot key expires, many requests miss at the same moment and all hit the database. I'd prevent it with request coalescing so only one request recomputes, a short lock around recomputation, serving stale data while one request refreshes, and jittered TTLs so keys don't expire together.
:::

:::question[What is replication lag and how do you give users read-your-writes consistency?]
With asynchronous replication, replicas apply the primary's changes slightly later, so a read can return old data. For read-your-writes, I route a user's reads of their own data to the primary for a short window after they write, or I track the log position of their write and only read from a replica that has caught up.
:::

:::question[Why consistent hashing instead of hash mod N?]
With mod N, changing the number of servers remaps almost every key, which empties caches and forces massive data movement. With consistent hashing, keys and servers sit on a ring, and adding or removing a server only moves about 1/N of the keys. Virtual nodes spread the load evenly.
:::

:::question[What's the difference between SQS and Kafka?]
SQS is a queue: each message is processed by one consumer and deleted, which is ideal for background jobs. Kafka is a log: messages are retained, every consumer group reads all of them independently, and ordering holds within a partition. I'd use Kafka when several systems need the same event stream or I need replay; SQS for simple task distribution.
:::

:::question[How do you get effectively-once processing with an at-least-once queue?]
I make consumers idempotent. Each message carries an ID; the consumer records processed IDs with a unique constraint in the same transaction as its write, or uses upserts and deterministic output keys so reprocessing overwrites instead of duplicating. Messages that keep failing go to a dead-letter queue after a few attempts.
:::

:::question[Why is cursor pagination better than offset for a feed?]
Offset pagination scans and discards every skipped row, so deep pages get slow, and inserts while paging cause skipped or duplicated items. Cursor pagination filters on the last seen sort key, which is an index seek every time and stays stable under inserts. The cost is that you can't jump to an arbitrary page number.
:::

:::question[How do idempotency keys work?]
The client generates a unique key per logical operation and sends it as a header. The server stores the key with a hash of the request and the response. A retry with the same key gets the stored response without repeating the action; the same key with a different body is rejected, and a concurrent duplicate gets a conflict.
:::

:::question[SSE, WebSockets or WebRTC: which would you use for streaming LLM tokens, chat, and a voice agent?]
SSE for LLM tokens: it's one-way server-to-client over plain HTTP, and it's what the providers use. WebSockets for chat, because both sides send continuously. WebRTC for voice, because it runs media over UDP and tolerates packet loss with low latency; with more than two participants or an AI agent, it goes through an SFU like LiveKit.
:::

## Say it out loud

1. In two minutes, walk through how you'd scale a Postgres-backed API from 100 to 50,000 requests per second, naming each step in order and the number that triggers it.
2. Explain "a queue is a to-do list, a log is a newspaper" and give one system where you'd need each.
3. Explain CAP and PACELC using a payments feature and a like counter as the two examples.
