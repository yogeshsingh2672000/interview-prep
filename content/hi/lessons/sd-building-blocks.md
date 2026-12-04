---
title: System Design के Building Blocks
summary: Standard components (load balancers, caches, replicas, shards, queues, rate limiters, APIs, real-time transports, object storage, observability) को इतना अच्छे से जानिए कि आप एक चुन सकें, उसे justify कर सकें, और बता सकें कि वो कैसे fail होता है।
week: 11
order: 2
minutes: 32
tags: [system-design, caching, databases, queues, apis, real-time]
source_hash: 90c52ee80fa9
---

## इस lesson को कैसे use करें

हर design करीब पंद्रह building blocks से मिलकर बनता है। हर एक के लिए जानिए कि **वो क्या करता है**, **उसकी ज़रूरत कब पड़ती है**, और **वो कैसे fail होता है**। Interviewers शायद ही कभी पूछते हैं "load balancer क्या होता है?"; वो पूछते हैं "ये यहाँ क्यों है, और जब ये टूटेगा तो क्या होगा?"

## DNS और CDNs

**DNS** एक name को IP address में बदलता है। दो properties मायने रखती हैं। **TTL**: resolvers जवाब को उतने समय तक cache करते हैं, तो कम TTL (मान लीजिए 60 s) से failover जल्दी होता है, बदले में lookups ज़्यादा होते हैं। **Smart routing**: managed DNS (Route 53, Cloudflare) geography या latency के हिसाब से जवाब दे सकता है और unhealthy region को लौटाना बंद कर सकता है — ये सबसे आसान multi-region failover है।

**CDN** users के पास बने edge caches का network है, जो origin के `Cache-Control` headers के हिसाब से static assets और shared API responses serve करता है। इसका failure mode staleness है, इसलिए versioned asset names (`app.3f9a1c.js`) या explicit invalidation इस्तेमाल कीजिए।

## Load balancers

Load balancer requests को instances में बाँटता है, unhealthy instances को हटाता है, और clients को एक stable address देता है।

| | L4 (transport) | L7 (application) |
|---|---|---|
| क्या देखता है | IP addresses, ports, TCP/UDP | HTTP: paths, headers, cookies |
| क्या कर सकता है | Connections forward करना, बहुत तेज़ | Path routing (`/api` vs `/static`), TLS termination, header-based routing, retries |
| AWS example | Network Load Balancer | Application Load Balancer |
| कब use करें | Raw throughput, non-HTTP protocols, long-lived TCP | ज़्यादातर web APIs और microservices |

**Algorithms**: round robin (एक जैसे servers), weighted round robin (अलग-अलग size), least connections (लंबी या असमान requests, जैसे LLM streams), IP hash या consistent hashing (per-user caches के लिए sticky routing), और "power of two choices" (random से दो चुनो, कम loaded वाला use करो; global least-connections जितना ही अच्छा, और काफ़ी सस्ता)।

**Health checks**: active checks `/health` को poll करते हैं; passive checks errors लौटाने वाले instances को बाहर निकाल देते हैं। **Liveness** (process चल रहा है) और **readiness** (serve करने लायक है: DB connected, model loaded) में फ़र्क कीजिए। **Connection draining** deploys के दौरान in-flight requests को पूरा होने देता है।

## Stateless services और horizontal scaling

कोई service **stateless** तब है जब कोई भी user state instance की memory में नहीं रहता: sessions Redis या signed token में जाते हैं, files object storage में, data database में। तब कोई भी instance कोई भी request serve कर सकता है, और आप instances जोड़कर **horizontally** scale करते हैं — CPU, request rate या queue depth के हिसाब से automatically। **Vertical** scaling (बड़ी machine) databases के लिए सही पहला कदम है, लेकिन उसकी एक ceiling है। Interview में बोलिए: "app tier stateless है, तो वो horizontally scale होता है; scaling की असली मुश्किल data tier है।"

## Caching

Cache महँगे काम के results को उस जगह के करीब रखता है जहाँ उनकी ज़रूरत है। Caches हर layer पर होते हैं: browser, CDN, in-process memory, Redis जैसा distributed cache, और database का अपना buffer cache।

