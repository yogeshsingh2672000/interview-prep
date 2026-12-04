---
title: "Design: RAG over 10 Million Documents"
summary: Design a multi-tenant, access-controlled, multilingual RAG system end to end, with real estimates for chunks, embedding cost, vector memory and tokens, plus incremental indexing, hybrid retrieval, evals, failure modes and cost controls.
week: 13
order: 1
minutes: 32
tags: [system-design, rag, vector-search, llm, multi-tenancy, evals]
---

## Why this question matters for you

"Design RAG over millions of documents" is the system design question AI Engineer candidates get most often, and it's where you can stand out. Most candidates draw "documents → embeddings → vector DB → LLM" and stop. Interviewers then probe the parts that make it hard at scale: **access control, freshness and deletions, index memory, retrieval quality, evals, and cost**. This lesson works through the whole design with the [framework](lesson:sd-framework). It assumes you know the mechanics from [chunking and embeddings](lesson:rag-chunking-embeddings) and [retrieval quality](lesson:rag-retrieval-quality).

::video{id="W1MiZChnkfA" title="Scaling Enterprise-Grade RAG: Lessons from Legal Frontier — AI Engineer (Calvin Qi, Harvey; Chang She, Lance)"}

## Step 1: Requirements

The prompt is vague on purpose. The answers change the design completely: one public corpus is a weekend project; multi-tenant with per-document permissions is a serious system.

:::interview[Opening questions for a RAG design]
"Before designing, a few questions that change the architecture. Who are the users: is this one organization's corpus or a multi-tenant product where each customer has its own documents? Do documents carry per-user permissions that answers must respect? How fresh does it need to be, especially when a document is deleted or someone loses access? What formats and languages: scanned PDFs, Hindi? What latency do users expect for the first token, and is there a cost ceiling per query? And how will we know answers are good: is there a labelled set, or do we need to build one?"
:::

Assume these answers:

**Functional**
- A B2B product: ~2,000 tenants, 10M documents in total; the largest tenant has 1M.
- Sources: uploads plus connectors (Google Drive, SharePoint, Confluence).
- Users ask questions in a chat interface, with follow-ups, and get answers with **citations** to the source passages.
- Answers only use documents the user is allowed to see in the source system.

**Non-functional**
- **Freshness**: edits searchable within 15 minutes; **deletions and permission revocations within 5 minutes** (that's a security requirement, so it's stricter).
- **Languages**: English and Hindi documents, including scanned Hindi PDFs; users also type Romanized Hindi ("Hinglish").
- **Latency**: p95 time to first token under 2 seconds.
- **Quality**: grounded answers; say "I don't know" rather than guess.
- **Cost**: a target budget per query, agreed with the business.

## Step 2: Estimates

| Quantity | Calculation | Result | So… |
|---|---|---|---|
| Corpus tokens | 10M docs × ~2,500 tokens (about 4 pages) | **25B tokens** | |
| Chunks | ~500-token chunks with ~10% overlap ≈ 5.5 per doc | **~55M chunks** | |
| Embedding backfill cost | ~27.5B tokens × $0.02 per 1M (illustrative small model) | **~$550** one-off (~$3.6k at $0.13 per 1M) | Cost is not the problem |
| Embedding backfill time | 27.5B ÷ 5M tokens/min | **~5,500 min ≈ 4 days** (~19 days at 1M TPM) | Rate limits are the problem: batch APIs, more quota, or self-hosted embedder |
| Raw vectors | 55M × 1,024 dims × 4 bytes (float32) | **~225 GB** (~340 GB at 1,536 dims) | Doesn't fit one node's RAM comfortably |
| HNSW graph | ~32 neighbour links per vector at the base layer (M=16) × 4–8 bytes | **~7–14 GB** extra | |
| Quantized vectors | int8 = 4x smaller; binary = 32x smaller | **~56 GB** int8, **~7 GB** binary | Quantize, then rescore top candidates at full precision |
| Queries | 200k users × 5/day = 1M/day | **~12 QPS avg, ~40 peak** | Query volume is modest |
| Tokens per query | ~4,000 context (8 chunks) + ~600 instructions + ~400 history in; ~400 out | **~5,000 in, ~400 out** | |
| Generation cost/day | 5B in + 0.4B out at $0.15 / $0.60 per 1M | **~$1k/day** | |
| Same, frontier model | at $3 / $15 per 1M | **~$21k/day** | Model routing is a 20x lever |
| Steady-state ingestion | ~1% of docs change daily ≈ 250M tokens/day to embed | **~$5/day** | Re-embedding only changed chunks keeps this tiny |

