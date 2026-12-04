---
title: "Classic Problems II: Notifications, Real-Time Chat and Voice, File Pipelines"
summary: Work three designs you can anchor in your own systems (an outage notifier, a LiveKit voice platform, an OCR and resume pipeline), covering fan-out, delivery guarantees, ordering, connection scaling, presigned uploads, retries, DLQs and idempotent stages.
week: 12
order: 2
minutes: 32
tags: [system-design, notifications, websockets, webrtc, pipelines, queues]
---

## Why these three

These problems share a theme: work that happens **asynchronously and unreliably** (providers fail, connections drop, files are corrupt), where the design question is "how do we guarantee the user gets the right result exactly once *from their point of view*?" They're also the three where you have real experience to draw on, which makes your answers sound lived rather than memorized.

## Problem A: notification system

::video{id="J-5JozlYIqI" title="19: Notification Service | Systems Design Interview Questions With Ex-Google SWE — Jordan has no life"}

### Requirements

**Functional**
- Internal services (or a monitoring system) publish events; the system delivers notifications over **email, SMS, mobile push and webhooks**.
- Users set **preferences** per channel and topic, with quiet hours and unsubscribe.
- **Templates** per channel and language, filled with event data.
- Delivery **status** per notification (queued, sent, delivered, failed).

**Non-functional**
- Critical notifications (outage alerts, OTPs) arrive within seconds; bulk ones can wait minutes.
- At-least-once delivery, but users shouldn't see duplicates.
- Nothing is silently dropped: failures are visible and retryable.
- Scale: 50M notifications/day normally, with bursts like one event fanning out to 1M subscribers.

### Estimates

- 50M/day ÷ 10^5 ≈ **500–600/s average**. *Easy on its own.*
- A burst of 1M recipients delivered within 5 minutes ≈ **3,300/s**. *So fan-out must be parallel, and external provider rate limits become the bottleneck, not our servers.*
- Notification log: 50M × ~500 bytes ≈ 25 GB/day; keep 30–90 days. *A time-partitioned table or log store; drop old partitions.*

### API and data model

```text
POST /v1/notifications   { event_type, topic | user_ids, data, priority, idempotency_key }  → 202 { notification_id }
PUT  /v1/users/{id}/preferences   { channel, topic, enabled, quiet_hours }
POST /v1/webhooks        { url, event_types }   → { webhook_id, signing_secret }
GET  /v1/notifications/{id}                     → { status per channel }
```

```text
subscriptions(topic, user_id)                        e.g. topic = "model:gpt-x:status"
preferences(user_id, channel, topic, enabled, quiet_hours, locale)
devices(user_id, platform, push_token, last_seen)
templates(template_id, channel, locale, version, body)
deliveries(id, notification_id, user_id, channel, status, attempts, provider_msg_id, updated_at)
```

### High-level design

```mermaid
flowchart LR
  P["Producers and outage detector"] --> API["Notification API"]
  API --> EQ["Event queue"]
  EQ --> FO["Fan-out service"]
  FO --> PR[("Subscriptions and preferences")]
  FO --> HQ["Critical queues per channel"]
  FO --> BQ["Bulk queues per channel"]
  HQ --> CW["Channel workers"]
  BQ --> CW
  CW --> EM["Email provider"]
  CW --> SMS["SMS provider"]
  CW --> PUSH["APNs and FCM"]
  CW --> WH["Customer webhooks"]
  CW --> LOG[("Delivery log")]
  CW -.->|after N failures| DLQ["Dead-letter queue"]
```

The API validates, stores the request with its idempotency key, and returns 202. The **fan-out service** resolves recipients (subscribers of the topic, in pages of ~1,000), applies preferences and quiet hours, renders the template, and enqueues one message per recipient per channel. **Channel workers** call providers, record the result, and retry failures.

### Deep dive 1: priority and provider limits

Use **separate queues and worker pools for critical and bulk traffic**, so a marketing blast can never delay an OTP or outage alert. Each provider has its own throughput limit (email sending rate, SMS per sender number, push quotas), so channel workers pace themselves with a token bucket per provider, and bulk traffic yields when critical traffic needs capacity.

### Deep dive 2: retries, dedupe and the duplicate window

- **Producer retries**: the idempotency key on `POST /notifications` makes a retried publish return the original notification instead of creating a second one.
- **Per-recipient dedupe**: before sending, set a key like `sent:{notification_id}:{user_id}:{channel}` with `SET NX` and a TTL (or a unique constraint in the delivery log). If it already exists, skip.
- **Retry policy by error type**: timeouts, throttling and 5xx get exponential backoff with jitter; permanent failures (invalid number, hard email bounce, push token unregistered) are not retried, and the bad token or address is disabled.
- **DLQ** after N attempts, with an alarm on its depth.

