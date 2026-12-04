---
title: "Design: 1 करोड़ (10 Million) documents पर RAG"
summary: एक multi-tenant, access-controlled, multilingual RAG system को शुरू से आखिर तक design करें, chunks, embedding cost, vector memory और tokens के असली estimates के साथ, और साथ में incremental indexing, hybrid retrieval, evals, failure modes और cost controls भी।
week: 13
order: 1
minutes: 32
tags: [system-design, rag, vector-search, llm, multi-tenancy, evals]
source_hash: c4a8c0b8decc
---

## यह सवाल आपके लिए क्यों मायने रखता है

"Millions of documents पर RAG design करो" AI Engineer candidates से सबसे ज़्यादा पूछा जाने वाला system design सवाल है, और यहीं आप बाकियों से अलग दिख सकते हैं। ज़्यादातर candidates "documents → embeddings → vector DB → LLM" बनाकर रुक जाते हैं। फिर interviewer उन हिस्सों को कुरेदते हैं जो scale पर इसे मुश्किल बनाते हैं: **access control, freshness और deletions, index memory, retrieval quality, evals, और cost**। यह lesson पूरे design को [framework](lesson:sd-framework) के साथ step by step चलाता है। मान कर चलते हैं कि आप [chunking और embeddings](lesson:rag-chunking-embeddings) और [retrieval quality](lesson:rag-retrieval-quality) की mechanics जानते हैं।

::video{id="W1MiZChnkfA" title="Scaling Enterprise-Grade RAG: Lessons from Legal Frontier — AI Engineer (Calvin Qi, Harvey; Chang She, Lance)"}

## Step 1: Requirements

Prompt जानबूझकर vague रखा जाता है। इसके जवाब design को पूरी तरह बदल देते हैं: एक public corpus तो weekend project है; per-document permissions वाला multi-tenant system एक serious system है।

:::interview[RAG design के लिए शुरुआती सवाल]
"Design करने से पहले कुछ सवाल, जो architecture बदल देते हैं। Users कौन हैं: क्या यह एक ही organization का corpus है, या multi-tenant product जहाँ हर customer के अपने documents हैं? क्या documents पर per-user permissions हैं जिनका जवाबों में ध्यान रखना है? कितना fresh होना चाहिए, खासकर जब कोई document delete हो या किसी का access हटे? कौन से formats और languages हैं: scanned PDFs, Hindi? Users first token के लिए कितनी latency expect करते हैं, और क्या per query कोई cost ceiling है? और हमें कैसे पता चलेगा कि जवाब अच्छे हैं: क्या कोई labelled set है, या हमें बनाना पड़ेगा?"
:::

मान लीजिए जवाब ये हैं:

**Functional**
- एक B2B product: ~2,000 tenants, कुल 10M documents; सबसे बड़े tenant के पास 1M हैं।
- Sources: uploads और connectors (Google Drive, SharePoint, Confluence)।
- Users chat interface में सवाल पूछते हैं, follow-ups के साथ, और उन्हें source passages के **citations** के साथ जवाब मिलते हैं।
- जवाब सिर्फ़ उन्हीं documents से बनते हैं जिन्हें source system में user देख सकता है।

**Non-functional**
- **Freshness**: edits 15 minutes के अंदर searchable हों; **deletions और permission revocations 5 minutes के अंदर** (यह security requirement है, इसलिए ज़्यादा strict है)।
- **Languages**: English और Hindi documents, scanned Hindi PDFs भी; users Romanized Hindi ("Hinglish") में भी type करते हैं।
- **Latency**: p95 time to first token 2 seconds से कम।
- **Quality**: grounded जवाब; अंदाज़ा लगाने के बजाय "I don't know" बोलना।
- **Cost**: per query एक target budget, जो business के साथ तय हो।

## Step 2: Estimates

