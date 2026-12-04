---
title: System Design Interview का Framework
summary: किसी भी 45 मिनट के system design round को एक तय 7-step structure से चलाइए — back-of-envelope numbers (LLM tokens और cost समेत), साफ़ diagrams, और वो signals जिन पर interviewer असल में grade करते हैं।
week: 11
order: 1
minutes: 28
tags: [system-design, interviews, estimation, framework]
source_hash: 276550a3e3aa
---

## Framework से भटकना क्यों रुकता है

System design round इस बात का test नहीं है कि आप "सही" diagram बनाते हैं या नहीं। कोई सही diagram होता ही नहीं। Interviewer देख रहा है कि आप *कैसे सोचते हैं*: क्या आप कुछ बनाने से पहले पता करते हैं कि ज़रूरी क्या है, क्या आप decisions लेने के लिए numbers का इस्तेमाल करते हैं, क्या आपको पता है कि systems कहाँ टूटते हैं, और क्या आप एक trade-off को एक sentence में समझा सकते हैं?

भटकना (rambling) तब होता है जब आपको नहीं पता कि आगे क्या आएगा, तो आप चुप्पी भरने के लिए जो भी component दिमाग़ में है उसी के बारे में बोलने लगते हैं। एक तय framework ये problem हटा देता है। आपको हमेशा अगला step पता होता है, interviewer आपकी progress follow कर पाता है, और अगर आप किसी side topic में खिंच जाएँ तो आपको ठीक-ठीक पता होता है कि वापस कहाँ आना है।

नीचे वाले framework में सात steps हैं। हर step में जाते समय उसका नाम ज़ोर से बोलिए ("ठीक है, अब मैं API पर चलता हूँ")। सिर्फ़ ये एक आदत आपको organized दिखाती है, तब भी जब content को लेकर आप पक्के न हों।

::video{id="i7twT3x5yv8" title="System Design Interview: A Step-By-Step Guide — ByteByteGo"}

## सातों steps एक नज़र में

| # | Step | समय (45 मिनट का round) | आप क्या निकालते हैं |
|---|---|---|---|
| 1 | Requirements | 0–5 मिनट | 3–5 functional requirements, 3–5 non-functional, और साफ़ out-of-scope list |
| 2 | Estimates | 5–8 मिनट | QPS (average और peak), storage, bandwidth; LLM systems के लिए: tokens/day, cost/day |
| 3 | API | 8–11 मिनट | 3–6 endpoints या interfaces, ज़रूरी parameters के साथ |
| 4 | Data model | 11–14 मिनट | मुख्य entities, ज़रूरी fields, primary keys, SQL vs NoSQL एक कारण के साथ |
| 5 | High-level design | 14–24 मिनट | Happy path के लिए boxes और arrows, शुरू से आख़िर तक |
| 6 | Deep dives | 24–38 मिनट | 2–3 सबसे मुश्किल हिस्से, गहराई में |
| 7 | Trade-offs और failure modes | 38–45 मिनट | 10x पर क्या टूटेगा, आप क्या monitor करेंगे, क्या बदलेंगे |

ये timings एक budget हैं, कानून नहीं। अगर interviewer estimates skip करना चाहे, तो skip कीजिए। अगर वो 12वें मिनट पर किसी एक component में घुस जाए, तो उसके पीछे चलिए। लेकिन दिमाग़ में एक घड़ी चलाते रहिए: सबसे आम और जानलेवा गलती है 25 मिनट requirements और API पर लगा देना और deep dives तक पहुँचना ही नहीं — जबकि seniority वहीं judge होती है।

## Step 1: Requirements

यहाँ आप scope तय कर रहे हैं। जैसे problem बोला जाता है ("एक chat app design कीजिए"), वैसे वो 45 मिनट के लिए बहुत बड़ा होता है। इसलिए आप interviewer के साथ एक छोटे problem पर सहमत होते हैं जिसे आप अच्छे से design कर सकें।

### Functional requirements

ये वो चीज़ें हैं जो users कर सकते हैं। इन्हें "users ... कर सकते हैं" वाले statements में लिखिए और सिर्फ़ core वाले रखिए:

- Users किसी दूसरे user या group को message भेज सकते हैं।
- Conversation खोलने पर users message history देख सकते हैं।
- Users देख सकते हैं कि कोई contact online है या नहीं।

फिर बताइए कि आप क्या छोड़ रहे हैं: "End-to-end encryption, media messages और search को मैं out of scope रख रहा हूँ, जब तक आप उन्हें न चाहें।" इससे judgment दिखता है और आपका समय बचता है।

### Non-functional requirements

ये system की qualities हैं। काम की qualities ये हैं:

- **Scale**: daily active users, requests per second, data volume, growth।
- **Latency**: user को क्या महसूस होता है (p50 और p99), और कहाँ ये सबसे ज़्यादा मायने रखता है।
- **Availability**: downtime कितना बुरा है। 99.9% का मतलब महीने में लगभग 43 मिनट downtime; 99.99% का मतलब लगभग 4.3 मिनट।
- **Consistency**: क्या reader थोड़ा पुराना (stale) data देख सकता है? Like count के लिए हाँ; bank balance के लिए नहीं।
- **Durability**: क्या हम कभी data खो सकते हैं? User content के लिए आमतौर पर नहीं; analytics events के लिए अक्सर चल जाता है।
- **Cost**: आमतौर पर implicit होता है, लेकिन LLM systems में ये first-class requirement है।
- **Security और compliance**: multi-tenancy, PII, data residency, audit trails।

### सवालों की list

इस list से सवाल पूछिए, ज़ोर से बोलकर, और जवाब whiteboard पर लिखते जाइए।

| Area | सवाल |
|---|---|
| Users | Users कौन हैं? Consumers, internal staff, या दूसरी services? |
| Core flows | वो दो-तीन चीज़ें क्या हैं जो users को हर हाल में कर पानी चाहिए? |
| Scale | मोटे तौर पर कितने daily active users? हर user दिन में कितने actions करता है? |
| Read/write mix | ये read-heavy है या write-heavy? |
| Latency | User कितना response time expect करता है? Interactive है या batch? |
| Consistency | क्या चलेगा अगर किसी को data कुछ seconds देर से दिखे? |
| Data | एक item कितना बड़ा है? उसे कितने समय तक रखना है? |
| Geography | एक region या global users? |
| Clients | Web, mobile, API consumers? |
| LLM systems | Quality का bar क्या है? हर request या हर user पर cost की ऊपरी limit क्या है? कोई ऐसा data है जो region से बाहर या third-party model के पास नहीं जा सकता? |

अगर interviewer कहे "आप तय कीजिए", तो reasonable numbers चुनिए और बोल दीजिए: "मैं 10 million DAU और 100:1 का read-to-write ratio मानकर चल रहा हूँ।" साफ़ assumption बोलना हमेशा इंतज़ार करने से बेहतर है।

:::interview[Round की शुरुआत]
"कुछ भी draw करने से पहले मैं करीब पाँच मिनट लेकर पक्का करना चाहूँगा कि हम बना क्या रहे हैं। पहला, इसे कौन use करता है और वो दो-तीन core चीज़ें क्या हैं जो उन्हें करनी हैं? दूसरा, scale: मोटे तौर पर कितने daily users, और ये read-heavy है या write-heavy? तीसरा, main path पर user कितनी latency expect करता है, और क्या data का कुछ seconds stale होना चलेगा? मैं जवाब यहाँ साइड में लिखता जाऊँगा, और जो out of scope रख रहा हूँ उसकी list भी बनाऊँगा ताकि समय बचे तो उस पर वापस आ सकें।"
:::

## Step 2: Back-of-envelope estimates

Estimates decisions लेने के लिए होते हैं, arithmetic दिखाने के लिए नहीं। आप जो भी number निकालें, वो एक "तो इसका मतलब" पर ख़त्म होना चाहिए: "तो एक अकेला Postgres primary writes संभाल लेगा", या "तो vectors एक machine की memory में नहीं आएँगे"।

बेझिझक round कीजिए। 2–3 गुना के अंदर रहना काफ़ी है। Powers of 10 इस्तेमाल कीजिए।

### याद रखने लायक numbers