There's one unavoidable gap: if a worker crashes after the provider accepted the message but before the worker recorded it, the retry sends a duplicate. Use the provider's own idempotency or deduplication feature where it exists, and otherwise accept rare duplicates. An SMS can't be unsent; say this explicitly, because it shows you know exactly-once delivery to a human doesn't exist.

### Deep dive 3: webhooks as a channel

Customer endpoints are slow, down, or wrong. Sign every payload (HMAC over timestamp and body) so receivers can verify it, include an event ID for their deduplication, retry with backoff over hours, and **isolate each customer**: per-endpoint queues or concurrency limits, so one dead endpoint doesn't back up everyone else. After repeated failures, disable the endpoint and email its owner.

### Outage notifications specifically

An outage notifier adds problems that generic designs skip:

- **Flapping**: a model that fails one probe and recovers shouldn't trigger alerts. Use **hysteresis**: declare "down" only after N consecutive failures, ideally seen from more than one region, and "recovered" only after M consecutive successes.
- **One incident, one alert**: use the incident ID as the dedupe key, so a failure that lasts an hour produces one "down" notification and one "resolved" notification, not sixty.
- **Fan-out by subscription**: subscribers follow a model or provider; the incident fans out to them through their preferred channels.

:::yourwork[Relate as your anchor]
Relate, the LLM outage notifier you're building, is a natural way into this problem: "I'm building something like this, where subscribers are notified when a model's status changes." It's in progress, so be precise about what exists today (detection? which channels?) and what is design. Hysteresis, incident-level dedupe and webhook signing are good things to add to it, and adding them gives you a real story for the interview.
:::

## Problem B: real-time chat and voice

::video{id="cr6p0n0N-VA" title="Design Whatsapp: System Design Interview w/ a Ex-Meta Senior Manager — Hello Interview"}

### Requirements

**Functional**
- 1:1 and small-group chat (up to ~100 members), with history synced across devices.
- Delivery states: sent, delivered, read.
- Online presence and last seen.
- Voice calls, including sessions where one participant is an AI agent.

**Non-functional**
- Message delivery under ~300 ms when both users are online.
- No lost messages; consistent order within a conversation.
- Scale: 10M DAU, 40 messages per user per day.

### Estimates

- 10M × 40 = 400M messages/day ≈ **4,600/s average**, ~15k/s peak.
- Concurrent connections: say 30% of DAU online at peak = **3M WebSockets**. At ~50k connections per gateway, that's ~60 gateways; plan for 100 to allow headroom and rolling deploys.
- Storage: 400M × ~300 bytes ≈ 120 GB/day ≈ **44 TB/year**. *A write-heavy, append-only workload partitioned by conversation, which suits Cassandra or DynamoDB.*

### API and data model

Chat runs over a WebSocket with small JSON frames; history and call setup use REST.

```text
client → server  send     { client_msg_id, conversation_id, body }
server → client  ack      { client_msg_id, seq }
server → client  message  { conversation_id, seq, sender_id, body, sent_at }
client → server  receipt  { conversation_id, up_to_seq, type: delivered | read }

GET  /v1/conversations/{id}/messages?before_seq=...&limit=50
POST /v1/calls  { conversation_id }  → { room_name, access_token }
```

```text
messages(conversation_id, seq, sender_id, client_msg_id, body, created_at)   partition: conversation_id, sort: seq
members(conversation_id, user_id, last_delivered_seq, last_read_seq)
```

### High-level design

```mermaid
flowchart LR
  A["Client A"] -->|WebSocket| G1["Gateway 1"]
  G2["Gateway 2"] -->|WebSocket| B["Client B"]
  G1 --> CS["Chat service"]
  CS --> MS[("Message store")]
  CS --> REG[("Connection registry in Redis")]
  CS -->|route to recipient gateway| BUS["Pub/sub bus"]
  BUS --> G2
  CS -.->|recipient offline| PN["Push notifications"]
  A -->|WebRTC media| SFU["LiveKit SFU"]
  AG["AI agent worker"] -->|joins room| SFU
```

A sends a frame to its gateway. The chat service assigns the next sequence number for the conversation, persists the message, and acks A. It looks up which gateway holds B's connection in the registry and publishes to that gateway, which pushes the frame to B. If B is offline, it sends a push notification instead; B fetches missed messages on reconnect.