(Prices are illustrative; say "assuming roughly these prices" in the interview.)

The headline: **generation dominates running cost, vector memory dominates infrastructure, and rate limits dominate backfill time.** Each of these becomes a deep dive.

## Step 3: API

```text
POST   /v1/query        { conversation_id?, question, filters? }
                        → SSE stream: tokens..., then { citations: [{ doc_id, chunk_id, title, page }] , query_id }
POST   /v1/feedback     { query_id, rating, comment? }
POST   /v1/sources      { type: "gdrive" | "sharepoint" | ..., credentials_ref, scope }
POST   /v1/documents    (upload)  → 202 { doc_id }
DELETE /v1/documents/{id}         → 202
GET    /v1/documents/{id}         → { status, indexed_version, last_indexed_at, error? }
```

The tenant and the user's identity come from the auth token, never from the request body.

## Step 4: Data model

```text
documents(tenant_id, doc_id, source, source_version, content_hash, acl_principals[],
          language, status, active_version, deleted_at, last_indexed_at)

vector index entry:
  id: "{doc_id}:v{version}:{chunk_index}"      deterministic, so upserts are idempotent
  vector, payload: { tenant_id, doc_id, version, acl_principals, language, title, section, page, text }

keyword index (OpenSearch or similar): same chunk ids and payload, BM25 over text
embedding_cache(content_hash, model_version) → vector
```

The metadata store (Postgres) is the source of truth for document status and permissions; the vector and keyword indexes are derived and can be rebuilt.

## Step 5: High-level design

**Ingestion path** (asynchronous, throughput-oriented):

```mermaid
flowchart LR
  SRC["Connectors and uploads"] --> CQ["Change queue (by tenant and doc)"]
  CQ --> PARSE["Parse, OCR, detect language"]
  PARSE --> CHUNK["Structure-aware chunking"]
  CHUNK --> EMB["Embedding workers (batched, rate-limited)"]
  EMB --> EC[("Embedding cache")]
  EMB --> VDB[("Vector index, sharded by tenant")]
  CHUNK --> KW[("Keyword index (BM25)")]
  PARSE --> META[("Metadata store: docs, ACLs, status")]
  CQ -.->|failures| DLQ["DLQ per stage"]
```

**Query path** (synchronous, latency-oriented):

```mermaid
flowchart LR
  U["User"] --> API["Query API"]
  API --> AUTH["Resolve tenant and groups"]
  AUTH --> RW["Query rewrite (small model)"]
  RW --> HV["Vector search with ACL filter"]
  RW --> HK["BM25 search with ACL filter"]
  HV --> FUSE["Fuse (RRF) and rerank"]
  HK --> FUSE
  FUSE --> GEN["Generate with citations"]
  GEN --> GR["Output guardrails"]
  GR -->|SSE stream| U
  GEN -.->|traces, tokens, scores| OBS["Observability and evals"]
```

## Step 6: Deep dives

### Deep dive 1: ingestion that's incremental, idempotent and deletion-safe

**Change detection.** Connectors use the source's change feed or webhooks where available (Drive and SharePoint both offer change or delta APIs), with polling on modified time or ETag as a fallback. Each change becomes an event `{tenant_id, doc_id, source_version, change_type}` on a queue partitioned by tenant and document, so events for one document are processed in order. **Permission changes and deletions go on a separate high-priority queue**, because their SLA is tighter.

**Parse.** Use the PDF text layer when it exists; detect scanned pages (no text layer, or garbage text) and send them to OCR. Extract tables and headings so chunking can respect structure. Detect the language per document or section, and normalize Unicode for Devanagari text.

**Chunk.** Split on structure (sections, headings) with a target of a few hundred tokens and ~10–15% overlap, and prepend the document title and section path to each chunk ("contextual headers") so a chunk is understandable alone.

**Embed.** Workers batch chunks per request and pace themselves with a token bucket against the provider's TPM limit. Before calling the model, check the **embedding cache** by content hash and model version: an edit to one section of a 50-page document re-embeds only the chunks that changed.

**Upsert idempotently.** Chunk IDs are deterministic (`doc_id:version:index`), so replaying an event overwrites instead of duplicating. To avoid a document being half old and half new, write all chunks of the new version, flip `active_version` in the metadata store, then delete the old version's chunks. Queries filter or deduplicate by active version during the brief overlap.