| Quantity | Calculation | Result | तो… |
|---|---|---|---|
| Corpus tokens | 10M docs × ~2,500 tokens (लगभग 4 pages) | **25B tokens** | |
| Chunks | ~500-token chunks, ~10% overlap के साथ ≈ 5.5 per doc | **~55M chunks** | |
| Embedding backfill cost | ~27.5B tokens × $0.02 per 1M (illustrative small model) | **~$550** एक बार (~$3.6k, $0.13 per 1M पर) | Cost problem नहीं है |
| Embedding backfill time | 27.5B ÷ 5M tokens/min | **~5,500 min ≈ 4 दिन** (~19 दिन, 1M TPM पर) | Rate limits असली problem हैं: batch APIs, ज़्यादा quota, या self-hosted embedder |
| Raw vectors | 55M × 1,024 dims × 4 bytes (float32) | **~225 GB** (~340 GB, 1,536 dims पर) | एक node की RAM में आराम से fit नहीं होता |
| HNSW graph | base layer पर ~32 neighbour links per vector (M=16) × 4–8 bytes | **~7–14 GB** extra | |
| Quantized vectors | int8 = 4x छोटा; binary = 32x छोटा | **~56 GB** int8, **~7 GB** binary | Quantize करें, फिर top candidates को full precision पर rescore करें |
| Queries | 200k users × 5/day = 1M/day | **~12 QPS avg, ~40 peak** | Query volume मामूली है |
| Tokens per query | ~4,000 context (8 chunks) + ~600 instructions + ~400 history in; ~400 out | **~5,000 in, ~400 out** | |
| Generation cost/day | 5B in + 0.4B out, $0.15 / $0.60 per 1M पर | **~$1k/day** | |
| वही, frontier model के साथ | $3 / $15 per 1M पर | **~$21k/day** | Model routing एक 20x lever है |
| Steady-state ingestion | रोज़ ~1% docs बदलते हैं ≈ 250M tokens/day embed करने हैं | **~$5/day** | सिर्फ़ बदले हुए chunks को re-embed करने से यह बहुत छोटा रहता है |

(Prices illustrative हैं; interview में बोलें "assuming roughly these prices"।)

मुख्य बात: **running cost में generation सबसे बड़ा है, infrastructure में vector memory सबसे बड़ी है, और backfill time में rate limits सबसे बड़े हैं।** इनमें से हर एक आगे deep dive बनता है।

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

Tenant और user की identity auth token से आती है, request body से कभी नहीं।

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

Metadata store (Postgres) document status और permissions का source of truth है; vector और keyword indexes इसी से derive होते हैं और दोबारा बनाए जा सकते हैं।

## Step 5: High-level design

**Ingestion path** (asynchronous, throughput पर focus):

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

**Query path** (synchronous, latency पर focus):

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

### Deep dive 1: ऐसी ingestion जो incremental, idempotent और deletion-safe हो

**Change detection.** जहाँ available हो, connectors source का change feed या webhooks use करते हैं (Drive और SharePoint दोनों change या delta APIs देते हैं), और fallback के तौर पर modified time या ETag पर polling। हर change एक event `{tenant_id, doc_id, source_version, change_type}` बनता है, जो tenant और document के हिसाब से partitioned queue पर जाता है, ताकि एक document के events क्रम से process हों। **Permission changes और deletions एक अलग high-priority queue पर जाते हैं**, क्योंकि उनका SLA ज़्यादा tight है।

**Parse.** जहाँ PDF का text layer हो, वहाँ उसे use करें; scanned pages पहचानें (text layer नहीं है, या garbage text है) और उन्हें OCR पर भेजें। Tables और headings निकालें ताकि chunking structure का ध्यान रख सके। हर document या section की language detect करें, और Devanagari text के लिए Unicode normalize करें।

**Chunk.** Structure (sections, headings) पर split करें, target कुछ सौ tokens का और ~10–15% overlap, और हर chunk के आगे document title और section path जोड़ें ("contextual headers") ताकि chunk अकेले भी समझ आए।

