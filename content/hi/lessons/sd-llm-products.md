---
title: "Design: LLM Products (Extraction, Voice Interviews, Evals, Support Agents)"
summary: आपके अपने काम से जुड़े चार compact LLM system designs, हर एक में requirements, key numbers, architecture, मुश्किल deep dives, trade-offs और वे LLM-specific points जो आपको हमेशा उठाने चाहिए।
week: 13
order: 2
minutes: 30
tags: [system-design, llm, voice, evals, agents, document-ai]
source_hash: b14191d29c2a
---

## ये designs classic designs से कैसे अलग हैं

LLM systems में तीन चीज़ें होती हैं जो classic designs में नहीं होतीं। **एक probabilistic core**: model कभी-कभी गलत होता है, इसलिए design में validation, confidence, human fallback और evals चाहिए। **Per request cost जो बड़ी और variable है**: bill में servers नहीं, tokens सबसे बड़े हैं। **External rate-limited providers पर निर्भरता**: quotas, outages और चुपचाप होने वाले model updates design concerns हैं।

नीचे हर design पूरे 45-minute जवाब से छोटा है। इनमें से किसी एक को [framework](lesson:sd-framework) के साथ पूरे round में फैलाने की practice करें।

### हर design में उठाने वाली LLM checklist

| Point | ज़ोर से बोलकर जिस सवाल का जवाब देना है |
|---|---|
| Token cost | Tokens per request × requests per day × price: value की हर unit पर cost कितनी है (per document, per interview, per conversation)? |
| Latency budget | Time-to-first-token budget क्या है, और हर millisecond कहाँ जाता है? |
| Model routing और fallback | किन requests को बड़ा model चाहिए? Provider slow, rate-limited या down हो तो क्या होगा? |
| Caching | Prompt-prefix caching, response caching, और क्या कभी cache नहीं होना चाहिए |
| Evals | CI में offline golden set, online sampling, judge को खुद कैसे check किया जाता है |
| Guardrails | Input, retrieval, action और output checks |
| Observability | हर request के traces, tokens, cost, latency, model version और scores के साथ |

## Design A: government scale पर document extraction

### Requirements

- Scanned और digital documents (forms, certificates, official notices) English और Hindi में ingest करना, campaigns में भी और लगातार भी।
- हर document type को classify करना और उसके fields को एक **schema per document type** में extract करना।
- Fields को rules के against validate करना; uncertain fields को **human review queue** में भेजना।
- पूरा **audit trail** रखना: हर value कहाँ से आई, किस model और prompt ने बनाई, किसने बदली।
- Non-functional: speed से ज़्यादा accuracy मायने रखती है (minutes से hours ठीक है); data residency और approved-hosting rules यह सीमित कर सकते हैं कि आप कौन से models और clouds use कर सकते हैं।

### Key numbers

| Quantity | Estimate | तो… |
|---|---|---|
| Volume | 1M documents/month × 4 pages = 4M pages/month ≈ औसतन 1.5 pages/s, campaigns में 10x | Queue-based batch processing; OCR autoscale करें |
| Tokens per document | ~4,000 OCR text + ~500 schema और instructions in; ~300 out | ~4.5B input tokens/month; small model पर affordable |
| Human review | 10% documents × 3 min = 300k min/month ≈ 5,000 hours ≈ **30 full-time reviewers**; 5% पर लगभग 15 | **Confidence threshold ही आपकी staffing cost तय करता है** |

### Architecture

```mermaid
flowchart LR
  IN["Uploads and batch imports"] --> Q["Ingest queue"]
  Q --> CL["Classify document type"]
  CL --> OCR["Layout-aware OCR with confidences"]
  OCR --> EX["Schema-driven LLM extraction"]
  EX --> VAL["Validators and confidence scoring"]
  VAL -->|high confidence| OUT[("Accepted records")]
  VAL -->|low confidence| HR["Human review queue"]
  HR --> OUT
  EX --> AUD[("Append-only audit log")]
  VAL --> AUD
  HR --> AUD
  OUT --> DS["Downstream systems"]
```