### Deep dive 1: ordering and delivery guarantees

**Ordering**: client clocks can't be trusted, so the **server assigns a per-conversation sequence number** at write time. Options: an atomic counter per conversation (a Redis `INCR`, or a counter row updated in the same transaction as the insert), or a single writer per conversation by partitioning the stream on `conversation_id`. Global ordering across conversations isn't needed and would be expensive.

**No duplicates from retries**: the client attaches a `client_msg_id`; if it retries after a lost ack, the server sees the same ID and returns the existing seq.

**No lost messages**: delivery to the recipient is at-least-once with acks. The client deduplicates by seq and **detects gaps**: if it receives seq 41 after 39, it fetches 40. On reconnect it sends its last seq per conversation and the server replays what's missing. Sent, delivered and read are just the sender's ack, the recipient's delivered receipt, and the read receipt, stored as `last_delivered_seq` and `last_read_seq`.

:::interview[Explaining the ordering choice]
"I won't rely on client timestamps for order, because clocks differ across devices. The server assigns a sequence number per conversation when it persists the message, so order is defined by the server and is the same for everyone. Delivery is at-least-once: the client deduplicates by sequence number, detects gaps and fetches anything missing, and resends with the same client message ID if it never got an ack. I'm deliberately not providing global ordering across conversations, because nobody needs it and it would serialize all writes."
:::

### Deep dive 2: presence

Each connected client heartbeats every ~30 s, refreshing a Redis key with a ~60 s TTL; online means the key exists, and last seen is written on disconnect or expiry. Broadcasting every presence change to every contact is a huge fan-out for little value, so push presence only to users who currently have that conversation open, and let everyone else fetch it lazily.

### Deep dive 3: scaling stateful connections

Gateways hold state (open sockets), which changes the operational picture:

- Load balancers must support long-lived WebSocket connections; route by least connections.
- A **connection registry** (user to gateway, in Redis with TTL) lets any service find a user's gateway.
- **Deploys and crashes drop connections.** Drain gateways gradually, and make clients reconnect with exponential backoff and jitter, or a million clients reconnect in the same second.
- Large groups: write each message once per conversation and fan out delivery only to online members; for very large channels, switch to clients pulling.

### Deep dive 4: voice

Voice doesn't go over the chat WebSocket. It uses **WebRTC**, which carries media over UDP with jitter buffers and tolerates packet loss, because a late audio packet is useless. Group and agent calls go through an **SFU** like LiveKit: each participant sends one stream up, and the SFU forwards it to the others. Clients get a room name and a short-lived access token from your API, then connect to the SFU. **TURN** servers relay media for clients behind strict firewalls. For an AI voice session, the agent is just another participant in the room; the SFU is rarely the bottleneck, while the agent workers and the speech and model providers usually are. The [LLM products lesson](lesson:sd-llm-products) works through that design in depth.

This is where your Tern platform is the strongest anchor you have: you can explain from experience why voice runs over WebRTC through LiveKit while signalling uses a WebSocket, and how the agent joins the room. Before saying it in an interview, check your answers in the [project defense guide](guide:project-defense) on per-turn latency, barge-in and concurrency limits, and use only numbers you measured.

## Problem C: file upload and processing pipeline

::video{id="_UZ1ngy-kOI" title="Design Dropbox or Google Drive w/ a Ex-Meta Staff Engineer System Design Interview — Hello Interview"}

### Requirements

**Functional**
- Users upload documents (PDF, images, DOCX) up to 50 MB, singly or in bulk.
- Each document goes through stages: malware scan → validation → OCR or text extraction → LLM parsing into structured fields → scoring.
- Users see per-document status and results; failures show a reason.
- Documents can be reprocessed when the pipeline improves.

**Non-functional**
- Uploads never wait on processing.
- p95 processing under ~2 minutes per document; bulk imports may take longer.
- Nothing is lost; every stage is retryable and idempotent.
- Scale: 200k documents/day, with bulk uploads of 10k at once.

### Estimates

- 200k/day ≈ **2–3/s average**; a 10k bulk upload in a few minutes is the real load. *Queues absorb the burst.*
- Storage: 200k × ~2 MB ≈ 400 GB/day ≈ **~150 TB/year** of originals. *Object storage with lifecycle rules to cheaper tiers.*
- OCR: ~5 pages each → 1M pages/day ≈ 12 pages/s average. At 1–3 s per page per worker, that's roughly 12–36 busy workers on average, many more during bursts. *Autoscale on queue depth.*
- LLM extraction: ~3,500 input + 500 output tokens per document → **~800M tokens/day**. *Model choice and TPM limits matter; a small model with schema-constrained output is likely enough.*