**Embed.** Workers एक request में कई chunks batch करते हैं और provider की TPM limit के हिसाब से token bucket से अपनी speed control करते हैं। Model call करने से पहले content hash और model version से **embedding cache** check करें: 50-page document के एक section में edit हो, तो सिर्फ़ बदले हुए chunks ही re-embed होते हैं।

**Idempotent upsert.** Chunk IDs deterministic हैं (`doc_id:version:index`), इसलिए event replay होने पर duplicate नहीं बनता, overwrite होता है। Document आधा पुराना और आधा नया न रहे, इसके लिए पहले new version के सारे chunks लिखें, फिर metadata store में `active_version` flip करें, फिर पुराने version के chunks delete करें। इस छोटे overlap के दौरान queries active version से filter या deduplicate करती हैं।

**Deletions** को 5-minute SLA पूरा करना है, चाहे index busy हो। पहले tombstone करें: metadata store और index payload में document को deleted mark करें (यह सस्ता filter है), ताकि वह seconds में results से गायब हो जाए। फिर दोनों indexes से उसके chunks asynchronously hard-delete करें, और verify करें, क्योंकि "right to be forgotten" requests के लिए proof चाहिए।

**Embedding model बदलने** का मतलब है सब कुछ re-embed करना, क्योंकि query vectors और document vectors एक ही model से आने चाहिए। पुराने index के साथ-साथ नया index बनाएँ, backfill करें, golden set और shadow traffic पर दोनों को evaluate करें, फिर switch करें।

### Deep dive 2: इस scale पर vector storage

| | Postgres में pgvector | Dedicated vector database |
|---|---|---|
| Sweet spot | Per instance कुछ करोड़ (low tens of millions) vectors तक, अगर index RAM में fit हो | सैकड़ों millions और उससे ऊपर |
| Strengths | एक ही system; metadata और ACLs के साथ SQL joins; transactions; जाना-पहचाना ops | Built-in sharding और replication; filter-aware search; built-in quantization |
| Filtering | पहले index scan फिर filter, इसलिए selective filters k से कम results दे सकते हैं (नए versions में मदद के लिए iterative scans आए हैं) | Payload या metadata indexes, ANN search के साथ integrated |
| Costs | बड़े scale पर index builds slow और memory-hungry होते हैं | चलाने या pay करने के लिए एक और system |

~55M chunks और ~250 GB float32 vectors पर, एक single Postgres instance खिंचा हुआ होगा। मैं **tenant के हिसाब से sharded एक dedicated vector store** use करूँगा: बड़े tenants को अपना shard या collection मिलता है, और छोटे tenants shards share करते हैं, एक mandatory `tenant_id` filter के साथ जो payload index पर टिका है। तब query सारे shards पर scatter होने के बजाय एक shard पर जाती है। Replicas read throughput और availability देते हैं। Memory में vectors int8 या binary में रखें और full-precision vectors disk पर रखें ताकि top candidates को rescore कर सकें; इससे memory 4–32x कम होती है और recall थोड़ा ही गिरता है, जिसे आप golden set पर confirm करते हैं।

अगर ज़्यादातर tenants छोटे हैं, team Postgres अच्छे से चलाती है, और आप tenant के हिसाब से partition करते हैं, तो pgvector अब भी अच्छा जवाब है। किसी एक को winner घोषित करने से बेहतर है यह बताना कि आप कब कौन सा चुनेंगे।

:::interview[Storage trade-off कैसे बोलें]
"At around 55 million chunks, raw float32 vectors are about 225 GB before the graph overhead, so the index doesn't fit comfortably on one machine. I'd shard by tenant so a query only touches one shard, quantize to int8 in memory and rescore the top candidates at full precision, and verify on our golden set that recall@10 doesn't drop meaningfully. If the corpus were a few million chunks, I'd keep it in Postgres with pgvector, because joining with document metadata and ACLs in SQL is a real simplicity win."
:::

### Deep dive 3: multi-tenancy और access control

