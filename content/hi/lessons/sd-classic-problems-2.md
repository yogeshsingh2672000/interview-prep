---
title: "Classic Problems II: Notifications, Real-Time Chat और Voice, File Pipelines"
summary: तीन ऐसे designs हल कीजिए जिन्हें आप अपने systems से जोड़ सकते हैं (एक outage notifier, एक LiveKit voice platform, एक OCR और resume pipeline) — fan-out, delivery guarantees, ordering, connection scaling, presigned uploads, retries, DLQs और idempotent stages समेत।
week: 12
order: 2
minutes: 32
tags: [system-design, notifications, websockets, webrtc, pipelines, queues]
source_hash: c1a22254345a
---

## यही तीन क्यों

इन problems में एक theme common है: ऐसा काम जो **asynchronously और unreliably** होता है (providers fail होते हैं, connections टूटते हैं, files corrupt होती हैं), जहाँ design का सवाल ये है कि "हम कैसे guarantee करें कि user को सही result ठीक एक बार मिले — *उसके नज़रिए से*?" ये वो तीन problems भी हैं जिनमें आपके पास असली experience है, जिससे आपके जवाब रटे हुए नहीं, जिए हुए लगते हैं।

## Problem A: notification system

::video{id="J-5JozlYIqI" title="19: Notification Service | Systems Design Interview Questions With Ex-Google SWE — Jordan has no life"}

### Requirements

**Functional**
- Internal services (या कोई monitoring system) events publish करती हैं; system **email, SMS, mobile push और webhooks** पर notifications deliver करता है।
- Users हर channel और topic के लिए **preferences** set करते हैं, quiet hours और unsubscribe के साथ।
- हर channel और language के लिए **templates**, जो event data से भरे जाते हैं।
- हर notification का delivery **status** (queued, sent, delivered, failed)।

**Non-functional**
- Critical notifications (outage alerts, OTPs) seconds में पहुँचें; bulk वाले मिनटों तक इंतज़ार कर सकते हैं।
- At-least-once delivery, लेकिन users को duplicates नहीं दिखने चाहिए।
- कुछ भी चुपचाप drop नहीं होता: failures दिखते हैं और retry किए जा सकते हैं।
- Scale: normally 50M notifications/day, ऐसे bursts के साथ जैसे एक event का 1M subscribers तक fan out होना।

### Estimates

- 50M/day ÷ 10^5 ≈ **500–600/s average**। *अपने आप में आसान।*
- 1M recipients का burst 5 मिनट में deliver हो ≈ **3,300/s**। *तो fan-out parallel होना चाहिए, और bottleneck हमारे servers नहीं, external provider की rate limits बनती हैं।*
- Notification log: 50M × ~500 bytes ≈ 25 GB/day; 30–90 दिन रखिए। *एक time-partitioned table या log store; पुराने partitions drop कर दीजिए।*

### API और data model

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

API validate करता है, request को उसकी idempotency key के साथ store करता है, और 202 लौटाता है। **Fan-out service** recipients resolve करती है (topic के subscribers, ~1,000 के pages में), preferences और quiet hours लागू करती है, template render करती है, और हर recipient के हर channel के लिए एक message enqueue करती है। **Channel workers** providers को call करते हैं, result record करते हैं, और failures को retry करते हैं।

### Deep dive 1: priority और provider limits

**Critical और bulk traffic के लिए अलग queues और worker pools** use कीजिए, ताकि कोई marketing blast कभी भी OTP या outage alert को delay न कर सके। हर provider की अपनी throughput limit होती है (email sending rate, हर sender number पर SMS, push quotas), तो channel workers हर provider के लिए एक token bucket से अपनी रफ़्तार तय करते हैं, और जब critical traffic को capacity चाहिए तो bulk traffic पीछे हट जाता है।

### Deep dive 2: retries, dedupe और duplicate window

- **Producer retries**: `POST /notifications` पर idempotency key की वजह से retry किया गया publish दूसरा notification बनाने के बजाय original notification लौटाता है।
- **Per-recipient dedupe**: भेजने से पहले, `sent:{notification_id}:{user_id}:{channel}` जैसी key को `SET NX` और TTL के साथ set कीजिए (या delivery log में unique constraint)। अगर पहले से मौजूद है, तो skip कीजिए।
- **Error type के हिसाब से retry policy**: timeouts, throttling और 5xx को jitter के साथ exponential backoff मिलता है; permanent failures (invalid number, hard email bounce, push token unregistered) retry नहीं होते, और ख़राब token या address disable कर दिया जाता है।
- N attempts के बाद **DLQ**, उसकी depth पर alarm के साथ।