### API and data model

```text
POST /v1/uploads           { filename, content_type, size_bytes, sha256 }  → { document_id, upload_url, expires_in }
GET  /v1/documents/{id}                                                     → { status, stage, error?, results? }
POST /v1/documents/{id}/reprocess                                           → 202
(status updates: polling, SSE, or a webhook for API customers)
```

```text
documents(id, owner_id, s3_key, sha256, status, stage, attempts, last_error, pipeline_version, created_at, updated_at)
stage_results(document_id, stage, pipeline_version, output_s3_key, confidence, created_at)
```

### High-level design

```mermaid
flowchart LR
  C["Client"] -->|1 request upload URL| API["Upload API"]
  C -->|2 PUT file via presigned URL| QB[("S3 quarantine prefix")]
  QB -.->|3 object created event| Q1["Scan queue"]
  Q1 --> SC["Malware scan and validation"]
  SC --> CB[("S3 clean prefix")]
  SC --> Q2["OCR queue"]
  Q2 --> OCR["OCR workers"]
  OCR --> Q3["Extraction queue"]
  Q3 --> LLM["LLM extraction and scoring"]
  LLM --> DB[("Documents and results DB")]
  SC --> DB
  OCR --> DB
  Q2 -.->|after N failures| DLQ["DLQs per stage"]
  C -->|4 poll or SSE status| API
  API --> DB
```

### Deep dive 1: presigned uploads

The API creates the document row (`status = AWAITING_UPLOAD`), picks the S3 key itself, and returns a presigned URL valid for a few minutes, restricted to that key and content type. A presigned POST policy can also enforce a size range; a presigned PUT can't, so check the size afterwards. For large files, use multipart upload so the client can upload parts in parallel and resume after a failure. The client sends the SHA-256 it computed so you can verify integrity and spot duplicates.

Uploads land in a **quarantine** prefix. Nothing downstream reads it until the scan stage has checked the real file type from its magic bytes (not the extension), page count, encryption or password protection, and malware, then moved the file to the clean prefix.

### Deep dive 2: idempotent stages, retries and DLQs

Every stage must be safe to run twice, because queues deliver at least once and workers crash.

- **Deterministic outputs**: each stage writes to a key derived from its inputs, like `results/{document_id}/{stage}/{pipeline_version}.json`, so a rerun overwrites rather than duplicates.
- **Guarded state transitions**: advance status with a conditional update (`UPDATE documents SET stage = 'EXTRACTING' WHERE id = :id AND stage = 'OCR'`). A duplicate message that finds the document already past its stage does nothing.
- **Content-hash dedupe**: if a document with the same SHA-256 and pipeline version was already processed, reuse the results.
- **Retries by error type**: throttling and timeouts get exponential backoff; permanent errors (corrupt PDF, password-protected file) go straight to `FAILED` with a readable reason; anything that fails N times goes to that stage's DLQ, with an alarm.
- **Visibility timeout above the worst-case processing time.** Lambda has a 15-minute limit, so long OCR jobs belong on container workers.
- **Malformed LLM output**: validate against the JSON schema; on failure, retry once with the validation error in the prompt; if it still fails, mark `NEEDS_REVIEW`.

:::interview[Stating the idempotency design]
"Every stage is idempotent, because SQS delivers at least once and workers can die mid-job. Each stage writes its output to a key derived from the document ID, stage and pipeline version, so a rerun overwrites the same object. Status only advances through a conditional update that checks the current stage, so a duplicate message is a no-op. Transient errors retry with backoff, permanent ones fail fast with a reason the user can see, and anything that keeps failing lands in a per-stage DLQ that we alarm on and can redrive after a fix."
:::

### Deep dive 3: orchestration and status

There are two ways to chain stages. **Choreography**: each stage enqueues the next. It's simple and loosely coupled, but the overall flow is implicit and hard to observe. **Orchestration**: a workflow engine (AWS Step Functions, Temporal) owns the state machine, with retries and timeouts per step and a visible history per document. For a multi-stage pipeline where users need status and operators need to replay failed steps, I'd choose orchestration.

The status the user sees is the state machine: `AWAITING_UPLOAD → SCANNING → OCR → EXTRACTING → SCORING → DONE`, or `FAILED` / `NEEDS_REVIEW` with a reason. Clients poll cheaply (or use SSE); API customers get a webhook on completion.

### Deep dive 4: bursts, cost and reprocessing