::video{id="dGAgxozNWFE" title="Cache Systems Every Developer Should Know — ByteByteGo"}

### Patterns

| Pattern | Read | Write | किसके लिए अच्छा | Risk |
|---|---|---|---|---|
| Cache-aside (lazy) | App cache check करता है; miss पर DB पढ़कर cache भरता है | App DB में लिखता है, फिर cache key delete करता है | ज़्यादातर read-heavy APIs के लिए default | Expiry के बाद पहला read धीमा; stampedes |
| Read-through | Miss पर cache library DB से load करती है | (किसी write pattern के साथ जोड़ा जाता है) | App code simple रहता है | Cache-aside जैसा ही |
| Write-through | Reads warm cache पर जाते हैं | Cache और DB दोनों में synchronously लिखो | Write के तुरंत बाद पढ़ा जाने वाला data | Writes धीमे; ऐसा data भी cache होता है जो कभी पढ़ा नहीं जाता |
| Write-back (write-behind) | Reads cache पर जाते हैं | Cache में लिखो; बाद में DB में flush करो | बहुत write-heavy counters | Flush से पहले cache मर जाए तो data loss |
| Write-around | Cache-aside जैसे reads | सिर्फ़ DB में लिखो | ऐसा data जो दोबारा कम पढ़ा जाता है | Writes के तुरंत बाद misses |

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

### TTLs और invalidation

हर cache entry का एक **TTL** होना चाहिए, भले ही आप explicitly invalidate भी करते हों: invalidation fail होने पर data कितना stale हो सकता है, उसकी एक सीमा बन जाती है। **Jitter** जोड़िए (TTL ± 10%) ताकि साथ में लिखी गई keys सब एक साथ expire न हों।

Invalidation के लिए, **write पर key को update करने के बजाय delete कीजिए**। अगर दो writers cache update करने की race में हों, तो पुरानी value जीत सकती है और वहीं पड़ी रह सकती है; delete करने से अगला reader fresh data load करता है। Lists या derived data के लिए, **versioned keys** (`feed:v17:user:42`) से आप हर key ढूँढने के बजाय बस version बढ़ा देते हैं।

### Stampedes और hot keys

**Cache stampede** (thundering herd) तब होता है जब कोई popular key expire होती है और हज़ारों requests एक साथ miss करके database पर टूट पड़ती हैं। Fixes: **request coalescing** (सिर्फ़ एक request recompute करती है; बाकी उसका इंतज़ार करती हैं — इसे कभी-कभी single-flight कहते हैं), recomputation के आसपास Redis में एक छोटा **lock**, **stale-while-revalidate** (एक request refresh करे तब तक पुरानी value serve करो), और expiry से पहले **early probabilistic refresh**।

**Hot key** वो key है जो इतनी बार पढ़ी जाती है कि एक Redis node saturate हो जाता है। Fixes: Redis के आगे एक छोटा in-process cache (1–5 seconds का भी बहुत मदद करता है), या key को कई नामों से replicate करो और random एक पढ़ो।

### Redis एक paragraph में

Redis एक in-memory store है जिसमें rich types हैं: strings, hashes, sets, sorted sets (leaderboards, sliding-window limits), streams और pub/sub। Commands एक-एक करके execute होते हैं, तो हर command और हर Lua script atomic है — इसीलिए counters और rate limiters के लिए ये standard जगह है। ये persist और replicate कर सकता है, लेकिन जब तक आपने जानबूझकर इसे store की तरह configure न किया हो, इसे cache ही मानिए। Redis Cluster 16,384 hash slots को nodes में बाँटता है।

## Scale पर databases

Relational database को इस order में scale कीजिए, और order ज़ोर से बोलिए: **indexes और query fixes → connection pooling → vertical scaling → caching → read replicas → partitioning → sharding**। हर step complexity बढ़ाता है, इसलिए उसे तभी लीजिए जब numbers कहें।

**Connection pooling।** हर Postgres connection एक server process है, इसलिए database सैकड़ों connections संभालता है, दसियों हज़ार नहीं। Serverless functions जो हर बार एक connection खोलती हैं, spike में इसे ख़त्म कर सकती हैं; एक pooler (PgBouncer, या AWS पर RDS Proxy) कई clients को कुछ ही connections पर multiplex करता है।