**Tenant isolation** पर कोई समझौता नहीं: tenant ID auth token से आता है और हर search पर server-side mandatory filter के तौर पर लगता है, या tenants को physically अपने-अपने collections में अलग किया जाता है (सबसे मज़बूत isolation, और tenant delete करना बहुत आसान हो जाता है)।

**Document permissions** के दो classic designs हैं:

| | Early binding (index में ACLs) | Late binding (query time पर check) |
|---|---|---|
| कैसे | हर chunk अपने allowed users और groups store करता है; search user के groups पर filter करता है | Candidates retrieve करें, फिर source system या permission service से पूछें कि user इनमें से कौन से देख सकता है |
| Query speed | Fast: एक filtered search | Slower: हर candidate पर एक extra check |
| Freshness | Permission changes को document के हर chunk को update करना पड़ता है | हमेशा current |
| Failure mode | Stale ACLs से data leak होता है | Top-k के बाद filter करने से बहुत कम results बच सकते हैं |

Filter-aware search के साथ **early binding** use करें (ताकि narrow permissions पर भी k results मिलें), user की group memberships identity provider से short cache के साथ resolve करें, और 5-minute revocation SLA पूरा करने के लिए ACL change events priority queue पर process करें। सबसे sensitive sources के लिए, model तक पहुँचने से पहले आखिरी कुछ chunks पर एक late-binding check जोड़ें। **ACL propagation lag** को SLI के तौर पर track करें।

:::warning[वो cache जो leak करता है]
Query path में कोई भी cache (response cache, retrieval cache, semantic cache) हो, उसकी key में tenant और user का permission scope होना ज़रूरी है। सिर्फ़ question text पर keyed cache एक user का confidential जवाब मज़े से दूसरे user को दे देगा। Interviewers को यह trap बहुत पसंद है।
:::

### Deep dive 4: query path और उसका latency budget

| Step | p95 budget |
|---|---|
| Tenant और groups resolve करना (cached) | ~20 ms |
| Small model से query rewrite (simple first-turn सवालों के लिए skip करें) | ~300 ms |
| Query embed करना | ~50–100 ms |
| Vector और BM25 search parallel में, हर एक से top ~50, ACL-filtered | ~100 ms |
| Reciprocal rank fusion से fuse, cross-encoder से top ~50 rerank | ~150–300 ms |
| LLM time to first token | ~400–800 ms |
| **कुल time to first token** | **~1.1–1.6 s** |

- **Rewrite**: recent history use करके follow-up ("what about for contractors?") को standalone query में बदलें, ताकि retrieval conversation पर निर्भर न रहे।
- **Hybrid retrieval**: BM25 exact terms पकड़ता है (IDs, codes, names, rare Hindi terms जिन्हें embedding model ठीक से handle नहीं करता); vectors paraphrases पकड़ते हैं। **Reciprocal rank fusion** lists को rank से combine करता है, score = Σ 1/(60 + rank), comparable scores की ज़रूरत के बिना।
- **Rerank**: cross-encoder query और chunk को साथ पढ़ता है, इसलिए यह embedding similarity से कहीं ज़्यादा accurate है; इसकी cost candidates की संख्या के साथ बढ़ती है, इसलिए ~50 rerank करें, ~8 रखें।
- **Citations के साथ generate**: prompt में chunks को number करें, model से उन्हें cite करवाएँ, और बाद में verify करें कि हर cited ID सच में दिया गया था। अगर top reranker score एक threshold से नीचे है, तो अंदाज़ा लगाने के बजाय जवाब दें "I couldn't find this in your documents"।
- **Guardrails**: prompt injection और off-topic requests के लिए input check (intent router यह सस्ते में करता है), retrieved text को instructions नहीं बल्कि data मानना (documents में injected instructions हो सकते हैं), और PII और ungrounded claims के लिए output checks, जो sample पर या high-risk tenants पर चलें। देखें [LLM safety और observability](lesson:llm-safety-observability)।