Give each stage its own queue so it scales independently: OCR is CPU- or GPU-bound, extraction is bound by model rate limits. Cap the extraction workers' concurrency to stay under the provider's TPM limit, and put bulk imports on a lower-priority queue so one recruiter's 10k-resume import doesn't delay a single interactive upload. Non-urgent bulk work can use a provider's discounted batch API. When the extraction prompt or model improves, bump `pipeline_version` and backfill gradually through the same queues; old results stay queryable until the new ones exist.

:::yourwork[Your OCR pipeline and resume workflow]
This is your MeitY OCR extraction pipeline and the Tern resume workflow (ingestion → parsing → scoring) told as a design problem. Prepare honest answers to: which OCR engine and why, how failures were handled (retries, queues, partial results), and how a corrupt or scanned file was treated. If the real system was simpler than this design, say so and present the gap as what you'd add next: "We processed synchronously; at higher volume I'd move to per-stage queues with DLQs."
:::

:::warning[What interviewers push on]
For notifications: priority isolation, duplicate sends, and permanent vs transient failures. For chat: who assigns the order, what happens on reconnect, how a message finds the recipient's gateway, and mass reconnects after a deploy. For pipelines: trusting uploaded files, what happens when a worker dies mid-stage, and how you reprocess everything after a prompt change.
:::

## Check yourself

:::question[How do you stop a marketing blast from delaying OTPs and outage alerts?]
Separate queues and worker pools by priority, so critical notifications never wait behind bulk ones. Workers pace calls with a token bucket per provider, and bulk traffic yields capacity when critical traffic needs it.
:::

:::question[Can a notification system guarantee exactly-once delivery?]
Not to a human. I can deduplicate within my system using idempotency keys on publish and a dedupe key per notification, recipient and channel. But if a worker crashes after the provider accepted a message and before I recorded it, the retry may send it again. I use provider-side deduplication where available and accept rare duplicates otherwise.
:::

:::question[How do you stop an outage notifier from spamming users when a service flaps?]
Hysteresis: mark something down only after several consecutive failed probes, ideally from more than one region, and recovered only after several consecutive successes. I also deduplicate by incident ID, so one incident produces one down alert and one resolved alert.
:::

:::question[How do you guarantee message order in a chat system?]
The server assigns a sequence number per conversation when it persists each message, rather than trusting client clocks. Clients display by sequence number, deduplicate by it, and detect gaps to fetch anything missing. I only guarantee order within a conversation, because global ordering would serialize everything for no user benefit.
:::

:::question[How does a message reach a recipient connected to a different gateway server?]
A connection registry in Redis maps each online user to their gateway. After persisting the message, the chat service looks up the recipient's gateway and publishes the message to it over a pub/sub bus, and that gateway pushes it down the socket. If the user is offline, a push notification goes out and the client syncs from its last sequence number on reconnect.
:::

:::question[Why does voice use WebRTC instead of WebSockets?]
WebSockets run over TCP, which retransmits lost packets and stalls everything behind them, which adds delay to audio. WebRTC sends media over UDP with jitter buffers and tolerates loss, because a late audio packet is useless anyway. For groups or AI agents it goes through an SFU like LiveKit, which forwards streams without decoding them.
:::

:::question[Why use presigned URLs for uploads, and what do you still need to check?]
Presigned URLs let clients upload directly to S3, so large files never pass through my servers. But the bytes are unverified, so files land in a quarantine prefix, and a scan stage checks the real type from magic bytes, the size, encryption, and malware before moving them to the clean prefix.
:::

:::question[How do you make each pipeline stage idempotent?]
Each stage writes output to a deterministic key based on document ID, stage and pipeline version, so reruns overwrite instead of duplicating. Status advances with a conditional update that checks the current stage, so duplicate messages are no-ops. Identical files are detected by content hash and reuse existing results.
:::

:::question[Choreography or orchestration for a multi-stage document pipeline?]
Choreography, where each stage enqueues the next, is simple but makes the overall flow hard to see and debug. Orchestration with Step Functions or Temporal gives a state machine per document with per-step retries, timeouts and a visible history. When users need status and operators need to replay failures, I'd pick orchestration.
:::

## Say it out loud

1. Design an outage notifier for LLM providers in 15 minutes, out loud, including hysteresis, incident dedupe, priority queues and webhook signing.
2. Explain chat ordering and delivery guarantees (sequence numbers, client message IDs, gap detection) in 90 seconds.
3. Walk through what happens when an OCR worker dies halfway through a document, from the queue's point of view and from the user's.