**Deletions** must meet a 5-minute SLA even if the index is busy. Tombstone first: mark the document deleted in the metadata store and in the index payload (a cheap filter), so it disappears from results within seconds. Then hard-delete its chunks from both indexes asynchronously, and verify, because "right to be forgotten" requests need proof.

**Changing the embedding model** means re-embedding everything, because query vectors and document vectors must come from the same model. Build a new index alongside the old one, backfill, evaluate both on the golden set with shadow traffic, then switch over.

### Deep dive 2: vector storage at this scale

| | pgvector in Postgres | Dedicated vector database |
|---|---|---|
| Sweet spot | Up to the low tens of millions of vectors per instance, if the index fits in RAM | Hundreds of millions and beyond |
| Strengths | One system; SQL joins with metadata and ACLs; transactions; familiar ops | Built-in sharding and replication; filter-aware search; built-in quantization |
| Filtering | Index scan then filter, so selective filters can return fewer than k results (recent versions add iterative scans to help) | Payload or metadata indexes integrated with the ANN search |
| Costs | Index builds are slow and memory-hungry at large scale | Another system to run or pay for |

At ~55M chunks and ~250 GB of float32 vectors, a single Postgres instance is a stretch. I'd use a **dedicated vector store sharded by tenant**: large tenants get their own shard or collection, and small tenants share shards with a mandatory `tenant_id` filter backed by a payload index. A query then hits one shard instead of scattering to all of them. Replicas give read throughput and availability. Store vectors as int8 or binary in memory and keep full-precision vectors on disk to rescore the top candidates; this cuts memory 4–32x with little recall loss, which you confirm on the golden set.

pgvector stays a good answer if most tenants are small, the team runs Postgres well, and you partition by tenant. Saying when you'd choose each is better than declaring a winner.

:::interview[Stating the storage trade-off]
"At around 55 million chunks, raw float32 vectors are about 225 GB before the graph overhead, so the index doesn't fit comfortably on one machine. I'd shard by tenant so a query only touches one shard, quantize to int8 in memory and rescore the top candidates at full precision, and verify on our golden set that recall@10 doesn't drop meaningfully. If the corpus were a few million chunks, I'd keep it in Postgres with pgvector, because joining with document metadata and ACLs in SQL is a real simplicity win."
:::

### Deep dive 3: multi-tenancy and access control

**Tenant isolation** is non-negotiable: the tenant ID comes from the auth token and is applied server-side as a mandatory filter on every search, or tenants are physically separated into their own collections (the strongest isolation, and deleting a tenant becomes trivial).

**Document permissions** have two classic designs:

| | Early binding (ACLs in the index) | Late binding (check at query time) |
|---|---|---|
| How | Each chunk stores its allowed users and groups; search filters on the user's groups | Retrieve candidates, then ask the source system or a permission service which ones the user can see |
| Query speed | Fast: one filtered search | Slower: an extra check per candidate |
| Freshness | Permission changes must update every chunk of the document | Always current |
| Failure mode | Stale ACLs leak data | Filtering after top-k can leave too few results |

Use **early binding** with a filter-aware search (so narrow permissions still return k results), resolve the user's group memberships from the identity provider with a short cache, and process ACL change events on the priority queue to meet the 5-minute revocation SLA. For the most sensitive sources, add a late-binding check on the final handful of chunks before they reach the model. Track **ACL propagation lag** as an SLI.

:::warning[The cache that leaks]
Any cache in the query path (response cache, retrieval cache, semantic cache) must include the tenant and the user's permission scope in its key. A cache keyed only on the question text will happily serve one user's confidential answer to another. Interviewers love this trap.
:::

### Deep dive 4: the query path and its latency budget

| Step | p95 budget |
|---|---|
| Resolve tenant and groups (cached) | ~20 ms |
| Query rewrite with a small model (skip for simple first-turn questions) | ~300 ms |
| Embed the query | ~50–100 ms |
| Vector and BM25 search in parallel, top ~50 each, ACL-filtered | ~100 ms |
| Fuse with reciprocal rank fusion, rerank top ~50 with a cross-encoder | ~150–300 ms |
| LLM time to first token | ~400–800 ms |
| **Total time to first token** | **~1.1–1.6 s** |