**Read replicas।** Primary अपने changes replicas को stream करता है, जो reads serve करते हैं। Asynchronous replication में **replication lag** होता है: आमतौर पर milliseconds, load में seconds। Classic bug: user अपनी profile edit करता है, refresh करता है, और पुरानी value दिखती है। Fixes: user के write के बाद थोड़ी देर उसका अपना data primary से पढ़िए, या सिर्फ़ उस replica से पढ़िए जो उसके write की log position तक पहुँच चुका हो।

**Partitioning vs sharding।** Partitioning एक table को एक ही database के अंदर बाँटता है (`messages` को month के हिसाब से), जिससे indexes छोटे रहते हैं और पुराना data drop करना सस्ता हो जाता है। Sharding data को *अलग-अलग servers* पर बाँटता है। इससे write ceiling बढ़ती है, लेकिन cross-shard joins, cross-shard transactions और आसान schema changes की कीमत चुकानी पड़ती है।

| Sharding strategy | कैसे काम करती है | ताकत | कमज़ोरी |
|---|---|---|---|
| Range | हर shard पर key ranges (A–F, या date से) | Range scans efficient | Hot spots (सारे नए writes latest range पर जाते हैं) |
| Hash | hash(key) shard चुनता है | बराबर फैलाव | Range queries हर shard पर जाती हैं |
| Directory | एक lookup table key को shard से map करती है | Individual tenants को आज़ादी से move कर सकते हैं | Directory एक critical dependency बन जाती है |
| Geographic | User region के हिसाब से | Latency, data residency | वो users जो region बदलते हैं या regions के पार interact करते हैं |

**Shard key चुनना** ही असली decision है। आपको high cardinality, बराबर load, और ये property चाहिए कि ज़्यादातर queries एक ही shard को छुएँ। Chat app के लिए `conversation_id` अच्छा है: messages conversation के हिसाब से पढ़े जाते हैं। User-centric apps के लिए `user_id` आम है; B2B SaaS के लिए `tenant_id`।

**Hot keys** (कोई celebrity, कोई बहुत बड़ा tenant) बराबर distribution को तोड़ देती हैं। बड़े (whale) tenants को उनका अपना shard दीजिए, hot key के writes को sub-keys (`post:9:likes#0` … `#9`) पर फैलाइए और read पर जोड़ लीजिए, या aggressively cache कीजिए।

**Consistent hashing।** `hash(key) mod N` में एक server जोड़ने पर लगभग हर key remap हो जाती है — caches के लिए ये तबाही है। Consistent hashing servers और keys को एक ring पर रखता है; हर key clockwise अगले server की होती है, तो server जोड़ने या हटाने पर सिर्फ़ करीब 1/N keys move होती हैं। **Virtual nodes** (हर server ring पर कई points पर) load को बराबर करते हैं। Distributed caches, Cassandra और DynamoDB-style systems इसे use करते हैं।

::video{id="UF9Iqmg94tk" title="Consistent Hashing | Algorithms You Should Know #1 — ByteByteGo"}

## SQL vs NoSQL

| Store | Model | कब चुनें | कब बचें |
|---|---|---|---|
| Postgres / MySQL | Relational, ACID | Default choice: relationships, transactions, ad hoc queries | एक primary से ज़्यादा भारी write volume, और कोई साफ़ shard key नहीं |
| DynamoDB | Key-value / wide-column, managed | पहले से पता access patterns, किसी भी scale पर predictable latency के साथ | Ad hoc queries, कई तरफ़ा joins |
| MongoDB | Documents | Nested, बदलते shape वाले records जो पूरे के पूरे पढ़े जाते हैं | भारी cross-document transactions |
| Cassandra | Wide-column, leaderless | बहुत ज़्यादा write throughput, time-series, multi-region | Strong consistency या flexible queries |
| Redis | In-memory structures | Caches, counters, rate limits, presence, queues | Primary durable store (आमतौर पर) |
| OpenSearch / Elasticsearch | Inverted index | Full-text और log search, BM25 | Source of truth |
| Vector DB / pgvector | ANN indexes | Embedding similarity search | बाकी सब कुछ |