| Quantity | Value | Use |
|---|---|---|
| एक दिन में seconds | 86,400 ≈ 10^5 | Daily volume से QPS |
| एक महीने में seconds | ≈ 2.6 million | Monthly volumes |
| 1 million per day | ≈ 12 per second | जल्दी conversion |
| 1 billion per day | ≈ 12,000 per second | जल्दी conversion |
| KB, MB, GB, TB, PB | 10^3, 10^6, 10^9, 10^12, 10^15 bytes | Storage |
| int64, timestamp | 8 bytes | Row sizing |
| UUID | 16 bytes binary, 36 text के रूप में | Row sizing |
| एक 1,536-dim float32 embedding | 1,536 × 4 = ~6 KB | Vector storage |
| एक English token | ~4 characters, ~0.75 words | LLM sizing |
| Text का एक page | ~500 words ≈ 650–700 tokens | Document sizing |

Latency के orders of magnitude, जो ये सोचने में मदद करते हैं कि समय कहाँ जा रहा है:

| Operation | मोटा समय |
|---|---|
| Main memory read | ~100 ns |
| SSD random read | ~0.1 ms |
| एक data centre के अंदर round trip | ~0.5 ms |
| Network पर Redis GET | ~0.5–1 ms |
| Indexed database lookup | ~1–10 ms |
| Cross-continent round trip | ~100–200 ms |
| LLM का time to first token | ~0.2–1 s |
| LLM generation speed | हर stream पर दसियों से ~100+ tokens/s |

Planning capacities (orders of magnitude हैं, benchmarks नहीं): एक stateless app server मोटे तौर पर 1k–5k simple requests per second संभालता है; एक सही size का Postgres primary हज़ारों writes और दसियों हज़ार indexed reads per second संभालता है; एक Redis node लगभग 100k operations per second संभालता है; एक WebSocket gateway दसियों हज़ार open connections रखता है।

::video{id="UC5xf8FbdJc" title="Back-Of-The-Envelope Estimation / Capacity Planning — ByteByteGo"}

### चार core formulas