एक gap ऐसा है जिससे बचा नहीं जा सकता: अगर provider ने message accept कर लिया लेकिन worker उसे record करने से पहले crash हो गया, तो retry duplicate भेज देगा। जहाँ provider का अपना idempotency या deduplication feature है, वो use कीजिए, वरना कभी-कभार के duplicates accept कीजिए। SMS को unsend नहीं किया जा सकता; ये बात साफ़ बोलिए, क्योंकि इससे दिखता है कि आप जानते हैं कि किसी इंसान तक exactly-once delivery होती ही नहीं।

### Deep dive 3: channel के रूप में webhooks

Customer endpoints धीमे होते हैं, down होते हैं, या गलत होते हैं। हर payload को sign कीजिए (timestamp और body पर HMAC) ताकि receivers उसे verify कर सकें, उनके deduplication के लिए event ID डालिए, घंटों तक backoff के साथ retry कीजिए, और **हर customer को isolate कीजिए**: per-endpoint queues या concurrency limits, ताकि एक मरा हुआ endpoint बाकी सबको back up न कर दे। बार-बार failures के बाद endpoint को disable कीजिए और उसके owner को email कीजिए।

### ख़ास तौर पर outage notifications

Outage notifier कुछ ऐसी problems जोड़ता है जिन्हें generic designs छोड़ देते हैं:

- **Flapping**: जो model एक probe fail करके recover हो जाए, उस पर alerts trigger नहीं होने चाहिए। **Hysteresis** use कीजिए: "down" तभी declare कीजिए जब लगातार N failures हों, ideally एक से ज़्यादा region से देखे गए हों, और "recovered" तभी जब लगातार M successes हों।
- **एक incident, एक alert**: incident ID को dedupe key बनाइए, ताकि एक घंटे चलने वाला failure एक "down" notification और एक "resolved" notification दे, साठ नहीं।
- **Subscription से fan-out**: subscribers किसी model या provider को follow करते हैं; incident उनके preferred channels से उन तक fan out होता है।

:::yourwork[Relate को अपना anchor बनाइए]
Relate, जो LLM outage notifier आप बना रहे हैं, इस problem में घुसने का natural रास्ता है: "मैं कुछ ऐसा ही बना रहा हूँ, जहाँ किसी model का status बदलने पर subscribers को notify किया जाता है।" ये अभी बन रहा है, तो साफ़-साफ़ बताइए कि आज क्या मौजूद है (detection? कौन से channels?) और क्या design है। Hysteresis, incident-level dedupe और webhook signing इसमें जोड़ने लायक अच्छी चीज़ें हैं, और इन्हें जोड़ने से interview के लिए आपके पास एक असली कहानी होगी।
:::

## Problem B: real-time chat और voice

::video{id="cr6p0n0N-VA" title="Design Whatsapp: System Design Interview w/ a Ex-Meta Senior Manager — Hello Interview"}

### Requirements

**Functional**
- 1:1 और छोटे group chat (~100 members तक), devices के पार synced history के साथ।
- Delivery states: sent, delivered, read।
- Online presence और last seen।
- Voice calls, ऐसे sessions समेत जिनमें एक participant AI agent है।

**Non-functional**
- जब दोनों users online हों तो message delivery ~300 ms से कम।
- कोई message न खोए; एक conversation के अंदर consistent order।
- Scale: 10M DAU, हर user दिन में 40 messages।

### Estimates

- 10M × 40 = 400M messages/day ≈ **4,600/s average**, ~15k/s peak।
- Concurrent connections: मान लीजिए peak पर 30% DAU online = **3M WebSockets**। हर gateway पर ~50k connections के हिसाब से ~60 gateways; headroom और rolling deploys के लिए 100 का plan कीजिए।
- Storage: 400M × ~300 bytes ≈ 120 GB/day ≈ **44 TB/year**। *Conversation से partitioned, write-heavy, append-only workload, जो Cassandra या DynamoDB के लिए सही है।*

### API और data model

Chat छोटे JSON frames के साथ WebSocket पर चलता है; history और call setup REST use करते हैं।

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

A अपने gateway को एक frame भेजता है। Chat service conversation का अगला sequence number assign करती है, message persist करती है, और A को ack करती है। वो registry में देखती है कि B का connection किस gateway पर है और उस gateway को publish करती है, जो frame को B तक push करता है। अगर B offline है, तो उसकी जगह push notification भेजा जाता है; reconnect पर B छूटे हुए messages fetch कर लेता है।