**Multilingual details**: ऐसा embedding model चुनें जिसकी multilingual performance मज़बूत हो, और leaderboard पर भरोसा करने के बजाय उसे Hindi golden set पर check करें। BM25 के लिए Hindi analyzer configure करें। Romanized Hindi queries को handle करने के लिए rewrite step से एक Devanagari version भी बनवाएँ। Extra tokens का budget रखें: Hindi text में आमतौर पर उसी English content से काफ़ी ज़्यादा tokens लगते हैं, इसलिए अपने tokenizer से measure करें।

::video{id="w9u11ioHGA0" title="Layering every technique in RAG, one query at a time — AI Engineer (David Karam, Pi Labs)"}

### Deep dive 5: caching

- **Provider prompt caching**: prompt का static हिस्सा (system instructions, tool definitions) पहले रखें, ताकि provider उसे discount पर reuse कर सके।
- **Query embedding cache**: repeated queries embedding call skip कर देती हैं।
- **Exact response cache**: key = tenant + normalized question + permission-scope hash + index version, short TTL के साथ। Re-indexing पर index version bump करने से यह invalidate हो जाता है।
- **Semantic caching** (*मिलते-जुलते* सवालों के जवाब reuse करना) RAG में risky है: मिलते-जुलते शब्दों वाले सवालों के जवाब अलग हो सकते हैं, और यह ऊपर वाले leak risk को कई गुना बढ़ा देता है। इसे सिर्फ़ tenant-wide FAQ जैसे content के लिए, high similarity threshold के साथ use करें।

### Deep dive 6: evals और monitoring

**Offline**, कोई भी change ship होने से पहले (chunking, embedding model, reranker, prompt, generation model):
- हर language और tenant segment के लिए एक **golden set**: सवाल, relevant documents या chunks के IDs, और reference answers। कुछ सौ से शुरू करें; असली failures से इसे बढ़ाते जाएँ।
- **Retrieval metrics**: recall@k, MRR, nDCG। **Answer metrics**: faithfulness (क्या हर claim cited chunks से supported है?), answer relevance, citation precision, जिन्हें एक LLM judge score करता है जिसे आपने human labels के against calibrate किया है।
- इसे CI में चलाएँ और regressions block करें। देखें [evals in practice](lesson:evals-in-practice) और [eval metrics](lesson:evals-metrics)।

**Online**, production में:
- Explicit feedback (thumbs, comments) और implicit signals: citation clicks, "no answer" rate, दोबारा शब्द बदलकर पूछे गए follow-ups, humans तक escalations।
- 1–5% traces sample करके asynchronous judge scoring, tenant और language के हिसाब से breakdown के साथ।
- **Retrieval drift**: top reranker scores का distribution, answer threshold से नीचे वाली queries का हिस्सा, ACL filtering के बाद कुछ न लौटाने वाली queries, और **index freshness lag** (source change से searchable होने तक) को latency के साथ SLI के तौर पर देखें।

## Step 7: Failure modes और cost controls

| Failure | Effect | Mitigation |
|---|---|---|
| Embedding provider down या throttled | Ingestion backlog; query embedding fail | Queues ingestion को absorb कर लेती हैं; queries के लिए *उसी* model का second deployment रखें, या BM25-only जवाबों पर fall back करें |
| Vector shard unavailable | कुछ tenants के results गायब | Replicas; notice के साथ partial results लौटाएँ |
| ACL sync lag | Users ऐसे documents देखते हैं जो उन्हें नहीं देखने चाहिए | Revocations के लिए priority queue; alerts के साथ lag SLI; sensitive sources के लिए late check |
| Parser या OCR failure | Documents चुपचाप गायब | Per-document status, DLQ, per tenant coverage dashboards |
| Documents के अंदर prompt injection | Manipulated जवाब | Context को data मानें, उसे delimit करें, इस flow में side-effect वाले tools नहीं, output checks |
| LLM provider outage | कोई जवाब नहीं | Fallback model या region वाला gateway |
| एक बहुत बड़ा tenant | Noisy neighbour | Dedicated shards, per-tenant rate limits और quotas |
| Cost runaway | Budget खत्म | Per-tenant budgets, cost per query पर alerts |