Interview का नियम: **Postgres से शुरू कीजिए और वो access pattern बताइए जिसकी वजह से आप उसे छोड़ेंगे**। NoSQL stores में आपको tables पहले से queries के हिसाब से design करनी पड़ती हैं; [NoSQL modeling](lesson:db-modeling-nosql) देखिए, और transaction guarantees के लिए [transactions और isolation](lesson:db-transactions-isolation)।

## Message queues और streams

Queues producers को consumers से decouple करती हैं: API काम को जल्दी accept कर लेता है और workers उसे अपनी रफ़्तार से process करते हैं। इससे spikes absorb होते हैं, और दोनों तरफ़ अलग-अलग scale और fail कर सकती हैं।

| | Queue (SQS, RabbitMQ) | Log / stream (Kafka, Kinesis) |
|---|---|---|
| Model | Process होने के बाद message delete हो जाता है | एक append-only log; messages retention period तक रखे जाते हैं, चाहे पढ़े गए हों या नहीं |
| Consumers | Competing consumers काम आपस में बाँटते हैं | हर consumer group हर message पढ़ता है; group के अंदर partitions काम बाँटते हैं |
| Ordering | SQS standard: best effort। SQS FIFO: हर message group में | हर partition में, इसलिए partition key सोचकर चुनिए (जैसे user_id) |
| Replay | नहीं | हाँ: group का offset reset कीजिए |
| Parallelism | जितने चाहें consumers जोड़िए | हर group में partition count से capped |
| Typical use | Background jobs, task distribution | कई independent consumers वाले event streams, CDC, analytics |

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

Mental model: **queue एक to-do list है; log एक अख़बार है**। To-do item एक बार होता है और काट दिया जाता है; अख़बार को कई subscribers अपनी रफ़्तार से पढ़ते हैं, और पुराने अंक shelf पर पड़े रहते हैं।

**SQS mechanics।** Receive किया गया message **visibility timeout** तक invisible हो जाता है। अगर consumer उसे delete कर दे, तो काम पूरा; अगर consumer crash हो जाए, तो वो किसी और के लिए फिर से दिखने लगता है। Timeout को अपने worst-case processing time से ज़्यादा रखिए, या काम करते-करते उसे बढ़ाते रहिए।

**Delivery guarantees।** At-most-once में messages खो जाते हैं; at-least-once में duplicate होते हैं; external side effects के पार end-to-end exactly-once होता ही नहीं। असली systems **at-least-once delivery के साथ idempotent consumers** use करते हैं: processed message IDs को unique constraint वाली table में record कीजिए, upserts और conditional writes use कीजिए, या output key को input से derive कीजिए ताकि rerun duplicate बनाने के बजाय overwrite करे।

**Dead-letter queues (DLQs)।** N बार fail होने के बाद (SQS का `maxReceiveCount`), message को DLQ में भेज दीजिए ताकि एक poison message पूरे system को block या बर्बाद न करे। DLQ depth पर alarm लगाइए, inspect कीजिए, fix कीजिए, और messages को वापस **redrive** कीजिए।

::video{id="DU8o-OTeoCc" title="Kafka System Design Deep Dive w/ a Ex-Meta Staff Engineer — Hello Interview"}

## Async workers और backpressure

**Backpressure** एक धीमे downstream को अपने upstream को धीमा करने देता है, ताकि वो डूब न जाए। इसके बिना एक spike हर जगह timeouts बन जाता है।

- **Queue depth और सबसे पुराने message की age पर नज़र रखिए**; workers को इन्हीं पर autoscale कीजिए।
- **Concurrency cap कीजिए** ताकि workers database या model provider की limits पार न कर सकें (Lambda पर, reserved concurrency)।
- **Edge पर load shed कीजिए**, 429 या 503 के साथ `Retry-After`।
- **Exponential backoff और jitter के साथ retry कीजिए** ताकि retries sync होकर नया spike न बना दें।
- **Circuit breakers**: बार-बार failures के बाद, किसी dependency को cool-down तक call करना बंद कीजिए और fail fast कीजिए या fallback पर जाइए।

## Rate limiting

Rate limiters services को abuse और overload से बचाते हैं, और plans व fairness लागू करते हैं।