### Deep dive 1: ordering और delivery guarantees

**Ordering**: client clocks पर भरोसा नहीं किया जा सकता, इसलिए write के समय **server हर conversation के लिए sequence number assign करता है**। Options: हर conversation के लिए एक atomic counter (Redis `INCR`, या insert वाले transaction में ही update होने वाली counter row), या stream को `conversation_id` पर partition करके हर conversation का एक single writer। Conversations के पार global ordering की ज़रूरत नहीं है और वो महँगी पड़ेगी।

**Retries से duplicates नहीं**: client एक `client_msg_id` लगाता है; अगर ack खोने के बाद वो retry करता है, तो server वही ID देखकर existing seq लौटा देता है।

**कोई message नहीं खोता**: recipient तक delivery acks के साथ at-least-once है। Client seq से deduplicate करता है और **gaps detect करता है**: अगर उसे 39 के बाद seq 41 मिलता है, तो वो 40 fetch करता है। Reconnect पर वो हर conversation का अपना last seq भेजता है और server जो छूटा है उसे replay करता है। Sent, delivered और read बस sender का ack, recipient की delivered receipt, और read receipt हैं, जो `last_delivered_seq` और `last_read_seq` के रूप में store होते हैं।

:::interview[Ordering choice समझाना]
"मैं order के लिए client timestamps पर भरोसा नहीं करूँगा, क्योंकि devices की clocks अलग-अलग होती हैं। Message persist करते समय server हर conversation के लिए एक sequence number assign करता है, तो order server तय करता है और सबके लिए एक जैसा रहता है। Delivery at-least-once है: client sequence number से deduplicate करता है, gaps detect करके जो छूटा है उसे fetch करता है, और अगर उसे कभी ack नहीं मिला तो उसी client message ID के साथ दोबारा भेजता है। मैं जानबूझकर conversations के पार global ordering नहीं दे रहा, क्योंकि किसी को उसकी ज़रूरत नहीं और वो सारे writes को serialize कर देगी।"
:::

### Deep dive 2: presence

हर connected client हर ~30 s पर heartbeat भेजता है, जो ~60 s TTL वाली एक Redis key को refresh करता है; online का मतलब है key मौजूद है, और last seen disconnect या expiry पर लिखा जाता है। हर presence change को हर contact तक broadcast करना बहुत बड़ा fan-out है जिसकी value कम है, इसलिए presence सिर्फ़ उन users को push कीजिए जिनकी वो conversation अभी खुली है, और बाकी सबको lazily fetch करने दीजिए।

### Deep dive 3: stateful connections को scale करना

Gateways state रखते हैं (open sockets), जिससे operational तस्वीर बदल जाती है:

- Load balancers को long-lived WebSocket connections support करने चाहिए; least connections से route कीजिए।
- एक **connection registry** (user से gateway, Redis में TTL के साथ) से कोई भी service किसी user का gateway ढूँढ सकती है।
- **Deploys और crashes connections गिरा देते हैं।** Gateways को धीरे-धीरे drain कीजिए, और clients को exponential backoff और jitter के साथ reconnect करवाइए, वरना दस लाख clients एक ही second में reconnect करेंगे।
- बड़े groups: हर message को conversation में एक बार लिखिए और delivery का fan out सिर्फ़ online members तक कीजिए; बहुत बड़े channels के लिए clients के pull करने वाले model पर switch कीजिए।

### Deep dive 4: voice

Voice chat WebSocket पर नहीं जाती। ये **WebRTC** use करती है, जो jitter buffers के साथ UDP पर media ले जाता है और packet loss सह लेता है, क्योंकि देर से आया audio packet बेकार है। Group और agent calls एक **SFU** जैसे LiveKit से होकर जाती हैं: हर participant एक stream ऊपर भेजता है, और SFU उसे बाकियों तक forward करता है। Clients को आपके API से एक room name और short-lived access token मिलता है, फिर वो SFU से connect करते हैं। सख़्त firewalls के पीछे वाले clients के लिए **TURN** servers media relay करते हैं। AI voice session में agent room में बस एक और participant है; SFU शायद ही कभी bottleneck होता है, जबकि agent workers और speech व model providers आमतौर पर होते हैं। [LLM products lesson](lesson:sd-llm-products) उस design को गहराई से हल करता है।