1. **QPS** = DAU × हर user के per day actions ÷ 86,400। **Peak QPS** = average का 2–3× (spiky products जैसे ticket sales में और ज़्यादा)।
2. **Storage** = हर दिन के नए items × हर item का size × retention days (पूरा हिसाब चाहिए तो × replication factor भी)।
3. **Bandwidth** = QPS × response size।
4. **Concurrency** (Little's law) = arrival rate × हर request का system में बिताया समय। ये formula कम इस्तेमाल होता है लेकिन बहुत powerful है: ये बताता है कि आपको कितने open connections, streams या workers चाहिए।

### LLM वाले estimates

जो भी system model call करता है, उसके लिए तीन और numbers जोड़िए:

- **Tokens per day** = requests per day × (input tokens + output tokens)। Input को system prompt, history, retrieved context और tool definitions में तोड़िए, क्योंकि हर हिस्से को अलग से optimize किया जा सकता है।
- **Cost per day** = input tokens × input price + output tokens × output price। Output tokens आमतौर पर input tokens से कई गुना महँगे होते हैं।
- **Rate limits और capacity**: providers requests per minute (RPM) और tokens per minute (TPM) की limit लगाते हैं। Self-hosted models GPU throughput से limited होते हैं, जो एक batch में tokens per second से नापा जाता है। दोनों में, अपना peak tokens per minute निकालिए और compare कीजिए।

:::example[Worked example: एक AI study assistant]
**Assumptions** (ज़ोर से बोलिए): 1M DAU, हर user दिन में 5 assistant requests। हर request में 1,500 input tokens (500 system prompt, 500 history, 500 retrieved notes) और 300 output tokens।

**QPS**: 1M × 5 = 5M requests/day ÷ 10^5 ≈ 50 QPS average (exact 58)। 3× पर peak ≈ 175 QPS। *तो web tier मामूली है; कुछ ही instances काफ़ी हैं।*

**Tokens/day**: 5M × 1,500 = 7.5B input tokens; 5M × 300 = 1.5B output tokens।

**Cost/day** दो illustrative price points के साथ (असली prices उसी दिन check कीजिए):
- छोटा model, $0.15 per 1M input और $0.60 per 1M output: 7,500 × $0.15 + 1,500 × $0.60 ≈ $1,125 + $900 ≈ **$2k/day (~$60k/month)**।
- Frontier model, $3 per 1M input और $15 per 1M output: 7,500 × $3 + 1,500 × $15 = $22,500 + $22,500 = **$45k/day (~$1.35M/month)**।

*तो model choice cost का 20x lever है, और model routing, prompt caching और context trimming core design features हैं, बाद में करने वाले optimizations नहीं।*

**Rate limits**: peak 175 req/s × 1,800 tokens ≈ 315k tokens/s ≈ 19M tokens per minute। *तो हमें high-tier या provisioned quotas चाहिए, और एक fallback provider या region।*

**Concurrency**: ~75 tokens/s पर 300 output tokens ≈ हर streamed response के लिए 4 s। Little's law: 175 req/s × 4 s ≈ peak पर 700 concurrent streams। *तो streaming layer को ~1k open connections आराम से संभालने चाहिए।*

**Storage**: 5M requests × 2 messages × ~2 KB ≈ 20 GB/day ≈ 7 TB/year। *तो एक-दो साल के लिए time-based partitioning के साथ Postgres ठीक है; पुरानी conversations को object storage में archive कर दीजिए।*

**Bandwidth**: 175 × ~2 KB ≈ 350 KB/s। *कोई चिंता नहीं; असली constraints tokens और cost हैं।*
:::

अगर team खुद host करती है, तो इन्हीं numbers को GPU terms में बदलिए: 1.5B output tokens/day ÷ 86,400 ≈ average पर 17k output tokens/s, peak पर शायद 50k। इसे अपने model को serve करने वाले एक GPU के measured throughput से divide कीजिए (जो model size, batch size और hardware पर निर्भर है), तो GPU count मिल जाएगा। वो per-GPU number आपको रटा हुआ होना ज़रूरी नहीं; बस ये पता होना चाहिए कि यही वो number है जिसे measure करना है।

## Step 3: API

3–6 endpoints लिखिए जो functional requirements को cover करें। जब तक कोई कारण न हो, REST इस्तेमाल कीजिए; जहाँ fit हो वहाँ streaming (SSE या WebSockets) और webhooks का ज़िक्र कीजिए।

```text
POST /v1/conversations/{id}/messages      body: { text, client_msg_id }   → 202 { message_id }
GET  /v1/conversations/{id}/messages?cursor=...&limit=50                  → { items, next_cursor }
GET  /v1/conversations/{id}/stream        (SSE: tokens as they are generated)
```

लिखते समय ये बातें बोलने लायक हैं: authentication (user token से आता है, request body से कभी नहीं), lists के लिए cursor pagination, जो भी चीज़ client retry कर सकता है उस पर idempotency key, और path में versioning। [Building blocks lesson](lesson:sd-building-blocks) इन सबको cover करता है।

## Step 4: Data model

मुख्य entities, उनके ज़रूरी fields और primary key list कीजिए। फिर एक store चुनिए और उसका कारण एक sentence में बताइए, access pattern से जोड़कर।

```text
users(id PK, email, created_at)
conversations(id PK, user_id, title, created_at)          index: (user_id, created_at DESC)
messages(conversation_id, seq, role, text, created_at)    PK: (conversation_id, seq)
```

"मैं Postgres लूँगा: data relational है, volume साल का कुछ TB है, और जब मैं एक conversation और उसका पहला message साथ में बनाऊँ तो मुझे transactions चाहिए। अगर writes इतने बढ़ जाएँ कि एक primary न संभाल सके, तो messages conversation_id से आसानी से partition हो जाते हैं, और वो पढ़े भी इसी तरह जाते हैं।" Store को access pattern justify करता है। "NoSQL क्योंकि वो scale करता है" कोई कारण नहीं है। Access-pattern-first approach के लिए [NoSQL modeling](lesson:db-modeling-nosql) देखिए।

## Step 5: High-level design

अब draw कीजिए। कुछ भी clever जोड़ने से पहले happy path को शुरू से आख़िर तक cover कीजिए: request आती है, process होती है, data store होता है, response जाता है।

### ऐसे draw कीजिए कि interviewer follow कर सके

- **Flow बाएँ से दाएँ**: clients बाईं तरफ़, फिर edge (DNS, CDN, load balancer), बीच में services, दाईं तरफ़ data stores।
- **Boxes services हैं; cylinders data stores हैं।** Queues को अपना अलग shape या label दीजिए।
- **Arrows पर label लगाइए** कि क्या जा रहा है और कैसे: "HTTPS", "enqueue job", "SSE tokens", "CDC events"।
- **Synchronous calls के लिए solid arrows, asynchronous के लिए dashed** (queues, replication, events)।
- **Main flow के steps को number दीजिए** (1, 2, 3…) और ज़ोर से बोलकर उनसे गुज़रिए।
- **Write path और read path को अलग रखिए** जब वो बहुत अलग हों, जो अक्सर होता है (URL shortener, feeds, RAG)।
- जो justify नहीं कर सकते, उसे draw मत कीजिए। हर box को इस सवाल का जवाब देना चाहिए: "ये यहाँ क्यों है?"

ये एक generic web architecture है जो ज़्यादातर problems के लिए शुरुआती skeleton के तौर पर ठीक रहता है:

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

इसे walk कीजिए: "Client DNS resolve करता है और static assets CDN से load करता है। API calls एक L7 load balancer पर आती हैं, जो उन्हें stateless API instances में बाँट देता है। Reads पहले Redis check करते हैं और न मिले तो read replica पर जाते हैं; writes primary पर जाते हैं। जो भी धीमा काम है, जैसे email भेजना या file process करना, वो queue पर डाला जाता है और workers उसे संभालते हैं, जो results object storage और database में लिखते हैं।"

## Step 6: Deep dives

Seniority यहीं तय होती है। *इस* problem के 2–3 सबसे मुश्किल हिस्से चुनिए; chat design में load balancer पर deep dive मत कीजिए। अच्छे candidates:

- वो हिस्सा जो scale पर सबसे भारी पड़ता है (URL shortener में redirect path, notifications में fan-out)।
- वो हिस्सा जिसमें correctness का risk है (chat में ordering, payments में double-charging, RAG में ACL leaks)।
- वो हिस्सा जिसकी तरफ़ interviewer ने इशारा किया। अगर उन्होंने पूछा "अगर कोई worker मर जाए तो क्या होगा?", तो वही आपका deep dive है।

हर deep dive को एक ही तरह से structure कीजिए: problem बताइए, दो-तीन options दीजिए, उन्हें step 1 में लिखी requirements पर compare कीजिए, एक चुनिए, और बताइए कि आप क्या छोड़ रहे हैं। ऐसे बोलिए: "Option A… Option B… हमारी X वाली requirement को देखते हुए मैं B चुनूँगा, Y को accept करते हुए।"

## Step 7: Trade-offs और failure modes

आख़िर में अपने ही design पर हमला कीजिए। Interviewers उन candidates पर भरोसा करते हैं जो अपनी कमज़ोर जगहें खुद ढूँढ लेते हैं।

- **10x पर सबसे पहले क्या टूटेगा?** आमतौर पर database primary, कोई hot key, कोई third-party rate limit, या cost।
- **क्या fail होगा, और तब क्या होगा?** हर dependency के लिए: अगर वो slow या down है, तो क्या हम degrade करेंगे, retry करेंगे, queue करेंगे या fail करेंगे?
- **आप क्या monitor करेंगे?** User-facing SLIs (latency, error rate), queue depth और age, cache hit rate, replication lag; LLM systems के लिए हर request पर tokens और cost, time to first token और eval scores।
- **ज़्यादा समय या किसी अलग constraint के साथ आप क्या अलग करते?**

:::interview[Trade-off बताना]
"मैं read replicas के लिए asynchronous replication चुन रहा हूँ, जिसका मतलब है कि user को अपना ही write करीब एक second या उससे थोड़ा ज़्यादा तक न दिखे। इसे संभालने के लिए, write के बाद कुछ seconds तक उस user का अपना data मैं primary से पढ़ूँगा। दूसरा option, synchronous replication, ज़्यादा मज़बूत consistency देता है लेकिन हर write पर latency बढ़ाता है और अगर कोई replica slow हो तो availability को नुकसान पहुँचाता है। इस product के लिए author के लिए read-your-writes काफ़ी है, इसलिए मैं सस्ता option लूँगा।"
:::

## Conversation को drive करना

सबसे अच्छे candidates round को ऐसे चलाते हैं जैसे वो किसी meeting के chair हों:

- **Signpost कीजिए।** "Requirements हो गईं; अब estimates पर चलते हैं।" "Cache पर मैं deep dive में वापस आऊँगा।"
- **Transitions पर check in कीजिए, लगातार नहीं।** "Ordering problem में गहराई से जाने से पहले, क्या ये high-level design ठीक लग रहा है?" हर step में एक बार काफ़ी है।
- **Hints पकड़िए।** जब interviewer कोई सवाल पूछे, तो वो लगभग हमेशा एक signal होता है कि वो किस चीज़ पर grade करना चाहता है। जवाब दीजिए, फिर तय कीजिए कि वो deep dive बनेगा या नहीं।
- **ज़ोर से सोचिए, लेकिन पूरे sentences में।** 30 seconds की चुप्पी ठीक है अगर आप कहें "मुझे एक पल write path के बारे में सोचने दीजिए।" बिना बताए चुप रहना ऐसा लगता है जैसे आप टाल रहे हों।
- **Side topics को park कीजिए।** Board के एक कोने में "TODO: hot keys" लिखिए और आगे बढ़िए। Step 7 में उस पर वापस आइए।
- **घड़ी पर नज़र रखिए।** 24वें मिनट तक आपको high-level design ख़त्म कर रहे होना चाहिए। अगर नहीं, तो कहिए "मैं इस हिस्से को simple रखता हूँ ताकि मुश्किल हिस्सों के लिए समय बचे।"

::video{id="bUHFg8CZFws" title="System Design Interview – Step By Step Guide — System Design Interview channel"}

## जब आपको कुछ पता न हो

आपसे किसी ऐसी चीज़ के बारे में पूछा जाएगा जो आपने कभी use नहीं की। ये normal है और इससे निकला जा सकता है। Fail करती है bluffing (interviewers तब तक probe करते हैं जब तक bluff गिर न जाए) या जम जाना।

ये pattern इस्तेमाल कीजिए:

1. **जो पता है वो बताइए।** "मैंने खुद Cassandra operate नहीं किया है, लेकिन मुझे पता है कि ये tunable consistency वाला wide-column store है, जो heavy writes के लिए optimized है।"
2. **First principles से reasoning कीजिए।** "अगर writes कई replicas पर जाते हैं और हमें चाहिए कि read को latest write दिखे, तो read और write quorums का overlap होना ज़रूरी है, यानी R + W > N।"
3. **Assumption बताइए और आगे बढ़िए।** "मैं मानकर चलूँगा कि ये कुछ nodes के साथ हमारे 20k writes per second संभाल लेगा; असल में मैं इसे load test से verify करूँगा।"

"मुझे exact number नहीं पता, लेकिन मैं ऐसे पता करूँगा" एक मज़बूत जवाब है। ये वही behaviour दिखाता है जो वो एक colleague से चाहते हैं।

## Interviewers किस पर grade करते हैं

ज़्यादातर companies चार areas पर grade करती हैं, और level के साथ bar ऊपर जाता है।

| Area | Mid-level | Senior | Staff |
|---|---|---|---|
| Problem navigation | थोड़ी मदद से scope करता है; main flow cover करता है | अकेले scope करता है; ज़रूरी चीज़ों को priority देता है; समय manage करता है | Problem को business goal के हिसाब से reframe करता है; छुपी requirements पकड़ता है |
| Solution design | Happy path के लिए चलता हुआ design | Scale को पूरा करने वाले, सही और justified choices | Viable designs को compare करता है; बताता है कि समय के साथ ये कैसे evolve होगा |
| Technical depth | Standard components जानता है | बिना कहे 2–3 areas में numbers के साथ गहराई में जाता है | जहाँ भी probe करो वहाँ गहराई; failure modes experience से जानता है |
| Communication | पूछने पर साफ़ बोलता है | Round को drive करता है; trade-offs crisp तरीके से समझाता है | Drive करता है, interviewer के हिसाब से ढलता है, कमरे में सबको smarter बनाता है |

AI Engineer roles के लिए एक पाँचवाँ area जोड़िए जिसमें आप जीत सकते हैं: **LLM judgment**। क्या आप बिना पूछे token cost, latency budgets (time to first token), model routing और fallback, caching, evals और guardrails की बात उठाते हैं? ज़्यादातर general software engineers ऐसा नहीं करते, और यही आपकी बढ़त है।

## आम failure modes

| Failure | कैसा दिखता है | Fix |
|---|---|---|
| सीधे boxes पर कूदना | पहले ही मिनट में load balancer draw करना | हमेशा पहले requirements, चाहे थोड़ी ही सही |
| Over-engineering | 50 QPS के लिए Kafka, microservices और sharding | हर component को estimates से justify होने दीजिए; simple शुरू कीजिए, फिर scale |
| कोई numbers नहीं | "बहुत traffic होगा" | QPS, storage और cost निकालिए; हर एक को "तो…" पर ख़त्म कीजिए |
| Failure को ignore करना | ऐसा design जिसमें कुछ भी कभी crash नहीं होता | हर बार step 7; हर box के लिए पूछिए "अगर ये down हो तो?" |
| बिना कारण के buzzwords | "हम consistent hashing use करेंगे", कोई why नहीं | हर choice के साथ एक "क्योंकि" जो किसी requirement से जुड़ा हो |
| एक box में खो जाना | Database schema पर 15 मिनट | Timebox कीजिए; park करके आगे बढ़िए |
| Adapt न करना | Interviewer बार-बार hint दे रहा है और आप script पर चल रहे हैं | उनके सवालों को ही agenda मानिए |

:::warning[चुप्पी का जाल]
बहुत से candidates दिमाग़ में अच्छा design कर लेते हैं और बोलते कम हैं। Interviewers सिर्फ़ उसी पर grade कर सकते हैं जो वो सुनते हैं। अगर आपने कुछ तय किया है, तो decision और उसका कारण बोलिए, भले ही वो obvious लगे।
:::

:::yourwork[अपने systems को anchor की तरह इस्तेमाल करना]
आपके पास reasoning के लिए असली systems हैं: Tern voice interview platform (AWS पर LiveKit, OpenAI, ElevenLabs), resume-processing workflow, MeitY OCR pipeline और conversational RAG, और Friday की pgvector memory। जब कोई problem इनमें से किसी से मिलता-जुलता हो, तो थोड़े में बता दीजिए: "मैंने कुछ ऐसा ही बनाया है, एक real-time voice interview platform, तो वहाँ [जो हिस्सा असल में मुश्किल था] के बारे में जो सीखा वो इस्तेमाल करूँगा।" इससे असली experience का signal जाता है। सिर्फ़ वही claim कीजिए जिसे आप तीन follow-up सवालों तक defend कर सकें; वो जवाब तैयार करने की जगह [project defense guide](guide:project-defense) है।
:::

## खुद को जाँचें

:::question[Framework के सात steps क्या हैं, और 45 मिनट के round में हर एक को मोटे तौर पर कितना समय मिलता है?]
Requirements (करीब 5 मिनट), estimates (2–3), API (3), data model (3), high-level design (करीब 10), deep dives (करीब 14), और trade-offs के साथ failure modes (करीब 5–7)। Timings interviewer के हिसाब से बदलती हैं, लेकिन मैं घड़ी पर नज़र रखता हूँ ताकि deep dives तक ज़रूर पहुँचूँ, क्योंकि seniority वहीं judge होती है।
:::

:::question[Daily active users को QPS में कैसे बदलते हैं?]
QPS बराबर है DAU गुणा हर user के per day actions, भाग 86,400, जिसे मैं 10^5 पर round कर देता हूँ। एक काम का shortcut: 1 million per day लगभग 12 per second होता है। फिर peak के लिए 2–3 से गुणा करता हूँ, spiky products के लिए और ज़्यादा।
:::

:::question[Little's law क्या है और system design में ये क्यों काम का है?]
Concurrency बराबर है arrival rate गुणा हर item का system में बिताया समय। ये बताता है कि मुझे कितने open connections, streams या workers चाहिए। जैसे, 175 requests per second जिनमें हर एक 4 seconds stream करती है, मतलब लगभग 700 concurrent streams।
:::

:::question[किसी LLM feature की daily cost का estimate कैसे लगाते हैं?]
Requests per day गुणा input tokens से input tokens per day मिलते हैं, और output tokens के लिए भी यही। हर एक को उसकी price per million tokens से गुणा करके जोड़ दीजिए। मैं input को system prompt, history, retrieved context और tool definitions में तोड़ता हूँ, क्योंकि हर एक अलग lever है: system prompt को cache करना, history trim करना, कम chunks retrieve करना, या आसान requests को सस्ते model पर route करना।
:::

:::question[जब interviewer scale के बारे में "आप तय कीजिए" कहे तो क्या करना चाहिए?]
Reasonable numbers चुनिए और उन्हें assumptions के तौर पर बोल दीजिए, जैसे 10 million DAU और 100:1 का read-to-write ratio। फिर उनसे calculate कीजिए। साफ़ assumption round को आगे बढ़ाता है और judgment दिखाता है; numbers का इंतज़ार करना passive लगता है।
:::

:::question[Deep dive के लिए क्या चुनते हैं?]
मैं वो हिस्से चुनता हूँ जो इस specific problem के लिए सबसे मुश्किल हैं: जो scale पर हावी होता है, जिसमें correctness का risk है, या जिसकी तरफ़ interviewer ने किसी सवाल से इशारा किया। हर एक के लिए मैं problem बताता हूँ, दो-तीन options को अपनी requirements पर compare करता हूँ, एक चुनता हूँ, और बताता हूँ कि क्या छोड़ रहा हूँ।
:::

:::question[System design round में candidates सबसे आम तौर पर कैसे fail होते हैं?]
बिना requirements के सीधे boxes पर कूदना, ऐसे scale के लिए over-engineering जो कभी calculate ही नहीं किया, कोई numbers न देना, failure पर कभी बात न करना, और एक component पर बहुत ज़्यादा समय लगाना। एक और है चुप हो जाना: interviewer सिर्फ़ उसी पर grade कर सकता है जो आप ज़ोर से बोलते हैं।
:::

:::question[किसी ऐसी technology के बारे में पूछा जाए जो आपने use नहीं की, तो कैसे जवाब दें?]
जो मुझे उसके बारे में पता है वो बताऊँ, first principles से reasoning करूँ कि उसे कैसे behave करना चाहिए, एक assumption बताकर आगे बढ़ूँ, और बताऊँ कि असल में उसे कैसे verify करूँगा। Bluff करना gap मान लेने से बुरा है, क्योंकि interviewers तब तक probe करते रहते हैं जब तक bluff गिर न जाए।
:::

:::question[आख़िरी trade-offs और failure-modes वाले step में क्या cover करना चाहिए?]
10x scale पर सबसे पहले क्या टूटेगा, जब हर dependency slow या down हो तो क्या होगा, मैं क्या monitor करूँगा (user-facing latency और errors, queue depth, cache hit rate, replication lag, और LLM systems के लिए tokens, cost, time to first token और eval scores), और ज़्यादा समय मिलने पर मैं क्या बदलूँगा।
:::

## बोलकर बताइए

1. "एक URL shortener design कीजिए" लीजिए और timer लगाकर, ज़ोर से बोलते हुए, चार मिनट में सिर्फ़ steps 1 और 2 चलाइए। क्या हर number को आपने "तो…" पर ख़त्म किया?
2. AI study assistant वाले cost estimate को बिना देखे 90 seconds में समझाइए, ये भी कि model choice 20x lever क्यों है।
3. "मुझे नहीं पता" वाले pattern की practice किसी ऐसी technology पर कीजिए जो आपने use नहीं की (जैसे Cassandra या Spanner): जो पता है, first-principles reasoning, assumption, और आप कैसे verify करेंगे।