| Algorithm | Idea | Bursts | Memory | Notes |
|---|---|---|---|---|
| Token bucket | B tokens की bucket r per second से भरती है; हर request एक token लेती है | B तक bursts allow करता है | हर key के लिए दो numbers | आम default (AWS, Stripe-style APIs) |
| Leaky bucket | Requests एक queue से fixed rate पर निकलती हैं | Output को smooth करता है | हर key के लिए एक queue | Fixed-rate downstream को बचाने के लिए अच्छा |
| Fixed window | हर minute bucket में count | Window edges पर 2x तक | एक counter | सबसे simple; edge burst की problem |
| Sliding window log | हर timestamp store करो | Exact | हर request की एक entry | Accurate लेकिन memory-heavy |
| Sliding window counter | Current और previous window counts का weighted mix | लगभग smooth | दो counters | Accuracy और cost का अच्छा balance |

पूरा distributed design, Redis atomicity और LLM gateways के लिए token-based limiter समेत, [classic problems 1](lesson:sd-classic-problems-1) में है।

## CAP और PACELC practical भाषा में

**CAP**: जब कोई network partition आपके nodes को बाँट देता है, तो हर side या तो **requests refuse या delay करती है** (consistency: कोई stale data नहीं पढ़ता) या **जवाब देती रहती है** (availability: जवाब stale हो सकते हैं)। Partitions होते ही हैं, इसलिए "CA" असली option नहीं है; सवाल ये है कि partition के *दौरान* आप क्या करते हैं।

**PACELC** रोज़ का case जोड़ता है: अगर Partitioned है, तो **A** या **C**; **E**lse (वरना), **L**atency या **C**onsistency, क्योंकि failures के बिना भी replicas का इंतज़ार करने में latency लगती है। DynamoDB और Cassandra default रूप से latency वाली side पर हैं (DynamoDB में strongly consistent read optional है और दोगुना महँगा है)। Synchronous replicas वाला Postgres primary consistency वाली side पर बैठता है।

Per feature चुनिए, per system नहीं। Payments, inventory और permissions को consistency चाहिए। Like counts, view counts और presence को availability और low latency चाहिए।

## Consistency models

| Model | Guarantee | Typical implementation |
|---|---|---|
| Strong (linearizable) | हर read को latest committed write दिखता है | Primary से reads; consensus (Raft, Paxos) |
| Read-your-writes | User को हमेशा अपने writes दिखते हैं | Write के बाद अपना data primary से पढ़ो, या write position track करो |
| Monotonic reads | User को data कभी पीछे जाता नहीं दिखता | हर user को एक replica पर pin करो |
| Causal | अगर B, A पर निर्भर है, तो सबको B से पहले A दिखता है | Version vectors; reply कभी अपने message से पहले नहीं दिखता |
| Eventual | Writes रुकने पर replicas एक जैसे हो जाते हैं | Async replicas, DNS, TTL वाले caches |

:::interview[हर feature के लिए consistency चुनना]
"मैं इसे feature के हिसाब से बाँटूँगा। Order placement और payment transaction के साथ primary पर जाते हैं, क्योंकि double-charging या overselling मंज़ूर नहीं। Order history page replicas से पढ़ता है, जो एक second पीछे हो सकते हैं; checkout के तुरंत बाद user confuse न हो, इसके लिए मैं थोड़ी देर तक उसके अपने हाल के orders primary से पढ़ूँगा। Product view counts eventually consistent हैं और queue के through batch होते हैं, क्योंकि कुछ seconds के लिए कुछ गिनती ऊपर-नीचे होने से फ़र्क नहीं पड़ता।"
:::

## API design

**REST basics**: resources के लिए nouns (`/v1/documents/{id}`), actions के लिए verbs, सही status codes (201 created, async काम के लिए 202 accepted, 400, 401, 403, 404, 409 conflict, 429 rate limited)। Internal calls अक्सर gRPC use करती हैं (typed, binary, streaming)।

**Pagination।**