यहीं आपका Tern platform आपका सबसे मज़बूत anchor है: आप experience से समझा सकते हैं कि voice LiveKit के through WebRTC पर क्यों चलती है जबकि signalling WebSocket use करती है, और agent room में कैसे join करता है। Interview में बोलने से पहले, per-turn latency, barge-in और concurrency limits पर अपने जवाब [project defense guide](guide:project-defense) में check कीजिए, और सिर्फ़ वही numbers use कीजिए जो आपने measure किए।

## Problem C: file upload और processing pipeline

::video{id="_UZ1ngy-kOI" title="Design Dropbox or Google Drive w/ a Ex-Meta Staff Engineer System Design Interview — Hello Interview"}

### Requirements

**Functional**
- Users 50 MB तक के documents (PDF, images, DOCX) upload करते हैं, अकेले या bulk में।
- हर document stages से गुज़रता है: malware scan → validation → OCR या text extraction → LLM parsing से structured fields → scoring।
- Users हर document का status और results देखते हैं; failures के साथ कारण दिखता है।
- Pipeline बेहतर होने पर documents को reprocess किया जा सकता है।

**Non-functional**
- Uploads कभी processing का इंतज़ार नहीं करते।
- हर document के लिए p95 processing ~2 मिनट से कम; bulk imports में ज़्यादा समय लग सकता है।
- कुछ नहीं खोता; हर stage retryable और idempotent है।
- Scale: 200k documents/day, एक बार में 10k के bulk uploads के साथ।

### Estimates

- 200k/day ≈ **2–3/s average**; कुछ मिनटों में 10k का bulk upload ही असली load है। *Queues burst को absorb कर लेती हैं।*
- Storage: 200k × ~2 MB ≈ 400 GB/day ≈ originals का **~150 TB/year**। *Object storage, सस्ते tiers के लिए lifecycle rules के साथ।*
- OCR: हर एक में ~5 pages → 1M pages/day ≈ average 12 pages/s। हर worker पर 1–3 s per page के हिसाब से, average पर मोटे तौर पर 12–36 busy workers, bursts में कहीं ज़्यादा। *Queue depth पर autoscale कीजिए।*
- LLM extraction: हर document पर ~3,500 input + 500 output tokens → **~800M tokens/day**। *Model choice और TPM limits मायने रखते हैं; schema-constrained output के साथ एक छोटा model शायद काफ़ी है।*

### API और data model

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

API document row बनाता है (`status = AWAITING_UPLOAD`), S3 key खुद चुनता है, और कुछ मिनटों के लिए valid एक presigned URL लौटाता है, जो उसी key और content type तक restricted है। Presigned POST policy size range भी enforce कर सकती है; presigned PUT नहीं कर सकता, तो बाद में size check कीजिए। बड़ी files के लिए multipart upload use कीजिए ताकि client parts को parallel में upload कर सके और failure के बाद resume कर सके। Client अपना compute किया हुआ SHA-256 भेजता है ताकि आप integrity verify कर सकें और duplicates पकड़ सकें।

Uploads एक **quarantine** prefix में आते हैं। Downstream कुछ भी इसे तब तक नहीं पढ़ता जब तक scan stage ने file का असली type उसके magic bytes से (extension से नहीं), page count, encryption या password protection, और malware check करके file को clean prefix में move न कर दिया हो।

### Deep dive 2: idempotent stages, retries और DLQs

हर stage को दो बार चलाना safe होना चाहिए, क्योंकि queues at least once deliver करती हैं और workers crash होते हैं।

- **Deterministic outputs**: हर stage अपने inputs से derive की गई key पर लिखता है, जैसे `results/{document_id}/{stage}/{pipeline_version}.json`, ताकि rerun duplicate बनाने के बजाय overwrite करे।
- **Guarded state transitions**: status को एक conditional update से आगे बढ़ाइए (`UPDATE documents SET stage = 'EXTRACTING' WHERE id = :id AND stage = 'OCR'`)। जो duplicate message पाता है कि document पहले ही अपने stage से आगे निकल चुका है, वो कुछ नहीं करता।
- **Content-hash dedupe**: अगर उसी SHA-256 और pipeline version वाला document पहले ही process हो चुका है, तो results reuse कीजिए।
- **Error type के हिसाब से retries**: throttling और timeouts को exponential backoff मिलता है; permanent errors (corrupt PDF, password-protected file) सीधे पढ़ने लायक कारण के साथ `FAILED` में जाते हैं; जो भी N बार fail हो, वो उस stage की DLQ में जाता है, alarm के साथ।
- **Visibility timeout worst-case processing time से ऊपर।** Lambda की 15 मिनट की limit है, तो लंबे OCR jobs container workers पर होने चाहिए।
- **Malformed LLM output**: JSON schema से validate कीजिए; fail होने पर prompt में validation error डालकर एक बार retry कीजिए; फिर भी fail हो तो `NEEDS_REVIEW` mark कीजिए।