- **Rewrite**: turn a follow-up ("what about for contractors?") into a standalone query using recent history, so retrieval doesn't depend on the conversation.
- **Hybrid retrieval**: BM25 catches exact terms (IDs, codes, names, rare Hindi terms an embedding model handles poorly); vectors catch paraphrases. **Reciprocal rank fusion** combines the lists by rank, score = Σ 1/(60 + rank), without needing comparable scores.
- **Rerank**: a cross-encoder reads query and chunk together, so it's far more accurate than embedding similarity; its cost grows with the number of candidates, so rerank ~50, keep ~8.
- **Generate with citations**: number the chunks in the prompt, require the model to cite them, and verify afterwards that every cited ID was actually provided. If the top reranker score is below a threshold, answer "I couldn't find this in your documents" instead of guessing.
- **Guardrails**: an input check for prompt injection and off-topic requests (an intent router does this cheaply), treating retrieved text as data rather than instructions (documents can contain injected instructions), and output checks for PII and ungrounded claims, run on a sample or on high-risk tenants. See [LLM safety and observability](lesson:llm-safety-observability).

**Multilingual details**: choose an embedding model with strong multilingual performance and check it on a Hindi golden set rather than trusting a leaderboard. Configure a Hindi analyzer for BM25. Handle Romanized Hindi queries by having the rewrite step produce a Devanagari version too. Budget extra tokens: Hindi text usually takes noticeably more tokens than the same content in English, so measure with your tokenizer.

::video{id="w9u11ioHGA0" title="Layering every technique in RAG, one query at a time — AI Engineer (David Karam, Pi Labs)"}

### Deep dive 5: caching

- **Provider prompt caching**: put the static part of the prompt (system instructions, tool definitions) first, so the provider can reuse it at a discount.
- **Query embedding cache**: repeated queries skip the embedding call.
- **Exact response cache**: key = tenant + normalized question + permission-scope hash + index version, with a short TTL. Bumping the index version on re-indexing invalidates it.
- **Semantic caching** (reusing answers to *similar* questions) is risky in RAG: similar wording can need different answers, and it multiplies the leak risk above. Use it only for tenant-wide FAQ-style content with a high similarity threshold.

### Deep dive 6: evals and monitoring

**Offline**, before any change ships (chunking, embedding model, reranker, prompt, generation model):
- A **golden set** per language and tenant segment: questions, the IDs of relevant documents or chunks, and reference answers. Start with a few hundred; grow it from real failures.
- **Retrieval metrics**: recall@k, MRR, nDCG. **Answer metrics**: faithfulness (is every claim supported by the cited chunks?), answer relevance, citation precision, scored by an LLM judge that you've calibrated against human labels.
- Run it in CI and block regressions. See [evals in practice](lesson:evals-in-practice) and [eval metrics](lesson:evals-metrics).

**Online**, in production:
- Explicit feedback (thumbs, comments) and implicit signals: citation clicks, "no answer" rate, rephrased follow-ups, escalations to humans.
- Sample 1–5% of traces for asynchronous judge scoring, broken down by tenant and language.
- **Retrieval drift**: watch the distribution of top reranker scores, the share of queries below the answer threshold, queries that return nothing after ACL filtering, and **index freshness lag** (source change to searchable) as an SLI alongside latency.

## Step 7: Failure modes and cost controls

| Failure | Effect | Mitigation |
|---|---|---|
| Embedding provider down or throttled | Ingestion backlog; query embedding fails | Queues absorb ingestion; for queries, keep a second deployment of the *same* model, or fall back to BM25-only answers |
| Vector shard unavailable | Missing results for some tenants | Replicas; return partial results with a notice |
| ACL sync lag | Users see documents they shouldn't | Priority queue for revocations; lag SLI with alerts; late check for sensitive sources |
| Parser or OCR failure | Documents silently missing | Per-document status, DLQ, coverage dashboards per tenant |
| Prompt injection inside documents | Manipulated answers | Treat context as data, delimit it, no side-effecting tools in this flow, output checks |
| LLM provider outage | No answers | Gateway with fallback model or region |
| One huge tenant | Noisy neighbour | Dedicated shards, per-tenant rate limits and quotas |
| Cost runaway | Budget blown | Per-tenant budgets, alerts on cost per query |

**Cost levers, in order of impact**: route easy questions to a small model (an intent or complexity router); cap context (fewer, better chunks after reranking); cache static prompt prefixes and repeated answers; never re-embed unchanged chunks; batch backfills through discounted batch APIs; quantize vectors and move cold tenants to disk-based or object-storage-backed indexes.

:::yourwork[Your MeitY RAG and Friday at scale]
Your MeitY conversational RAG has an intent router and handles multi-turn conversations, which map onto the query path above. Check in your code whether follow-ups were rewritten into standalone queries or history was appended as-is, and say whichever is true. In the interview, describe what you built at its real corpus size (know the number), then say what changes at 10M documents: hybrid search and reranking, tenant sharding, ACL filtering, incremental indexing and a golden-set eval in CI. Friday's pgvector memory is a good example of when pgvector is the right call, and this lesson's numbers show where it stops being one. Your [flagship RAG build](guide:flagship-rag) is where you can measure several of these claims yourself.
:::