### Deep dive 1: ऐसा confidence जिस पर भरोसा हो सके

LLMs calibrated नहीं होते: confident लगने वाली value भी गलत हो सकती है। हर field के लिए confidence score उन signals से बनाएँ जिन्हें आप verify कर सकें:

- **Grounding**: क्या extract की गई value सच में OCR text में दिखती है (exactly या normalization के बाद)? Model से source span लौटाने को कहें, और उसे check करें।
- उस span के शब्दों का **OCR confidence**।
- **Validators**: format rules (dates, ID patterns, PIN codes), cross-field rules (end date, start date के बाद हो), और master-data lookups (district का नाम जो उस state में सच में है)।
- **Agreement**: दो extraction passes (अलग prompts या models) अगर एक जैसा जवाब दें, तो उनके सही होने की संभावना कहीं ज़्यादा है।

फिर एक labelled set पर **per-field thresholds** set करें ताकि auto-accepted fields एक target precision तक पहुँचें (मान लीजिए names और amounts के लिए 99%), और देखें कि उससे review rate कितना बनता है। यही trade-off वाली बातचीत है: ज़्यादा precision target का मतलब ज़्यादा reviewers।

### Deep dive 2: human review loop

Reviewers को document image दिखती है जिसमें source region highlighted होता है, और सिर्फ़ flagged fields, जो पूरे document को दोबारा type करने से कहीं तेज़ है। Queue SLA और age के हिसाब से ordered होती है। हर correction store होता है और eval set और prompt के examples में जाता है। सबसे ज़रूरी बात, reviewers **auto-accepted documents का एक random sample** भी check करते हैं; इसके बिना आप उन errors को कभी measure नहीं कर पाएँगे जो आपके thresholds ने निकल जाने दिए।

### Deep dive 3: audit trail

हर field के लिए एक immutable record store करें: value, source page और bounding box, model और prompt versions, confidence और validator results, और हर human edit, किसने और कब किया। Append-only table या write-once object storage use करें, और inputs का hash रखें ताकि कोई भी result दोबारा reproduce हो सके। Government के काम में, "इस record में X क्यों लिखा है?" का एक provable जवाब होना चाहिए।

### Trade-offs

Hosted frontier APIs सबसे अच्छी extraction quality देते हैं लेकिन residency rules से टकरा सकते हैं; self-hosted open-weight models data को देश के अंदर रखते हैं, लेकिन GPUs चलाने की कीमत पर और शायद कम accuracy के साथ। सब कुछ batch में चलाने से throughput और cost efficiency सबसे ज़्यादा मिलती है; अकेले urgent documents के लिए interactive path की cost per page ज़्यादा होती है।

**LLM-specific points जो हमेशा उठाने हैं:** token cost per page और per document; यहाँ latency लगभग मायने नहीं रखती (यह batch है), इसलिए batch APIs के साथ इसे cost के बदले trade करें; आसान, templated document types को small model पर और मुश्किल वालों को बड़े model पर route करें; known templates के लिए classification cache करें; eval के तौर पर हर document type के लिए field-level precision और recall; ऐसे guardrails जो logs और traces में personal data mask करें; review rate, audits से field accuracy, और cost per document पर observability।

:::yourwork[आपका MeitY काम]
यह आपकी MeitY OCR extraction pipeline और DoPT Recruitment Rules validator है, जिसे design problem की तरह पेश किया गया है। Interview में, जो आपने सच में बनाया उस पर टिके रहें: कौन सा OCR engine, data loss कैसे measure किया, और validator output कैसे check हुआ। [Project defense guide](guide:project-defense) में वे सवाल हैं जिनके जवाब पहले तैयार करने हैं। फिर ऊपर वाले confidence scoring, review sampling और audit trail को इस तरह present करें कि आप इसे national scale तक कैसे ले जाएँगे, और साफ़ बताएँ कि कौन से हिस्से पहले से मौजूद हैं।
:::

