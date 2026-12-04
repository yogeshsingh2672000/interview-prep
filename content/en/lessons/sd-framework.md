---
title: The System Design Interview Framework
summary: Run any 45-minute system design round with a fixed 7-step structure, back-of-envelope numbers (including LLM tokens and cost), clean diagrams, and the signals interviewers actually grade.
week: 11
order: 1
minutes: 28
tags: [system-design, interviews, estimation, framework]
---

## Why a framework fixes rambling

A system design round is not a test of whether you produce the "right" diagram. There is no right diagram. The interviewer is watching *how you think*: do you find out what matters before building, do you use numbers to make decisions, do you know where systems break, and can you explain a trade-off in one sentence?

Rambling happens when you don't know what comes next, so you fill the silence with whatever component you're thinking about. A fixed framework removes that problem. You always know the next step, the interviewer can follow your progress, and if you get pulled into a tangent you know exactly where to return.

The framework below has seven steps. Say each step's name out loud as you enter it ("OK, let me move to the API"). That one habit makes you sound organized even when you're unsure of the content.

::video{id="i7twT3x5yv8" title="System Design Interview: A Step-By-Step Guide — ByteByteGo"}

## The 7 steps at a glance

| # | Step | Time (45-min round) | What you produce |
|---|---|---|---|
| 1 | Requirements | 0–5 min | 3–5 functional requirements, 3–5 non-functional ones, explicit out-of-scope list |
| 2 | Estimates | 5–8 min | QPS (avg and peak), storage, bandwidth; for LLM systems: tokens/day, cost/day |
| 3 | API | 8–11 min | 3–6 endpoints or interfaces with key parameters |
| 4 | Data model | 11–14 min | Main entities, key fields, primary keys, SQL vs NoSQL with a reason |
| 5 | High-level design | 14–24 min | Boxes and arrows for the happy path, end to end |
| 6 | Deep dives | 24–38 min | The 2–3 hardest parts, in depth |
| 7 | Trade-offs and failure modes | 38–45 min | What breaks at 10x, what you'd monitor, what you'd change |

The timings are a budget, not a law. If the interviewer wants to skip estimates, skip them. If they dive into one component at minute 12, follow them. But keep a mental clock: the most common fatal mistake is spending 25 minutes on requirements and API and never reaching the deep dives, which is where seniority is judged.

## Step 1: Requirements

You are scoping. Every problem as stated ("design a chat app") is too big for 45 minutes, so you agree with the interviewer on a smaller problem that you can design well.

### Functional requirements

These are the things users can do. Phrase them as "users can…" statements and keep only the core ones:

- Users can send a message to another user or a group.
- Users can see message history when they open a conversation.
- Users see whether a contact is online.

Then say what you're leaving out: "I'll put end-to-end encryption, media messages and search out of scope unless you want them." This shows judgment and protects your time.

### Non-functional requirements

These are qualities of the system. The useful ones are:

- **Scale**: daily active users, requests per second, data volume, growth.
- **Latency**: what the user feels (p50 and p99), and where it matters most.
- **Availability**: how bad downtime is. 99.9% allows about 43 minutes of downtime a month; 99.99% allows about 4.3 minutes.
- **Consistency**: can a reader see slightly stale data? For a like count, yes; for a bank balance, no.
- **Durability**: can we ever lose data? Usually no for user content; often yes for analytics events.
- **Cost**: usually implicit, but for LLM systems it's a first-class requirement.
- **Security and compliance**: multi-tenancy, PII, data residency, audit trails.

### The question bank

Ask from this list, out loud, and write the answers on the whiteboard.

| Area | Questions |
|---|---|
| Users | Who are the users? Consumers, internal staff, other services? |
| Core flows | What are the two or three things users must be able to do? |
| Scale | Roughly how many daily active users? How many actions per user per day? |
| Read/write mix | Is this read-heavy or write-heavy? |
| Latency | What response time does the user expect? Is it interactive or batch? |
| Consistency | Is it OK if someone sees data a few seconds late? |
| Data | How big is one item? How long do we keep it? |
| Geography | One region or global users? |
| Clients | Web, mobile, API consumers? |
| LLM systems | What quality bar? What's the cost ceiling per request or per user? Any data that can't leave a region or go to a third-party model? |

If the interviewer says "you decide", pick reasonable numbers and say them: "I'll assume 10 million DAU and a 100:1 read-to-write ratio." Making an explicit assumption is always better than waiting.