| | Offset (`?page=500&limit=20`) | Cursor / keyset (`?cursor=…&limit=20`) |
|---|---|---|
| Query | `LIMIT 20 OFFSET 10000` | `WHERE (created_at, id) < (:ts, :id) ORDER BY created_at DESC, id DESC LIMIT 20` |
| Deep pages | धीमा: skip की गई rows को scan करके फेंकता है | तेज़: हर बार index seek |
| Concurrent inserts | Items skip या duplicate होते हैं | Stable |
| Page N पर सीधे जाना | हाँ | नहीं |
| किसके लिए | छोटी admin tables | Feeds, messages, कोई भी बड़ी या live list |

Cursor को एक opaque, encoded string की तरह लौटाइए ताकि clients उसके contents पर निर्भर न हो सकें।

**Idempotency keys।** Networks तब भी fail होते हैं जब server काम कर चुका हो लेकिन client तक जवाब न पहुँचा हो, तो clients retry करते हैं। किसी भी non-idempotent operation (payments, message भेजना, job शुरू करना) के लिए client हर logical operation के लिए एक unique value के साथ `Idempotency-Key` header भेजता है। Server key को request hash और response के साथ करीब 24 घंटे store करता है। उसी key के साथ retry को stored response मिलता है, दोबारा action नहीं होता; उसी key के साथ अलग body reject होती है; पहली request चलते-चलते retry आए तो उसे 409 मिलता है या वो इंतज़ार करती है।

**Versioning।** Major version को path में रखिए (`/v1/`); सिर्फ़ additive changes (नए optional fields, नए endpoints) बिना version बढ़ाए ship होते हैं।

**Webhooks** events को customer के URL पर push करते हैं। हर payload को timestamp और body पर HMAC से sign कीजिए; receivers उसे verify करते हैं और replays रोकने के लिए पुराने timestamps reject करते हैं। घंटों तक backoff के साथ retry कीजिए, deduplication के लिए event ID डालिए, और ordering का वादा मत कीजिए। Receivers को तुरंत 2xx लौटाना चाहिए और asynchronously process करना चाहिए।

## Real-time communication

| Technique | Direction | कैसे | किसके लिए best | किस चीज़ से सावधान |
|---|---|---|---|---|
| Short polling | Client खींचता है | बार-बार HTTP requests | कम बदलने वाला data | बेकार requests; delay interval के बराबर |
| Long polling | Client खींचता है, server इंतज़ार करता है | Data आने या timeout तक server request को रोककर रखता है | जब कुछ और काम न करे तब fallback | हर message पर reconnect का overhead |
| SSE | Server से client | एक लंबा HTTP response, `text/event-stream` | LLM token streaming, live status, notifications | सिर्फ़ एक direction; client normal requests से भेजता है |
| WebSockets | दोनों तरफ़ | HTTP upgrade से एक persistent TCP connection | Chat, collaboration, input वाले live dashboards | Stateful connections से load balancing और deploys मुश्किल होते हैं |
| WebRTC | दोनों तरफ़, peer से या media server के through | UDP media (SRTP), ICE/STUN/TURN से NAT traversal | Sub-second latency वाली voice और video | Complex; signalling और TURN servers चाहिए |

बड़े LLM providers tokens को SSE पर stream करते हैं, और browser तक answer stream करने के लिए आमतौर पर यही सही है। WebSockets तब fit होते हैं जब client भी लगातार भेजता है (chat, typing indicators)। Audio के लिए, packet loss पर TCP retransmissions delay बढ़ाते हैं, इसलिए WebRTC UDP use करता है और loss को सह लेता है।

दो से ज़्यादा participants होने पर WebRTC आमतौर पर एक **SFU** (selective forwarding unit) से होकर जाता है — एक server जो हर participant का media बिना decode किए बाकियों को forward करता है। **LiveKit एक open-source WebRTC SFU है**: clients WebSocket पर signal करते हैं, media WebRTC पर भेजते हैं, और एक AI agent room में एक और participant की तरह join करता है।

:::yourwork[आपके अपने stack में real-time]
Tern interview platform LiveKit पर बना है, तो आप experience से बता सकते हैं कि voice को WebSockets के बजाय WebRTC क्यों चाहिए (UDP, loss tolerance, jitter buffers) और एक agent room में participant की तरह कैसे join करता है। अगर आपका MeitY RAG या Friday browser तक tokens stream करता था, तो ये बताने के लिए तैयार रहिए कि उसने SSE use किया या WebSockets, और क्यों। दोनों में से कुछ भी claim करने से पहले code check कर लीजिए।
:::