## Design B: real-time AI voice interview platform

### Requirements

- Candidate browser से join करता है; एक AI interviewer job description और resume से बना 20–30 minute का structured interview लेता है, follow-up सवालों के साथ।
- Natural turn-taking: low latency, और candidate बीच में बोल सकता है (**barge-in**)।
- Recording और transcript; recruiters के लिए एक asynchronous **scoring report**।
- Scale: मान लीजिए 10k interviews/day, working hours में तेज़ peak के साथ।

### Key numbers

| Quantity | Estimate | तो… |
|---|---|---|
| Peak concurrency | अगर 10k में से 30% interviews 3-hour window में आते हैं: ~17 starts/min × 25 min ≈ **~420 concurrent sessions** (Little's law) | ~500 concurrent के लिए agent capacity और provider quotas plan करें |
| LLM tokens per interview | ~30 agent turns; prompt हर turn पर बढ़ता है, औसतन ~3k tokens ≈ 90k input, ~6k output | Prompt caching मायने रखती है, क्योंकि prefix stable है |
| Speech | ~25 min candidate audio STT पर; agent ~1,500 शब्द बोलता है ≈ 9k characters TTS | STT का price per minute और TTS का per character लगाएँ |

**Cost per interview** = STT minutes × STT price + TTS characters × TTS price + LLM tokens × prices + media server minutes + scoring tokens। Interview में आज के prices भरें। Premium voices के साथ, TTS सबसे बड़ी line हो सकती है, इसलिए मान कर न चलें, check करें।

### हर turn का latency budget

Target लगभग एक second है: candidate के बोलना खत्म करने से agent की आवाज़ सुनने तक।

| Stage | Typical budget |
|---|---|
| End-of-turn detection (voice activity detection और एक turn model) | 200–500 ms, सबसे बड़ा और सबसे नाज़ुक lever |
| Streaming STT से final transcript | 100–300 ms (ज़्यादातर बोलने के साथ overlapped) |
| LLM time to first token | 300–600 ms |
| TTS time to first audio | 100–250 ms |
| Network और jitter buffers | 50–150 ms |

सब कुछ stream होता है: partial transcripts, LLM tokens जो sentence by sentence TTS को दिए जाते हैं, और audio जो आते ही play होता है। Agent workers को media server और providers वाले region में ही चलाएँ, provider connections warm रखें, और system prompt छोटा और cacheable रखें।

::video{id="dRQHikOrH2A" title="How to build the world's fastest voice bot: Kwindla Hultman Kramer — AI Engineer"}

### Architecture

```mermaid
flowchart LR
  C["Candidate browser"] -->|WebRTC audio| SFU["LiveKit SFU room"]
  SFU --> AW["Agent worker for this session"]
  AW --> STT["Streaming STT"]
  STT --> LLM["LLM (interview logic)"]
  LLM --> TTS["Streaming TTS"]
  TTS --> AW
  AW -->|agent audio| SFU
  API["Interview API"] -->|room and token| C
  DISP["Dispatcher"] -->|assign session| AW
  SFU -.->|recording egress| S3[("Recordings and transcripts")]
  S3 -.-> SQ["Scoring queue"]
  SQ --> SC["Scoring workers with rubric"]
  SC --> REP[("Reports")]
  REP --> NOTIF["Recruiter notification"]
```

### Deep dive 1: barge-in

जब agent बोल रहा हो और candidate की voice activity detect हो: **playback रोकें और buffered audio तुरंत flush करें, चल रही LLM और TTS requests cancel करें, और conversation history में agent का आखिरी message उतना ही truncate करें जितना सच में play हुआ था**। इस आखिरी step के बिना, model मानता है कि उसने वे बातें कहीं जो candidate ने कभी सुनी ही नहीं। दो refinements: browser echo cancellation, ताकि agent की अपनी आवाज़ से interruption trigger न हो, और एक minimum speech duration या word count, ताकि "mm-hm" से agent बीच में न कटे।

### Deep dive 2: concurrent sessions को scale करना

हर interview 25 minutes का एक stateful session है: एक room और एक agent worker, जो STT, LLM और TTS से streaming connections पकड़े रहता है। इससे agent के लिए short-lived functions का option खत्म हो जाता है (उदाहरण के लिए, Lambda की 15-minute cap है), इसलिए agent workers long-lived, autoscaled containers के तौर पर चलते हैं, जबकि stateless APIs, reporting और scoring serverless रह सकते हैं। एक dispatcher sessions को उन workers को assign करता है जिनके पास spare capacity है। Deploys को workers drain करने पड़ते हैं, क्योंकि live interview को बीच वाक्य में move नहीं किया जा सकता। असली limit आमतौर पर media server नहीं बल्कि **provider concurrency** होती है (एक साथ STT streams, TTS requests, LLM tokens per minute), इसलिए quotas capacity planning का हिस्सा हैं।

### Deep dive 3: asynchronous scoring

Interview खत्म होने पर recording और transcript storage में जाते हैं और एक scoring job enqueue होती है, जो per interview ID idempotent है। Scoring हर competency के लिए rubric use करती है, हर score के लिए transcript से quoted evidence माँगती है, और खुद भी evaluate होती है: interviews का एक human-labelled set check करता है कि scorer expert graders से कितना सहमत है, और यह किसी भी prompt या model change से पहले CI में चलता है।

:::interview[Latency trade-off कैसे present करें]
"The biggest lever in voice latency isn't the LLM, it's end-of-turn detection. If I wait 800 ms of silence before responding, the agent feels slow; if I wait 200 ms, it interrupts candidates who pause to think, which is worse in an interview. So I'd use a short silence threshold combined with a turn-detection model that looks at whether the sentence sounds finished, and tune it on real interview audio. Then I stream everything downstream, so the LLM's first sentence goes to TTS before the rest is generated."
:::

**LLM-specific points जो हमेशा उठाने हैं:** STT, TTS, LLM और scoring में बँटी cost per interview; per-turn latency budget जिसके अंदर TTFT है; conversation के लिए fast model, और session के बीच एक provider degrade हो तो दूसरे provider पर fallback; stable system prompt के लिए prompt-prefix caching; human graders के साथ scorer agreement पर evals; ऐसे guardrails जो agent को script पर रखें और off-topic या manipulative candidate requests को मना करें; हर stage के per-turn timing traces के साथ observability।

:::yourwork[आपका Tern platform]
आप इस design को अपने experience से defend कर सकते हैं: AWS पर LiveKit, OpenAI और ElevenLabs, साथ में automated reporting और Braintrust evals। Interview से पहले लिख लें: आपकी असली per-turn latency, barge-in कैसे handle हुआ, concurrency को किसने limit किया, और agent workers असल में कहाँ चलते थे, खासकर अगर stack को serverless बताया गया था। सिर्फ़ वही numbers quote करें जो आपने measure किए, और बताएँ कि इस design के कौन से हिस्से आपके ship किए गए काम से आगे जाते हैं।
:::

## Design C: LLM eval और regression platform

### Requirements

- Teams **versioned datasets** बनाती हैं (input, expected output, metadata)।
- वे **experiments** चलाती हैं: एक dataset version पर prompt, model और configuration।
- **Scorers** (code checks, LLM judges, human labels) हर output को grade करते हैं; runs को side by side compare किया जाता है।
- **CI gates** pull requests पर regressions block करते हैं।
- Production **traces** log होते हैं, और online scorers samples पर चलते हैं।

### Key numbers

| Quantity | Estimate | तो… |
|---|---|---|
| Offline runs | 50 teams × 20 experiments/day × 500 rows = 500k row executions/day | Workers के साथ queue, per provider key rate-limited |
| Judge calls | हर row पर 3 LLM scorers = **1.5M judge calls/day** | Judging की cost test हो रहे system से भी ज़्यादा हो सकती है: सस्ते judges, caching और sampling use करें |
| Traces | 10M spans/day × ~5 KB ≈ 50 GB/day | Spans के लिए columnar store, बड़े payloads के लिए object storage |

### Architecture

```mermaid
flowchart LR
  SDK["SDK, CLI and CI job"] --> API["Eval API"]
  API --> ORCH["Experiment orchestrator"]
  ORCH --> RQ["Row queue"]
  RQ --> RUN["Runner workers"]
  RUN --> LC[("LLM call cache")]
  RUN --> SQ["Scoring queue"]
  SQ --> SCW["Scorer workers: code and LLM judge"]
  SCW --> RES[("Results and scores")]
  PROD["Production apps"] -.->|traces| ING["Trace ingest"]
  ING --> TS[("Columnar trace store")]
  ING -.->|sampled| SQ
  RES --> UI["Compare runs and CI report"]
```

**Data model**: `datasets(id, version)`, `rows(dataset_version, input, expected, tags)`, `experiments(id, dataset_version, prompt_version, model, params, git_sha)`, `results(experiment_id, row_id, output, latency, tokens, cost, trace_id)`, `scores(result_id, scorer_id, scorer_version, value, rationale)`। Result पर असर डालने वाली हर चीज़ pin करें, वरना comparisons का कोई मतलब नहीं।

### Deep dive 1: judge को calibrate करना

LLM judge भी एक model ही है, इसलिए उसे अपना eval चाहिए। 100–300 examples हाथ से label करें और judge का humans के साथ agreement measure करें (accuracy, या chance से ऊपर agreement के लिए Cohen's kappa)। Known biases check करें: pairwise comparisons में **position bias** (दोनों orders में चलाएँ), **verbosity bias** (लंबे जवाबों को ज़्यादा score), और **self-preference** (judge का अपने ही model family को पसंद करना)। 1–10 scores के बजाय binary या few-point scales वाले explicit rubrics बेहतर हैं। Judge model और prompt version pin करें, क्योंकि अलग judge versions के scores comparable नहीं होते।

:::interview["How do you know your judge is right?" का जवाब]
"I treat the judge as a model that needs its own eval. I take a few hundred examples that humans have labelled, measure the judge's agreement with them, and only trust it on criteria where agreement is high; where it's low, I tighten the rubric or keep a human in the loop. I also check position bias by swapping the order in pairwise comparisons, and I pin the judge's model and prompt versions so this week's scores are comparable with last month's."
:::

### Deep dive 2: CI gates और statistical noise

हर pull request पर एक smoke dataset (50–200 rows) चलाएँ और main branch के baseline experiment के against **row by row** compare करें, उन rows की list बनाते हुए जो pass से fail हो गईं। छोटे datasets noisy होते हैं: 200 rows पर कुछ points का उतार-चढ़ाव बस संयोग हो सकता है, इसलिए bootstrap confidence interval report करें और उससे आगे के regressions पर gate करें, हर गिरावट पर नहीं। Model calls को model, prompt, parameters और input से cache करने पर reruns सस्ते होते हैं और बिना बदली rows deterministic रहती हैं। Provider models उसी नाम के पीछे बदल सकते हैं, इसलिए जहाँ provider दे, वहाँ dated model versions pin करें।

### Deep dive 3: traces store करना

Traces high-volume, append-only होते हैं और time, project, tags और scores से query किए जाते हैं, जो columnar database की ताकत है (उदाहरण के लिए ClickHouse), और बड़े prompts और outputs object storage में। Ingest पर ही personal data redact करें, और retention को tiers में रखें (detailed spans हफ़्तों तक, aggregates ज़्यादा समय तक)।

::video{id="L8OoYeDI_ls" title="Evals Are Not Unit Tests — Ido Pesok, Vercel v0 — AI Engineer"}

**LLM-specific points जो हमेशा उठाने हैं:** platform की अपनी token cost (judges), caching और sampling के साथ; latency कम मायने रखती है, लेकिन CI runs minutes में खत्म होने चाहिए, इसलिए concurrency provider limits से capped है; simple criteria के लिए सस्ते judges और nuanced criteria के लिए मज़बूत judges पर routing; evaluator के evals (judge calibration); यहाँ guardrails का मतलब stored traces में PII redact करना है; observability खुद ही product है, इसलिए trace completeness एक SLI है।

आपका Promitly project इस platform का छोटा version है, और Tern में Braintrust वह production version है जो आपने use किया, जिससे आपके पास builder और user दोनों का नज़रिया है। Underlying methods के लिए [evals in practice](lesson:evals-in-practice) देखें।

## Design D: guardrails के साथ customer-support agent

### Requirements

- Help-centre content और **customer के अपने account data** से chat और email पर customers को जवाब देना।
- Tools से actions लेना: order status, address change, एक limit तक refunds, tickets बनाना।
- ज़रूरत पड़ने पर पूरे context के साथ **human को hand off करना**।
- किसी दूसरे customer का data कभी leak न हो, कभी unauthorized action न हो, कभी ऐसा वादा न हो जो policy allow नहीं करती।
- Per resolved conversation cost, human-handled ticket से काफ़ी कम।

### Key numbers

| Quantity | Estimate | तो… |
|---|---|---|
| Volume | 50k conversations/day × 6 turns = 300k turns/day ≈ औसतन 3.5/s | मामूली QPS |
| LLM calls | हर turn पर 2–4 calls (planning, tool use, final answer) | Agent loops cost को कई गुना करते हैं; उन्हें cap करें |
| Tokens per call | ~4k in (system prompt, tool definitions, history, retrieved articles), ~300 out | Tool definitions बड़ी और static हैं, इसलिए उन्हें cache करें |
| Cost | हर turn पर एक call = 1.2B input + 90M output tokens/day ≈ small model पर $230/day या frontier model पर ≈ $5k/day (illustrative prices)। Frontier model पर हर turn 3 calls: ~$15k/day ≈ $0.30 per conversation | Intent से route करें; human-handled ticket की cost से compare करें |

### Architecture

```mermaid
flowchart LR
  CU["Customer chat or email"] --> CS["Conversation service"]
  CS --> IG["Input guardrails"]
  IG --> AG["Agent orchestrator"]
  AG --> RAG["Help-centre retrieval"]
  AG --> TG["Tool gateway with authz and policy engine"]
  TG --> SYS["Order, billing and CRM systems"]
  AG --> OG["Output guardrails"]
  OG --> CS
  AG -->|handoff| HD["Human agent queue with summary"]
  AG -.->|traces, cost, outcomes| OBS["Observability and evals"]
```

### Deep dive 1: tools को safe बनाना

- Agent **customer की permissions के साथ** काम करता है। Customer ID authenticated session से आती है और tool gateway उसे inject करता है; model इसे कभी supply नहीं करता, इसलिए कोई prompt injection उससे किसी और का account नहीं पढ़वा सकता।
- **Model के बाहर एक policy engine** limits तय करता है: refund ज़्यादा से ज़्यादा एक तय amount, हर order पर ज़्यादा से ज़्यादा एक, उससे ऊपर कुछ भी हो तो human approval चाहिए। Model propose करता है; deterministic code फ़ैसला करता है।
- हर flow के लिए tools allow-listed हैं, parameters schemas के against validate होते हैं, और **irreversible actions के लिए customer से explicit confirmation ज़रूरी है**।
- हर tool call के साथ एक **idempotency key** होती है, ताकि retry से कभी दूसरा refund न हो, और वह audit log में लिखा जाता है।

### Deep dive 2: human handoff

Handoff तब trigger करें जब customer human माँगे, जब कोई grounded जवाब न हो, बिना progress के दो turns के बाद, तेज़ negative sentiment पर, sensitive topics पर (legal threats, account security, safety), या जब policy को approval चाहिए। Human को **summary, detected intent, अब तक लिए गए steps और relevant account data** मिलते हैं, ताकि customer को कुछ दोहराना न पड़े, और customer को expected wait बताया जाता है।

### Deep dive 3: layered guardrails और cost controls

Guardrails layers में चलते हैं, सबसे सस्ता पहले: input checks (prompt-injection और jailbreak classifiers, logging से पहले PII redaction, topic restriction), retrieval limits (सिर्फ़ help-centre content और इसी customer का data), action checks (policy engine), और output checks (policy से बाहर कोई वादा नहीं, retrieved articles के against grounding, किसी और customer का data नहीं)। Cost controls: simple intents (order status, FAQs) को small model या cached answer पर route करें, per turn tool calls और per conversation tokens cap करें, लंबी histories summarize करें, और static system prompt और tool definitions cache करें।

**कैसे पता चलेगा कि यह काम करता है**: resolution rate, *false* resolution (customer एक हफ़्ते के अंदर उसी issue के लिए वापस आता है), escalation rate, CSAT, judge scoring और human audits से policy-violation rate, और simulated customer scenarios का एक CI suite जो tool-call correctness check करता है। Agent loops पर और जानकारी [agents और MCP](lesson:agents-mcp) में।

**LLM-specific points जो हमेशा उठाने हैं:** per resolved conversation cost, agent-loop multipliers समेत; chat के लिए TTFT budget (reply stream करें; tools चलते वक्त typing दिखाएँ); intent से routing, gateway के ज़रिए fallback provider के साथ; tool definitions के लिए prompt-prefix caching, और personalized answers को customers के बीच कभी cache न करना; resolution, false resolution और policy violations पर evals; model के बाहर policy engine के साथ layered guardrails; ऐसे traces जो हर tool call, उसके arguments और outcome दिखाएँ।

:::warning[Interviewers किन बातों पर दबाव डालते हैं]
Extraction के लिए: confidence कैसे compute होता है और auto-accept किए गए errors को आप कैसे measure करते हैं। Voice के लिए: latency budget, barge-in, और agent workers short-lived functions क्यों नहीं हैं। Evals के लिए: आप judge को कैसे validate करते हैं और CI में noise कैसे handle करते हैं। Support agents के लिए: authorization कहाँ रहता है (prompt में कभी नहीं) और handoff किससे trigger होता है।
:::

## खुद को जाँचें

:::question[आप कैसे तय करते हैं कि कौन से extracted fields human review में जाएँगे?]
मैं verifiable signals से per-field confidence compute करता हूँ: क्या value OCR text में दिखती है, उस span का OCR confidence, validator results, और दो extraction passes के बीच agreement। फिर एक labelled set पर per-field thresholds set करता हूँ ताकि auto-accepted fields के लिए target precision मिले। Threshold review rate तय करता है, और review rate staffing तय करता है, इसलिए यह एक business trade-off है जिसे मैं साफ़-साफ़ सामने रखूँगा।
:::

:::question[Auto-accept हुए fields की accuracy कैसे measure करेंगे?]
Reviewers सिर्फ़ flagged documents नहीं, बल्कि auto-accepted documents का एक random sample भी audit करते हैं। उस sample के बिना, मुझे सिर्फ़ वही errors दिखेंगे जिन पर system को पहले से शक था, और auto-accepted fields का असली error rate दिखेगा ही नहीं।
:::

:::question[Voice agent के एक turn का latency budget क्या है?]
Candidate के रुकने से reply सुनने तक लगभग एक second: end-of-turn detection के लिए 200–500 ms, final transcript के लिए 100–300 ms, LLM के first token तक 300–600 ms, पहले TTS audio तक 100–250 ms, और कुछ network और jitter buffer। End-of-turn detection सबसे बड़ा और सबसे नाज़ुक lever है, और उसके बाद सब कुछ stream होता है।
:::

:::question[Barge-in सही तरीके से कैसे implement करेंगे?]
जब agent के बोलते समय candidate बोलना शुरू करता है, तो मैं playback रोकता हूँ और audio buffers flush करता हूँ, चल रही LLM और TTS requests cancel करता हूँ, और history में agent का आखिरी message उतना ही truncate करता हूँ जितना सच में play हुआ था। Echo cancellation agent को खुद को trigger करने से रोकता है, और minimum speech duration "mm-hm" जैसे backchannels को interrupt करने से रोकता है।
:::

:::question[Voice agent sessions को Lambda पर क्यों नहीं चलाते?]
हर session 20–30 minutes तक stateful रहता है, STT, LLM और TTS से persistent streaming connections के साथ, और Lambda executions को 15 minutes पर cap करता है और long-lived connections के लिए बना नहीं है। इसलिए agent workers dispatcher के साथ long-lived autoscaled containers के तौर पर चलते हैं, जबकि stateless APIs और asynchronous scoring serverless रह सकते हैं।
:::

:::question[LLM judge को calibrate कैसे करेंगे?]
मैं कुछ सौ examples हाथ से label करता हूँ और judge का humans के साथ agreement measure करता हूँ, accuracy या Cohen's kappa से, और सिर्फ़ उन criteria पर उस पर भरोसा करता हूँ जहाँ agreement high है। मैं orders swap करके position bias check करता हूँ, साथ में verbosity bias और self-preference भी। मैं छोटे scales वाले explicit rubrics use करता हूँ और judge के model और prompt versions pin करता हूँ।
:::

:::question[Eval CI gate को noise की वजह से fail होने से कैसे रोकेंगे?]
उसी dataset version पर baseline run के against row by row compare करें, और देखें कि कौन सी rows flip हुईं। Bootstrap confidence interval report करें और सिर्फ़ उससे आगे की गिरावट पर fail करें, क्योंकि 200 rows पर कुछ points संयोग हो सकते हैं। Model calls cache करें ताकि बिना बदली rows deterministic रहें और reruns सस्ते हों।
:::

:::question[Support agent को unauthorized actions लेने से कैसे रोकेंगे?]
Authorization model के बाहर रहता है। Tool gateway authenticated session से customer ID inject करता है, एक deterministic policy engine refund caps जैसी limits लागू करता है, tools allow-listed और schema-validated हैं, और irreversible actions को explicit confirmation चाहिए। Tool calls के साथ idempotency keys होती हैं और वे audit होते हैं।
:::

:::question[Support agent को human को कब hand off करना चाहिए?]
जब customer माँगे, जब कोई grounded जवाब न हो, बिना progress के कुछ turns के बाद, तेज़ negative sentiment या legal threats या account security जैसे sensitive topics पर, और जब policy को approval चाहिए। Handoff में summary, intent, लिए गए steps और account context होता है, ताकि customer को कुछ दोहराना न पड़े।
:::

:::question[किसी भी LLM system design में कौन से LLM-specific points उठाने चाहिए?]
Value की हर unit पर token cost, time to first token के साथ latency budget, model routing और fallback, caching (और क्या कभी cache नहीं होना चाहिए), offline और online दोनों evals judge calibration समेत, layered guardrails, और tokens, cost, latency, model version और scores के per-request traces के साथ observability।
:::

## बोलकर बताइए

1. Voice interview platform को पाँच minutes में present करें: requirements, per-turn latency budget, barge-in, scaling और cost per interview।
2. एक non-technical government stakeholder को समझाएँ कि auto-accept threshold बढ़ाने का मतलब ज़्यादा reviewers hire करना क्यों है।
3. "How do you know your LLM judge is right?" का जवाब एक minute से कम में दें, फिर "how do you stop the support agent refunding the wrong customer?" का।