:::interview[Opening a round]
"Before I draw anything, I'd like to take about five minutes to pin down what we're building. First, who uses this and what are the two or three core things they need to do? Second, scale: roughly how many daily users, and is it read-heavy or write-heavy? Third, what latency does the user expect on the main path, and is it acceptable for data to be a few seconds stale? I'll write the answers here on the side, and I'll list what I'm leaving out of scope so we can revisit it if there's time."
:::

## Step 2: Back-of-envelope estimates

Estimates exist to make decisions, not to show off arithmetic. Each number you compute should end with a "so what": "so a single Postgres primary can handle the writes", or "so the vectors won't fit in one machine's memory".

Round aggressively. Being within a factor of 2–3 is fine. Use powers of 10.

### Numbers to know

| Quantity | Value | Use |
|---|---|---|
| Seconds per day | 86,400 ≈ 10^5 | QPS from daily volume |
| Seconds per month | ≈ 2.6 million | Monthly volumes |
| 1 million per day | ≈ 12 per second | Quick conversion |
| 1 billion per day | ≈ 12,000 per second | Quick conversion |
| KB, MB, GB, TB, PB | 10^3, 10^6, 10^9, 10^12, 10^15 bytes | Storage |
| int64, timestamp | 8 bytes | Row sizing |
| UUID | 16 bytes binary, 36 as text | Row sizing |
| One 1,536-dim float32 embedding | 1,536 × 4 = ~6 KB | Vector storage |
| One English token | ~4 characters, ~0.75 words | LLM sizing |
| One page of text | ~500 words ≈ 650–700 tokens | Document sizing |

Latency orders of magnitude, which help you reason about where time goes:

| Operation | Rough time |
|---|---|
| Main memory read | ~100 ns |
| SSD random read | ~0.1 ms |
| Round trip inside one data centre | ~0.5 ms |
| Redis GET over the network | ~0.5–1 ms |
| Indexed database lookup | ~1–10 ms |
| Cross-continent round trip | ~100–200 ms |
| LLM time to first token | ~0.2–1 s |
| LLM generation speed | tens to ~100+ tokens/s per stream |

Planning capacities (orders of magnitude, not benchmarks): one stateless app server handles roughly 1k–5k simple requests per second; one well-sized Postgres primary handles thousands of writes and tens of thousands of indexed reads per second; one Redis node handles around 100k operations per second; one WebSocket gateway holds tens of thousands of open connections.

::video{id="UC5xf8FbdJc" title="Back-Of-The-Envelope Estimation / Capacity Planning — ByteByteGo"}

### The four core formulas