:::interview[Idempotency design बताना]
"हर stage idempotent है, क्योंकि SQS at least once deliver करता है और workers job के बीच में मर सकते हैं। हर stage अपना output document ID, stage और pipeline version से derive की गई key पर लिखता है, तो rerun उसी object को overwrite करता है। Status सिर्फ़ एक conditional update से आगे बढ़ता है जो current stage check करता है, तो duplicate message no-op है। Transient errors backoff के साथ retry होते हैं, permanent errors user को दिखने वाले कारण के साथ जल्दी fail होते हैं, और जो लगातार fail होता रहे वो per-stage DLQ में जाता है, जिस पर हम alarm लगाते हैं और fix के बाद redrive कर सकते हैं।"
:::

### Deep dive 3: orchestration और status

Stages को chain करने के दो तरीके हैं। **Choreography**: हर stage अगले को enqueue करता है। ये simple और loosely coupled है, लेकिन पूरा flow implicit रहता है और observe करना मुश्किल है। **Orchestration**: एक workflow engine (AWS Step Functions, Temporal) state machine का owner होता है, हर step के लिए retries और timeouts के साथ, और हर document की visible history के साथ। Multi-stage pipeline में जहाँ users को status चाहिए और operators को failed steps replay करने हैं, मैं orchestration चुनूँगा।

User को जो status दिखता है वही state machine है: `AWAITING_UPLOAD → SCANNING → OCR → EXTRACTING → SCORING → DONE`, या कारण के साथ `FAILED` / `NEEDS_REVIEW`। Clients सस्ते में poll करते हैं (या SSE use करते हैं); API customers को completion पर webhook मिलता है।

### Deep dive 4: bursts, cost और reprocessing

हर stage को उसकी अपनी queue दीजिए ताकि वो independently scale हो: OCR CPU- या GPU-bound है, extraction model rate limits से bound है। Provider की TPM limit के अंदर रहने के लिए extraction workers की concurrency cap कीजिए, और bulk imports को lower-priority queue पर डालिए ताकि किसी एक recruiter का 10k-resume import एक अकेले interactive upload को delay न करे। जो bulk काम urgent नहीं है, वो provider की discounted batch API use कर सकता है। जब extraction prompt या model बेहतर हो, तो `pipeline_version` बढ़ाइए और उन्हीं queues के through धीरे-धीरे backfill कीजिए; नए results आने तक पुराने results queryable रहते हैं।

:::yourwork[आपकी OCR pipeline और resume workflow]
ये आपकी MeitY OCR extraction pipeline और Tern resume workflow (ingestion → parsing → scoring) है, बस design problem की तरह बताई गई। इनके ईमानदार जवाब तैयार रखिए: कौन सा OCR engine और क्यों, failures कैसे handle हुए (retries, queues, partial results), और corrupt या scanned file के साथ क्या किया गया। अगर असली system इस design से simple था, तो ये बोलिए और उस gap को इस तरह रखिए कि आप आगे क्या जोड़ेंगे: "हम synchronously process करते थे; ज़्यादा volume पर मैं DLQs के साथ per-stage queues पर जाऊँगा।"
:::

:::warning[Interviewers किन बातों पर दबाव डालते हैं]
Notifications के लिए: priority isolation, duplicate sends, और permanent बनाम transient failures। Chat के लिए: order कौन assign करता है, reconnect पर क्या होता है, message recipient के gateway तक कैसे पहुँचता है, और deploy के बाद mass reconnects। Pipelines के लिए: uploaded files पर भरोसा करना, जब कोई worker stage के बीच में मर जाए तो क्या होता है, और prompt change के बाद सब कुछ reprocess कैसे करते हैं।
:::

## खुद को जाँचें

:::question[Marketing blast को OTPs और outage alerts delay करने से कैसे रोकते हैं?]
Priority के हिसाब से अलग queues और worker pools, ताकि critical notifications कभी bulk वालों के पीछे इंतज़ार न करें। Workers हर provider के लिए token bucket से calls की रफ़्तार तय करते हैं, और जब critical traffic को capacity चाहिए तो bulk traffic उसे छोड़ देता है।
:::