## Object storage और presigned URLs

Object storage (S3, GCS, Azure Blob) immutable objects को key से store करता है। ये सस्ता है, practically unlimited है, eleven nines durability के लिए design किया गया है, और S3 अब strong read-after-write consistency देता है। ये file system नहीं है: in-place partial updates नहीं होते, और scale पर listing धीमी होती है।

**Presigned URLs** थोड़े समय के signed URLs हैं जो आपका API generate करता है ताकि clients सीधे upload या download करें, और बड़ी files कभी आपके servers से होकर न गुज़रें। इन्हें constrain कीजिए: expiry कुछ मिनटों में, key जो आपके server ने चुनी हो, content type। बड़ी files के लिए **multipart upload** (parallel, resumable), पुराने objects को tier या delete करने के लिए **lifecycle rules**, और processing trigger करने के लिए **event notifications** use कीजिए।

:::warning[Upload पर भरोसा करना]
Presigned upload का मतलब है कि client ने ऐसे bytes भेजे जो आपने check नहीं किए। Upload के बाद validate कीजिए: file size, file के magic bytes से असली type (extension से नहीं), malware scanning, और उसके बाद ही object को quarantine prefix से trusted वाले में move कीजिए।
:::

## Observability

**Metrics** सस्ते numeric time series हैं। Services के लिए **RED** track कीजिए (rate, errors, duration p50/p95/p99 के रूप में); resources के लिए **USE** (utilization, saturation, errors)। **Logs** structured JSON events हैं जिनमें request या trace ID होता है। **Traces** एक request को services के पार timed spans के tree के रूप में record करते हैं (OpenTelemetry standard है) और इस सवाल का जवाब देते हैं: "वो 3 seconds कहाँ गए?"

**SLI, SLO, SLA।** SLI एक measurement है ("300 ms के अंदर बिना error serve हुई requests का हिस्सा")। SLO internal target है ("30 दिनों में 99.9%")। SLA contract वाला वादा है, जो थोड़ा ढीला रखा जाता है। 100% से जो gap है वो **error budget** है: 30 दिनों में 99.9% का मतलब करीब 43 मिनट failure की छूट; जब ये ख़त्म हो जाए, तो reliability का काम पहले आता है। उन symptoms पर alert कीजिए जो budget जलाते हैं, हर CPU spike पर नहीं।

LLM systems के लिए, हर request पर tokens और cost, time to first token, cache hit rate, guardrail triggers और online eval scores भी जोड़िए। [LLM safety और observability](lesson:llm-safety-observability) देखिए।

:::warning[Averages दर्द छुपाते हैं]
200 ms का average 4-second के p99 को छुपा सकता है। Percentiles बताइए; 10 backend calls करने वाला page हर एक के tail को महसूस करता है।
:::

## खुद को जाँचें

:::question[L7 के बजाय L4 load balancer कब use करेंगे?]
L4 TCP या UDP connections को अंदर देखे बिना forward करता है, इसलिए ये तेज़ है और non-HTTP protocols व long-lived connections के लिए काम करता है। L7 HTTP समझता है, तो वो path या header से route कर सकता है, TLS terminate कर सकता है, और retry कर सकता है। Normal web API के लिए मैं L7 लूँगा; raw throughput, UDP, या non-HTTP traffic के लिए L4।
:::

:::question[Cache-aside समझाइए, और write पर key update करने के बजाय delete क्यों करते हैं।]
Cache-aside में app cache पढ़ता है, और miss पर database पढ़कर cache को TTL के साथ भरता है। Write पर वो database update करता है, फिर cache key delete करता है। Delete करने से वो race बचती है जिसमें दो concurrent writers cache को गलत order में update कर देते हैं और वहाँ एक stale value हमेशा के लिए छोड़ देते हैं; delete के बाद अगला read fresh data load करता है।
:::

:::question[Cache stampede क्या है और इसे कैसे रोकते हैं?]
जब कोई hot key expire होती है, तो बहुत सी requests उसी पल miss करती हैं और सब database पर पहुँचती हैं। मैं इसे request coalescing से रोकूँगा ताकि सिर्फ़ एक request recompute करे, recomputation के आसपास एक छोटा lock, एक request के refresh करने तक stale data serve करना, और jittered TTLs ताकि keys एक साथ expire न हों।
:::