1. **QPS** = DAU × actions per user per day ÷ 86,400. **Peak QPS** = 2–3× average (more for spiky products like ticket sales).
2. **Storage** = new items per day × size per item × retention days (× replication factor if you want to be thorough).
3. **Bandwidth** = QPS × response size.
4. **Concurrency** (Little's law) = arrival rate × time each request spends in the system. This one is underused and very powerful: it tells you how many open connections, streams or workers you need.

### LLM-specific estimates

For any system that calls a model, add three more numbers:

- **Tokens per day** = requests per day × (input tokens + output tokens). Break input into system prompt, history, retrieved context and tool definitions, because each can be optimized separately.
- **Cost per day** = input tokens × input price + output tokens × output price. Output tokens usually cost several times more than input tokens.
- **Rate limits and capacity**: providers enforce requests per minute (RPM) and tokens per minute (TPM). Self-hosted models are limited by GPU throughput, measured in tokens per second across a batch. Either way, compute your peak tokens per minute and compare.

:::example[Worked example: an AI study assistant]
**Assumptions** (say them out loud): 1M DAU, 5 assistant requests per user per day. Each request has 1,500 input tokens (500 system prompt, 500 history, 500 retrieved notes) and 300 output tokens.

**QPS**: 1M × 5 = 5M requests/day ÷ 10^5 ≈ 50 QPS average (58 exactly). Peak at 3× ≈ 175 QPS. *So the web tier is trivial; a handful of instances.*

**Tokens/day**: 5M × 1,500 = 7.5B input tokens; 5M × 300 = 1.5B output tokens.

**Cost/day** with two illustrative price points (check real prices on the day):
- Small model at $0.15 per 1M input and $0.60 per 1M output: 7,500 × $0.15 + 1,500 × $0.60 ≈ $1,125 + $900 ≈ **$2k/day (~$60k/month)**.
- Frontier model at $3 per 1M input and $15 per 1M output: 7,500 × $3 + 1,500 × $15 = $22,500 + $22,500 = **$45k/day (~$1.35M/month)**.

*So model choice is a 20x cost lever, and model routing, prompt caching and context trimming are core design features, not optimizations for later.*

**Rate limits**: peak 175 req/s × 1,800 tokens ≈ 315k tokens/s ≈ 19M tokens per minute. *So we need high-tier or provisioned quotas, and a fallback provider or region.*

**Concurrency**: 300 output tokens at ~75 tokens/s ≈ 4 s per streamed response. Little's law: 175 req/s × 4 s ≈ 700 concurrent streams at peak. *So the streaming layer must hold ~1k open connections comfortably.*

**Storage**: 5M requests × 2 messages × ~2 KB ≈ 20 GB/day ≈ 7 TB/year. *So Postgres with time-based partitioning is fine for a year or two; archive older conversations to object storage.*

**Bandwidth**: 175 × ~2 KB ≈ 350 KB/s. *Not a concern; tokens and cost are the real constraints.*
:::

If the team self-hosts instead, convert the same numbers into GPU terms: 1.5B output tokens/day ÷ 86,400 ≈ 17k output tokens/s on average, perhaps 50k at peak. Divide by the measured throughput of one GPU serving your model (which depends on model size, batch size and hardware) to get a GPU count. You don't need to know that per-GPU number by heart; you need to know it's the number to measure.

## Step 3: API

Write 3–6 endpoints that cover the functional requirements. Use REST unless there's a reason not to; mention streaming (SSE or WebSockets) and webhooks where they fit.

```text
POST /v1/conversations/{id}/messages      body: { text, client_msg_id }   → 202 { message_id }
GET  /v1/conversations/{id}/messages?cursor=...&limit=50                  → { items, next_cursor }
GET  /v1/conversations/{id}/stream        (SSE: tokens as they are generated)
```

Things worth saying while you write: authentication (the user comes from the token, never from the request body), cursor pagination for lists, an idempotency key on anything a client might retry, and versioning in the path. The [building blocks lesson](lesson:sd-building-blocks) covers each of these.

## Step 4: Data model

List the main entities, their key fields and the primary key. Then pick a store and give the reason in one sentence, tied to the access pattern.

```text
users(id PK, email, created_at)
conversations(id PK, user_id, title, created_at)          index: (user_id, created_at DESC)
messages(conversation_id, seq, role, text, created_at)    PK: (conversation_id, seq)
```

"I'll use Postgres: the data is relational, volume is a few TB a year, and I want transactions when I create a conversation and its first message together. If writes grew past what one primary can take, messages partition cleanly by conversation_id, which is also how they're read." The access pattern justifies the store. "NoSQL because it scales" is not a reason. See [NoSQL modeling](lesson:db-modeling-nosql) for the access-pattern-first approach.

## Step 5: High-level design

Now draw. Cover the happy path end to end before adding anything clever: a request comes in, gets processed, data is stored, a response goes out.

### How to draw so the interviewer can follow

- **Flow left to right**: clients on the left, edge (DNS, CDN, load balancer) next, services in the middle, data stores on the right.
- **Boxes are services; cylinders are data stores.** Queues get their own shape or label.
- **Label arrows** with what moves and how: "HTTPS", "enqueue job", "SSE tokens", "CDC events".
- **Solid arrows for synchronous calls, dashed for asynchronous** (queues, replication, events).
- **Number the steps of the main flow** (1, 2, 3…) and walk through them out loud.
- **Separate the write path from the read path** when they differ a lot, which is common (URL shortener, feeds, RAG).
- Don't draw what you can't justify. Every box should answer the question "why is this here?"

Here is a generic web architecture that is a sensible starting skeleton for most problems:

```mermaid
flowchart LR
  U["Client (web or mobile)"] --> DNS["DNS"]
  U --> CDN["CDN (static assets)"]
  U --> LB["Load balancer (L7)"]
  LB --> API1["API service (stateless)"]
  LB --> API2["API service (stateless)"]
  API1 --> C[("Redis cache")]
  API2 --> C
  API1 --> DB[("Postgres primary")]
  API2 --> RR[("Read replica")]
  DB -.->|replication| RR
  API1 -.->|enqueue job| Q["Queue (SQS or Kafka)"]
  Q --> W["Async workers"]
  W --> S3[("Object storage")]
  W --> DB
```

Walk it: "The client resolves DNS and loads static assets from the CDN. API calls hit an L7 load balancer, which spreads them over stateless API instances. Reads check Redis first and fall back to a read replica; writes go to the primary. Anything slow, like sending email or processing a file, is put on a queue and handled by workers, which write results to object storage and the database."

## Step 6: Deep dives

This is where seniority is decided. Pick the 2–3 hardest parts of *this* problem; don't deep dive the load balancer in a chat design. Good candidates:

- The part that dominates at scale (the redirect path in a URL shortener, the fan-out in notifications).
- The part with a correctness risk (ordering in chat, double-charging in payments, ACL leaks in RAG).
- The part the interviewer hinted at. If they asked "what happens if a worker dies?", that's your deep dive.

Structure each deep dive the same way: state the problem, give two or three options, compare them on the requirements you wrote in step 1, pick one, and say what you give up. Say "Option A… Option B… Given our requirement of X, I'd pick B, accepting Y."

## Step 7: Trade-offs and failure modes

Close by attacking your own design. Interviewers trust candidates who find their own weak spots.

- **What breaks first at 10x?** Usually the database primary, a hot key, a third-party rate limit, or cost.
- **What fails, and what happens then?** For each dependency: if it's slow or down, do we degrade, retry, queue or fail?
- **What would you monitor?** The user-facing SLIs (latency, error rate), queue depth and age, cache hit rate, replication lag; for LLM systems, tokens and cost per request, time to first token and eval scores.
- **What would you do differently** with more time or a different constraint?

:::interview[Stating a trade-off]
"I'm choosing asynchronous replication to read replicas, which means a user might not see their own write for up to a second or so. To handle that, I'll read from the primary for that user's own data for a few seconds after a write. The alternative, synchronous replication, gives stronger consistency but adds latency to every write and hurts availability if a replica is slow. For this product, read-your-writes for the author is enough, so I'll take the cheaper option."
:::

## Driving the conversation

The best candidates run the round like a meeting they're chairing:

- **Signpost.** "That's requirements done; moving to estimates." "I'll come back to the cache in the deep dive."
- **Check in at transitions, not constantly.** "Does this high-level design look reasonable before I go deeper on the ordering problem?" Once per step is plenty.
- **Take hints.** When the interviewer asks a question, it is almost always a signal about what they want to grade. Answer it, then decide whether it becomes a deep dive.
- **Think out loud, but in sentences.** Silence for 30 seconds is fine if you say "let me think about the write path for a moment." Silence with no warning feels like stalling.
- **Park tangents.** Write "TODO: hot keys" in a corner of the board and keep going. Return to it in step 7.
- **Watch the clock.** At minute 24, you should be finishing the high-level design. If not, say "I'll simplify this part so we have time for the hard parts."

::video{id="bUHFg8CZFws" title="System Design Interview – Step By Step Guide — System Design Interview channel"}

## When you don't know something

You will be asked about something you've never used. That's normal and survivable. What fails is bluffing (interviewers probe until the bluff collapses) or freezing.

Use this pattern:

1. **Say what you do know.** "I haven't operated Cassandra myself, but I know it's a wide-column store with tunable consistency, optimized for heavy writes."
2. **Reason from first principles.** "If writes go to several replicas and we need a read to see the latest write, the read and write quorums need to overlap, so R + W > N."
3. **State the assumption and move on.** "I'll assume it handles our 20k writes per second with a few nodes; in real life I'd verify that with a load test."

"I don't know the exact number, but here's how I'd find out" is a strong answer. It shows the behaviour they want from a colleague.

## What interviewers grade

Most companies grade four areas, with the bar rising by level.

| Area | Mid-level | Senior | Staff |
|---|---|---|---|
| Problem navigation | Scopes with some help; covers the main flow | Scopes alone; prioritizes what matters; manages time | Reframes the problem around the business goal; spots hidden requirements |
| Solution design | A working design for the happy path | Sound, justified choices that meet the scale | Compares viable designs; describes how it evolves over time |
| Technical depth | Knows the standard components | Goes deep on 2–3 areas unprompted, with numbers | Deep wherever probed; knows failure modes from experience |
| Communication | Clear when asked | Drives the round; explains trade-offs crisply | Drives, adapts to the interviewer, makes the room smarter |

For AI Engineer roles, add a fifth area that you can win on: **LLM judgment**. Do you raise token cost, latency budgets (time to first token), model routing and fallback, caching, evals and guardrails without being asked? Most general software engineers don't, and that's your edge.

## Common failure modes

| Failure | What it looks like | Fix |
|---|---|---|
| Jumping to boxes | Drawing a load balancer in minute one | Always do requirements first, even briefly |
| Over-engineering | Kafka, microservices and sharding for 50 QPS | Let the estimates justify every component; start simple, then scale |
| No numbers | "It'll be a lot of traffic" | Compute QPS, storage and cost; end each with "so…" |
| Ignoring failure | A design where nothing ever crashes | Step 7 every time; ask "what if this is down?" for each box |
| Buzzwords without reasons | "We'll use consistent hashing" with no why | Every choice gets a because-clause tied to a requirement |
| Getting lost in one box | 15 minutes on the database schema | Timebox; park it and move on |
| Not adapting | Following the script while the interviewer keeps hinting | Treat their questions as the agenda |

:::warning[The silent trap]
Many candidates design well in their heads and say little. Interviewers can only grade what they hear. If you've decided something, say the decision and the reason, even if it feels obvious.
:::

:::yourwork[Using your own systems as anchors]
You have real systems to reason from: the Tern voice interview platform (LiveKit, OpenAI, ElevenLabs on AWS), the resume-processing workflow, the MeitY OCR pipeline and conversational RAG, and Friday's pgvector memory. When a problem resembles one of them, say so briefly: "I built something similar, a real-time voice interview platform, so I'll use what I learned there about [the part that was actually hard]." It signals real experience. Only claim what you can defend through three follow-up questions; the [project defense guide](guide:project-defense) is where you prepare those answers.
:::

## Check yourself

:::question[What are the seven steps of the framework, and roughly how long does each get in a 45-minute round?]
Requirements (about 5 minutes), estimates (2–3), API (3), data model (3), high-level design (about 10), deep dives (about 14), and trade-offs plus failure modes (about 5–7). The timings flex with the interviewer, but I keep a clock so I always reach the deep dives, because that's where seniority is judged.
:::

:::question[How do you convert daily active users into QPS?]
QPS equals DAU times actions per user per day divided by 86,400, which I round to 10^5. A useful shortcut is that 1 million per day is about 12 per second. Then I multiply by 2–3 for peak, or more for spiky products.
:::

:::question[What is Little's law and why is it useful in system design?]
Concurrency equals arrival rate times the time each item spends in the system. It tells me how many open connections, streams or workers I need. For example, 175 requests per second that each stream for 4 seconds means about 700 concurrent streams.
:::

:::question[How do you estimate the daily cost of an LLM feature?]
Requests per day times input tokens gives input tokens per day, and the same for output tokens. Multiply each by its price per million tokens and add them. I break input into system prompt, history, retrieved context and tool definitions, because each is a separate lever: caching the system prompt, trimming history, retrieving fewer chunks, or routing easy requests to a cheaper model.
:::

:::question[What should you do when the interviewer says "you decide" about scale?]
Pick reasonable numbers and state them as assumptions, like 10 million DAU and a 100:1 read-to-write ratio. Then compute from them. An explicit assumption keeps the round moving and shows judgment; waiting for numbers looks passive.
:::

:::question[How do you pick what to deep dive on?]
I pick the parts that are hardest for this specific problem: what dominates at scale, what has a correctness risk, or what the interviewer hinted at with a question. For each one I state the problem, compare two or three options against my requirements, pick one, and say what I'm giving up.
:::

:::question[What are the most common ways candidates fail a system design round?]
Jumping straight to boxes without requirements, over-engineering for a scale they never computed, giving no numbers, never discussing failure, and spending too long on one component. Another is going silent: the interviewer can only grade what you say out loud.
:::

:::question[How should you answer when asked about a technology you haven't used?]
Say what I do know about it, reason from first principles about how it must behave, state an assumption and move on, and say how I'd verify it in real life. Bluffing is worse than admitting a gap, because interviewers keep probing until a bluff collapses.
:::

:::question[What should you cover in the final trade-offs and failure-modes step?]
What breaks first at 10x scale, what happens when each dependency is slow or down, what I'd monitor (user-facing latency and errors, queue depth, cache hit rate, replication lag, and for LLM systems tokens, cost, time to first token and eval scores), and what I'd change with more time.
:::

## Say it out loud

1. Pick "design a URL shortener" and run only steps 1 and 2 in four minutes, out loud, with a timer. Did you end each number with "so…"?
2. Explain the AI study assistant cost estimate in 90 seconds without looking, including why model choice is a 20x lever.
3. Practise the "I don't know" pattern on a technology you haven't used (for example Cassandra or Spanner): what you know, first-principles reasoning, assumption, how you'd verify.