## Check yourself

:::question[Walk me through the back-of-envelope numbers for RAG over 10M documents.]
At about 2,500 tokens per document that's 25B tokens, or roughly 55M chunks of 500 tokens with overlap. Embedding that once costs only hundreds of dollars with a small embedding model, but at a few million tokens per minute of quota it takes days, so rate limits are the real constraint. The vectors are about 225 GB at 1,024 float32 dimensions, too big for one node's RAM, so I shard and quantize. With a million queries a day at 5,000 input tokens each, generation dominates running cost, so model choice and routing matter most.
:::

:::question[How do you keep the index fresh without re-embedding everything?]
I detect changes through source change feeds or webhooks, with polling as a fallback, and process them per document in order. I hash each chunk's content and keep an embedding cache keyed by content hash and model version, so only changed chunks get re-embedded. Chunk IDs are deterministic, so replays are idempotent, and I write the new version before deleting the old one so a document is never half-indexed.
:::

:::question[How do you handle deletions and permission revocations quickly?]
They go on a separate high-priority queue with a tighter SLA. I tombstone immediately, marking the document deleted or updating its ACL in the metadata store and index payload, so it drops out of results within seconds. The physical delete from the vector and keyword indexes happens asynchronously and is verified. I monitor ACL propagation lag as an SLI.
:::

:::question[Early-binding versus late-binding access control: which would you choose?]
Early binding stores allowed principals on each chunk and filters during search, which is fast but means permission changes must update every chunk. Late binding checks permissions at query time against the source, which is always correct but slower and can leave too few results after top-k. I'd use early binding with filter-aware search and fast revocation processing, plus a late check on the final chunks for the most sensitive sources.
:::

:::question[pgvector or a dedicated vector database at this scale?]
At 55M chunks and around 250 GB of raw vectors, I'd use a dedicated vector store sharded by tenant, with quantization and full-precision rescoring. pgvector is excellent up to the low tens of millions of vectors when the index fits in RAM, especially when metadata and ACL joins in SQL matter. Its weak spot here is selective filtering, which can return fewer than k results, and the memory and build time at this scale.
:::

:::question[Why hybrid search and reranking instead of vector search alone?]
Vector search handles paraphrase but misses exact tokens like IDs, codes, names, and some Hindi terms. BM25 catches those. I fuse the two lists with reciprocal rank fusion, then rerank the top 50 with a cross-encoder, which reads query and passage together and is much more accurate, and keep about 8 for the prompt.
:::

:::question[How do you evaluate and monitor this system?]
Offline, a golden set per language and tenant segment with relevant chunk IDs and reference answers: recall@k and MRR for retrieval, and faithfulness and citation precision from an LLM judge calibrated against human labels, run in CI to block regressions. Online, feedback and implicit signals like "no answer" rate and rephrases, sampled traces scored asynchronously, and drift signals like reranker score distributions and index freshness lag.
:::

:::question[What's dangerous about caching in a multi-tenant RAG system?]
If a cache key doesn't include the tenant and the user's permission scope, the cache can serve one user's confidential answer to another. So every cache key includes tenant, permission scope and index version. Semantic caching is especially risky because similar questions can need different answers, so I'd limit it to tenant-wide FAQ content.
:::

:::question[What happens if your embedding provider goes down?]
Ingestion just queues up and catches up later. Queries are harder, because the query must be embedded with the same model as the documents; I can't switch to a different embedding model. So I'd keep a second deployment of the same model, or self-host the query embedder, and fall back to BM25-only retrieval with a notice if both fail.
:::

:::question[What are the main cost levers?]
Generation dominates, so: route simple questions to a small model, keep the context small with good reranking, cache static prompt prefixes and repeated answers, and set per-tenant budgets. On the indexing side, never re-embed unchanged chunks, use batch APIs for backfills, and quantize vectors or move cold tenants to cheaper disk-based storage.
:::

## Say it out loud

1. Do the full estimates table from memory in four minutes: tokens, chunks, embedding cost and time, vector memory, QPS, tokens per query, cost per day.
2. Explain to an imaginary security reviewer how a revoked user stops seeing a document within five minutes.
3. Present the query path with its latency budget, then answer: "Your p95 time to first token is 3 seconds. Where do you look first?"