:::question[Replication lag क्या है और users को read-your-writes consistency कैसे देते हैं?]
Asynchronous replication में replicas primary के changes थोड़ी देर बाद apply करते हैं, तो कोई read पुराना data लौटा सकता है। Read-your-writes के लिए, मैं write के बाद थोड़ी देर तक user के अपने data के reads primary पर भेजता हूँ, या उसके write की log position track करता हूँ और सिर्फ़ उस replica से पढ़ता हूँ जो वहाँ तक पहुँच चुका हो।
:::

:::question[hash mod N के बजाय consistent hashing क्यों?]
Mod N में servers की संख्या बदलने पर लगभग हर key remap हो जाती है, जिससे caches ख़ाली हो जाते हैं और भारी data movement होता है। Consistent hashing में keys और servers एक ring पर होते हैं, और server जोड़ने या हटाने पर सिर्फ़ करीब 1/N keys move होती हैं। Virtual nodes load को बराबर फैलाते हैं।
:::

:::question[SQS और Kafka में क्या फ़र्क है?]
SQS एक queue है: हर message एक consumer process करता है और delete हो जाता है, जो background jobs के लिए ideal है। Kafka एक log है: messages रखे जाते हैं, हर consumer group उन सबको independently पढ़ता है, और ordering एक partition के अंदर बनी रहती है। जब कई systems को एक ही event stream चाहिए या मुझे replay चाहिए, तब मैं Kafka लूँगा; simple task distribution के लिए SQS।
:::

:::question[At-least-once queue के साथ effectively-once processing कैसे पाते हैं?]
मैं consumers को idempotent बनाता हूँ। हर message के साथ एक ID होती है; consumer processed IDs को unique constraint के साथ उसी transaction में record करता है जिसमें उसका write है, या upserts और deterministic output keys use करता है ताकि reprocessing duplicate बनाने के बजाय overwrite करे। जो messages बार-बार fail होते हैं, वो कुछ attempts के बाद dead-letter queue में चले जाते हैं।
:::

:::question[Feed के लिए offset से cursor pagination बेहतर क्यों है?]
Offset pagination हर skip की गई row को scan करके फेंकता है, तो deep pages धीमे हो जाते हैं, और paging के दौरान inserts से items skip या duplicate हो जाते हैं। Cursor pagination आख़िरी देखी गई sort key पर filter करता है, जो हर बार एक index seek है और inserts के दौरान भी stable रहता है। कीमत ये है कि आप किसी भी page number पर सीधे नहीं जा सकते।
:::

:::question[Idempotency keys कैसे काम करती हैं?]
Client हर logical operation के लिए एक unique key generate करता है और उसे header में भेजता है। Server key को request के hash और response के साथ store करता है। उसी key के साथ retry को stored response मिलता है, action दोबारा नहीं होता; उसी key के साथ अलग body reject होती है, और concurrent duplicate को conflict मिलता है।
:::

:::question[SSE, WebSockets या WebRTC: LLM tokens stream करने, chat, और voice agent के लिए कौन सा use करेंगे?]
LLM tokens के लिए SSE: ये plain HTTP पर one-way server-to-client है, और providers यही use करते हैं। Chat के लिए WebSockets, क्योंकि दोनों sides लगातार भेजती हैं। Voice के लिए WebRTC, क्योंकि ये media को UDP पर चलाता है और low latency के साथ packet loss सह लेता है; दो से ज़्यादा participants या AI agent हो, तो ये LiveKit जैसे SFU से होकर जाता है।
:::

## बोलकर बताइए

1. दो मिनट में समझाइए कि Postgres-backed API को 100 से 50,000 requests per second तक कैसे scale करेंगे — हर step का नाम order में, और वो number जो उसे trigger करता है।
2. "Queue एक to-do list है, log एक अख़बार है" समझाइए और हर एक के लिए एक ऐसा system बताइए जहाँ उसकी ज़रूरत पड़े।
3. CAP और PACELC को एक payments feature और एक like counter के दो examples से समझाइए।