**Cost levers, impact के क्रम में**: आसान सवालों को small model पर route करें (intent या complexity router); context cap करें (reranking के बाद कम लेकिन बेहतर chunks); static prompt prefixes और repeated answers cache करें; बिना बदले chunks को कभी re-embed न करें; backfills को discounted batch APIs से batch करें; vectors quantize करें और cold tenants को disk-based या object-storage-backed indexes पर ले जाएँ।

:::yourwork[आपका MeitY RAG और Friday, scale पर]
आपके MeitY conversational RAG में intent router है और यह multi-turn conversations handle करता है, जो ऊपर वाले query path से map होते हैं। अपने code में check करें कि follow-ups को standalone queries में rewrite किया गया था या history जैसी की तैसी append की गई थी, और जो सच है वही बोलें। Interview में, आपने जो बनाया उसे उसके असली corpus size पर describe करें (number पता होना चाहिए), फिर बताएँ कि 10M documents पर क्या बदलता है: hybrid search और reranking, tenant sharding, ACL filtering, incremental indexing और CI में golden-set eval। Friday की pgvector memory इसका अच्छा example है कि pgvector कब सही choice है, और इस lesson के numbers दिखाते हैं कि वह कहाँ सही नहीं रहता। आपका [flagship RAG build](guide:flagship-rag) वह जगह है जहाँ आप इनमें से कई claims खुद measure कर सकते हैं।
:::

## खुद को जाँचें

:::question[10M documents पर RAG के back-of-envelope numbers समझाइए।]
लगभग 2,500 tokens per document पर यह 25B tokens है, यानी overlap के साथ 500 tokens के लगभग 55M chunks। इसे एक बार embed करना small embedding model के साथ सिर्फ़ कुछ सौ dollars का है, लेकिन कुछ million tokens per minute के quota पर इसमें दिन लगते हैं, इसलिए असली constraint rate limits हैं। 1,024 float32 dimensions पर vectors लगभग 225 GB हैं, जो एक node की RAM के लिए बहुत बड़ा है, इसलिए मैं shard और quantize करता हूँ। रोज़ 10 लाख queries और हर एक में 5,000 input tokens के साथ, running cost में generation सबसे बड़ा है, इसलिए model choice और routing सबसे ज़्यादा मायने रखते हैं।
:::

:::question[सब कुछ re-embed किए बिना index को fresh कैसे रखेंगे?]
मैं source change feeds या webhooks से changes detect करता हूँ, fallback के तौर पर polling, और उन्हें हर document के लिए क्रम से process करता हूँ। मैं हर chunk के content का hash बनाता हूँ और content hash और model version पर keyed embedding cache रखता हूँ, ताकि सिर्फ़ बदले हुए chunks re-embed हों। Chunk IDs deterministic हैं, इसलिए replays idempotent हैं, और मैं पुराना version delete करने से पहले नया version लिखता हूँ ताकि कोई document कभी आधा-indexed न रहे।
:::

:::question[Deletions और permission revocations को जल्दी कैसे handle करेंगे?]
वे tighter SLA वाली एक अलग high-priority queue पर जाते हैं। मैं तुरंत tombstone करता हूँ, यानी metadata store और index payload में document को deleted mark करता हूँ या उसका ACL update करता हूँ, ताकि वह seconds में results से हट जाए। Vector और keyword indexes से physical delete asynchronously होता है और verify किया जाता है। मैं ACL propagation lag को SLI के तौर पर monitor करता हूँ।
:::

:::question[Early-binding या late-binding access control: आप कौन सा चुनेंगे?]
Early binding हर chunk पर allowed principals store करता है और search के दौरान filter करता है, जो fast है लेकिन permission changes को हर chunk update करना पड़ता है। Late binding query time पर source से permissions check करता है, जो हमेशा सही है लेकिन slower है और top-k के बाद बहुत कम results छोड़ सकता है। मैं filter-aware search और fast revocation processing के साथ early binding use करूँगा, और सबसे sensitive sources के लिए आखिरी chunks पर एक late check।
:::