:::question[क्या notification system exactly-once delivery guarantee कर सकता है?]
किसी इंसान तक नहीं। अपने system के अंदर मैं publish पर idempotency keys और हर notification, recipient और channel के लिए dedupe key से deduplicate कर सकता हूँ। लेकिन अगर provider ने message accept कर लिया और मेरे record करने से पहले worker crash हो गया, तो retry उसे दोबारा भेज सकता है। जहाँ उपलब्ध हो वहाँ मैं provider-side deduplication use करता हूँ, वरना कभी-कभार के duplicates accept करता हूँ।
:::

:::question[जब कोई service flap करे तो outage notifier को users को spam करने से कैसे रोकते हैं?]
Hysteresis: किसी चीज़ को down तभी mark कीजिए जब लगातार कई probes fail हों, ideally एक से ज़्यादा region से, और recovered तभी जब लगातार कई successes हों। मैं incident ID से deduplicate भी करता हूँ, ताकि एक incident से एक down alert और एक resolved alert ही बने।
:::

:::question[Chat system में message order कैसे guarantee करते हैं?]
Client clocks पर भरोसा करने के बजाय, server हर message persist करते समय हर conversation के लिए एक sequence number assign करता है। Clients sequence number से display करते हैं, उसी से deduplicate करते हैं, और gaps detect करके जो छूटा है उसे fetch करते हैं। मैं order सिर्फ़ एक conversation के अंदर guarantee करता हूँ, क्योंकि global ordering बिना किसी user benefit के सब कुछ serialize कर देगी।
:::

:::question[किसी दूसरे gateway server से connected recipient तक message कैसे पहुँचता है?]
Redis में एक connection registry हर online user को उसके gateway से map करती है। Message persist करने के बाद chat service recipient का gateway ढूँढती है और pub/sub bus पर message उसे publish करती है, और वो gateway उसे socket पर नीचे push करता है। अगर user offline है, तो push notification जाता है और reconnect पर client अपने last sequence number से sync करता है।
:::

:::question[Voice WebSockets के बजाय WebRTC क्यों use करती है?]
WebSockets TCP पर चलते हैं, जो खोए हुए packets को retransmit करता है और उनके पीछे सब कुछ रोक देता है, जिससे audio में delay बढ़ता है। WebRTC jitter buffers के साथ UDP पर media भेजता है और loss सह लेता है, क्योंकि देर से आया audio packet वैसे भी बेकार है। Groups या AI agents के लिए ये LiveKit जैसे SFU से होकर जाता है, जो streams को बिना decode किए forward करता है।
:::

:::question[Uploads के लिए presigned URLs क्यों use करते हैं, और फिर भी क्या check करना ज़रूरी है?]
Presigned URLs से clients सीधे S3 पर upload करते हैं, तो बड़ी files कभी मेरे servers से होकर नहीं गुज़रतीं। लेकिन bytes unverified होते हैं, इसलिए files एक quarantine prefix में आती हैं, और एक scan stage magic bytes से असली type, size, encryption, और malware check करके ही उन्हें clean prefix में move करता है।
:::

:::question[हर pipeline stage को idempotent कैसे बनाते हैं?]
हर stage अपना output document ID, stage और pipeline version पर आधारित एक deterministic key पर लिखता है, तो reruns duplicate बनाने के बजाय overwrite करते हैं। Status एक conditional update से आगे बढ़ता है जो current stage check करता है, तो duplicate messages no-ops हैं। एक जैसी files content hash से पकड़ी जाती हैं और existing results reuse करती हैं।
:::

:::question[Multi-stage document pipeline के लिए choreography या orchestration?]
Choreography, जिसमें हर stage अगले को enqueue करता है, simple है लेकिन पूरे flow को देखना और debug करना मुश्किल बना देती है। Step Functions या Temporal के साथ orchestration हर document के लिए एक state machine देता है, per-step retries, timeouts और visible history के साथ। जब users को status चाहिए और operators को failures replay करने हैं, तो मैं orchestration चुनूँगा।
:::

## बोलकर बताइए

1. LLM providers के लिए एक outage notifier 15 मिनट में, ज़ोर से बोलते हुए, design कीजिए — hysteresis, incident dedupe, priority queues और webhook signing समेत।
2. Chat ordering और delivery guarantees (sequence numbers, client message IDs, gap detection) को 90 seconds में समझाइए।
3. समझाइए कि जब कोई OCR worker एक document के बीच में मर जाता है तो क्या होता है — queue के नज़रिए से और user के नज़रिए से।