:::question[इस scale पर pgvector या dedicated vector database?]
55M chunks और लगभग 250 GB raw vectors पर, मैं tenant के हिसाब से sharded dedicated vector store use करूँगा, quantization और full-precision rescoring के साथ। pgvector कुछ करोड़ (low tens of millions) vectors तक बेहतरीन है जब index RAM में fit हो, खासकर जब SQL में metadata और ACL joins मायने रखते हों। यहाँ उसकी कमज़ोरी selective filtering है, जो k से कम results दे सकती है, और इस scale पर memory और build time।
:::

:::question[सिर्फ़ vector search के बजाय hybrid search और reranking क्यों?]
Vector search paraphrase handle करता है लेकिन IDs, codes, names और कुछ Hindi terms जैसे exact tokens miss कर देता है। BM25 इन्हें पकड़ता है। मैं दोनों lists को reciprocal rank fusion से fuse करता हूँ, फिर top 50 को cross-encoder से rerank करता हूँ, जो query और passage को साथ पढ़ता है और कहीं ज़्यादा accurate है, और prompt के लिए लगभग 8 रखता हूँ।
:::

:::question[इस system को evaluate और monitor कैसे करेंगे?]
Offline, हर language और tenant segment के लिए golden set, relevant chunk IDs और reference answers के साथ: retrieval के लिए recall@k और MRR, और human labels के against calibrated LLM judge से faithfulness और citation precision, जो regressions block करने के लिए CI में चलते हैं। Online, feedback और implicit signals जैसे "no answer" rate और rephrases, asynchronously score किए गए sampled traces, और drift signals जैसे reranker score distributions और index freshness lag।
:::

:::question[Multi-tenant RAG system में caching में क्या खतरा है?]
अगर cache key में tenant और user का permission scope नहीं है, तो cache एक user का confidential जवाब दूसरे को दे सकता है। इसलिए हर cache key में tenant, permission scope और index version होता है। Semantic caching खास तौर पर risky है क्योंकि मिलते-जुलते सवालों के जवाब अलग हो सकते हैं, इसलिए मैं इसे tenant-wide FAQ content तक सीमित रखूँगा।
:::

:::question[अगर आपका embedding provider down हो जाए तो क्या होगा?]
Ingestion बस queue में जमा होता रहता है और बाद में catch up कर लेता है। Queries मुश्किल हैं, क्योंकि query को उसी model से embed करना ज़रूरी है जिससे documents हुए; मैं दूसरे embedding model पर switch नहीं कर सकता। इसलिए मैं उसी model का second deployment रखूँगा, या query embedder self-host करूँगा, और दोनों fail हों तो notice के साथ BM25-only retrieval पर fall back करूँगा।
:::

:::question[मुख्य cost levers कौन से हैं?]
Generation सबसे बड़ा है, इसलिए: simple सवालों को small model पर route करें, अच्छी reranking से context छोटा रखें, static prompt prefixes और repeated answers cache करें, और per-tenant budgets set करें। Indexing की तरफ़, बिना बदले chunks को कभी re-embed न करें, backfills के लिए batch APIs use करें, और vectors quantize करें या cold tenants को सस्ते disk-based storage पर ले जाएँ।
:::

## बोलकर बताइए

1. पूरी estimates table memory से चार minutes में बनाएँ: tokens, chunks, embedding cost और time, vector memory, QPS, tokens per query, cost per day।
2. एक काल्पनिक security reviewer को समझाएँ कि revoke हुआ user पाँच minutes के अंदर document देखना कैसे बंद करता है।
3. Query path को उसके latency budget के साथ present करें, फिर इसका जवाब दें: "Your p95 time to first token is 3 seconds. Where do you look first?"
