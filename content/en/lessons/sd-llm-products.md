---
title: "Design: LLM Products (Extraction, Voice Interviews, Evals, Support Agents)"
summary: Four compact LLM system designs anchored in your own work, each with requirements, key numbers, architecture, the hard deep dives, trade-offs and the LLM-specific points you should always raise.
week: 13
order: 2
minutes: 30
tags: [system-design, llm, voice, evals, agents, document-ai]
---

## How these designs differ from classic ones

LLM systems add three things classic designs don't have. **A probabilistic core**: the model is sometimes wrong, so the design needs validation, confidence, human fallback and evals. **Cost per request that's large and variable**: tokens, not servers, dominate the bill. **Dependence on external rate-limited providers**: quotas, outages and silent model updates are design concerns.

Each design below is shorter than a full 45-minute answer. Practise expanding one into a full round with the [framework](lesson:sd-framework).

### The LLM checklist to raise in every design

| Point | The question to answer out loud |
|---|---|
| Token cost | Tokens per request × requests per day × price: what's the cost per unit of value (per document, per interview, per conversation)? |
| Latency budget | What's the time-to-first-token budget, and where does each millisecond go? |
| Model routing and fallback | Which requests need the big model? What happens when the provider is slow, rate-limited or down? |
| Caching | Prompt-prefix caching, response caching, and what must never be cached |
| Evals | Offline golden set in CI, online sampling, how the judge itself is checked |
| Guardrails | Input, retrieval, action and output checks |
| Observability | Traces per request with tokens, cost, latency, model version and scores |

## Design A: document extraction at government scale

### Requirements

- Ingest scanned and digital documents (forms, certificates, official notices) in English and Hindi, in campaigns and continuously.
- Classify each document type and extract its fields into a **schema per document type**.
- Validate fields against rules; send uncertain ones to a **human review queue**.
- Keep a complete **audit trail**: where each value came from, which model and prompt produced it, who changed it.
- Non-functional: accuracy matters more than speed (minutes to hours is fine); data residency and approved-hosting rules may restrict which models and clouds you can use.

### Key numbers

| Quantity | Estimate | So… |
|---|---|---|
| Volume | 1M documents/month × 4 pages = 4M pages/month ≈ 1.5 pages/s average, 10x during campaigns | Queue-based batch processing; autoscale OCR |
| Tokens per document | ~4,000 OCR text + ~500 schema and instructions in; ~300 out | ~4.5B input tokens/month; affordable on a small model |
| Human review | 10% of documents × 3 min = 300k min/month ≈ 5,000 hours ≈ **30 full-time reviewers**; at 5%, about 15 | **The confidence threshold sets your staffing cost** |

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

### Deep dive 1: confidence you can trust

LLMs aren't calibrated: a confident-sounding value can be wrong. Build a confidence score per field from signals you can verify:

- **Grounding**: does the extracted value actually appear in the OCR text (exactly or after normalization)? Ask the model to return the source span, and check it.
- **OCR confidence** of the words in that span.
- **Validators**: format rules (dates, ID patterns, PIN codes), cross-field rules (end date after start date), and master-data lookups (a district name that exists in that state).
- **Agreement**: two extraction passes (different prompts or models) that agree are far more likely to be right.

Then set **per-field thresholds** on a labelled set so auto-accepted fields hit a target precision (say 99% for names and amounts), and read off the review rate that implies. That's the trade-off conversation: a higher precision target means more reviewers.

### Deep dive 2: the human review loop

Reviewers see the document image with the source region highlighted, and only the flagged fields, which is much faster than re-keying the document. The queue is ordered by SLA and age. Every correction is stored and feeds the eval set and the prompt's examples. Crucially, reviewers also check a **random sample of auto-accepted documents**; without that, you never measure the errors your thresholds let through.

### Deep dive 3: the audit trail

For each field, store an immutable record: value, source page and bounding box, model and prompt versions, confidence and validator results, and every human edit with who and when. Use an append-only table or write-once object storage, and hash the inputs so any result can be reproduced. In government work, "why does this record say X?" must have a provable answer.

### Trade-offs

Hosted frontier APIs give the best extraction quality but may conflict with residency rules; self-hosted open-weight models keep data in-country at the cost of running GPUs and possibly lower accuracy. Running everything in batch maximizes throughput and cost efficiency; an interactive path for single urgent documents costs more per page.

**LLM-specific points to always raise:** token cost per page and per document; latency barely matters here (it's batch), so trade it for cost with batch APIs; route easy, templated document types to a small model and hard ones to a larger model; cache classification for known templates; field-level precision and recall per document type as the eval; guardrails that mask personal data in logs and traces; observability on review rate, field accuracy from audits, and cost per document.

:::yourwork[Your MeitY work]
This is your MeitY OCR extraction pipeline and the DoPT Recruitment Rules validator presented as a design problem. In the interview, anchor on what you actually built: which OCR engine, how you measured data loss, and how validator output was checked. The [project defense guide](guide:project-defense) lists the questions to answer first. Then present the confidence scoring, review sampling and audit trail above as how you'd take it to national scale, and be clear about which parts already exist.
:::

## Design B: real-time AI voice interview platform

### Requirements

- A candidate joins from a browser; an AI interviewer runs a 20–30 minute structured interview built from the job description and the resume, with follow-up questions.
- Natural turn-taking: low latency, and the candidate can interrupt (**barge-in**).
- Recording and transcript; an asynchronous **scoring report** for recruiters.
- Scale: say 10k interviews/day with a strong peak in working hours.

### Key numbers

| Quantity | Estimate | So… |
|---|---|---|
| Peak concurrency | If 30% of 10k interviews fall in a 3-hour window: ~17 starts/min × 25 min ≈ **~420 concurrent sessions** (Little's law) | Plan agent capacity and provider quotas for ~500 concurrent |
| LLM tokens per interview | ~30 agent turns; the prompt grows each turn to ~3k tokens on average ≈ 90k input, ~6k output | Prompt caching matters, because the prefix is stable |
| Speech | ~25 min of candidate audio to STT; the agent speaks ~1,500 words ≈ 9k characters of TTS | Price STT per minute and TTS per character |

**Cost per interview** = STT minutes × STT price + TTS characters × TTS price + LLM tokens × prices + media server minutes + scoring tokens. Fill in today's prices in the interview. With premium voices, TTS can be the biggest line, so check rather than assume.

### Latency budget per turn

The target is roughly one second from the candidate finishing speaking to hearing the agent.

| Stage | Typical budget |
|---|---|
| End-of-turn detection (voice activity detection plus a turn model) | 200–500 ms, the biggest and most delicate lever |
| Final transcript from streaming STT | 100–300 ms (mostly overlapped with speaking) |
| LLM time to first token | 300–600 ms |
| TTS time to first audio | 100–250 ms |
| Network and jitter buffers | 50–150 ms |

Everything streams: partial transcripts, LLM tokens fed to TTS sentence by sentence, and audio played as it arrives. Run agent workers in the same region as the media server and providers, keep provider connections warm, and keep the system prompt short and cacheable.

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

When voice activity is detected from the candidate while the agent is speaking: **stop playback and flush buffered audio immediately, cancel in-flight LLM and TTS requests, and truncate the agent's last message in the conversation history to what was actually played**. Without that last step, the model believes it said things the candidate never heard. Two refinements: browser echo cancellation, so the agent's own voice doesn't trigger an interruption, and a minimum speech duration or word count, so "mm-hm" doesn't cut the agent off.

### Deep dive 2: scaling concurrent sessions

Each interview is a stateful session for 25 minutes: one room plus one agent worker holding streaming connections to STT, LLM and TTS. That rules out short-lived functions for the agent itself (Lambda, for example, has a 15-minute cap), so agent workers run as long-lived, autoscaled containers, while stateless APIs, reporting and scoring can stay serverless. A dispatcher assigns sessions to workers with spare capacity. Deploys must drain workers, because a live interview can't move mid-sentence. The binding limit is usually **provider concurrency** (simultaneous STT streams, TTS requests, LLM tokens per minute) rather than the media server, so quotas are part of capacity planning.

### Deep dive 3: asynchronous scoring

When the interview ends, the recording and transcript go to storage and a scoring job is enqueued, idempotent per interview ID. Scoring uses a rubric per competency, requires quoted evidence from the transcript for each score, and is itself evaluated: a human-labelled set of interviews checks how well the scorer agrees with expert graders, in CI before any prompt or model change.

:::interview[Presenting the latency trade-off]
"The biggest lever in voice latency isn't the LLM, it's end-of-turn detection. If I wait 800 ms of silence before responding, the agent feels slow; if I wait 200 ms, it interrupts candidates who pause to think, which is worse in an interview. So I'd use a short silence threshold combined with a turn-detection model that looks at whether the sentence sounds finished, and tune it on real interview audio. Then I stream everything downstream, so the LLM's first sentence goes to TTS before the rest is generated."
:::

**LLM-specific points to always raise:** cost per interview broken down by STT, TTS, LLM and scoring; the per-turn latency budget with TTFT inside it; a fast model for conversation with fallback to another provider when one degrades mid-session; prompt-prefix caching for the stable system prompt; evals on scorer agreement with human graders; guardrails that keep the agent on script and refuse off-topic or manipulative candidate requests; observability with per-turn timing traces for each stage.

:::yourwork[Your Tern platform]
You can defend this design from experience: LiveKit, OpenAI and ElevenLabs on AWS, plus automated reporting and Braintrust evals. Before the interview, write down your real per-turn latency, how barge-in was handled, what limited concurrency, and where the agent workers actually ran, especially if the stack was described as serverless. Quote only numbers you measured, and say which parts of this design go beyond what you shipped.
:::

## Design C: LLM eval and regression platform

### Requirements

- Teams create **versioned datasets** (input, expected output, metadata).
- They run **experiments**: a prompt, model and configuration over a dataset version.
- **Scorers** (code checks, LLM judges, human labels) grade each output; runs are compared side by side.
- **CI gates** block regressions on pull requests.
- Production **traces** are logged, and online scorers run on samples.

### Key numbers

| Quantity | Estimate | So… |
|---|---|---|
| Offline runs | 50 teams × 20 experiments/day × 500 rows = 500k row executions/day | A queue with workers, rate-limited per provider key |
| Judge calls | 3 LLM scorers per row = **1.5M judge calls/day** | Judging can cost more than the system under test: use cheap judges, caching and sampling |
| Traces | 10M spans/day × ~5 KB ≈ 50 GB/day | A columnar store for spans, object storage for large payloads |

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

**Data model**: `datasets(id, version)`, `rows(dataset_version, input, expected, tags)`, `experiments(id, dataset_version, prompt_version, model, params, git_sha)`, `results(experiment_id, row_id, output, latency, tokens, cost, trace_id)`, `scores(result_id, scorer_id, scorer_version, value, rationale)`. Pin everything that affects a result, or comparisons mean nothing.

### Deep dive 1: calibrating the judge

An LLM judge is a model too, so it needs its own eval. Label 100–300 examples by hand and measure the judge's agreement with humans (accuracy, or Cohen's kappa for agreement beyond chance). Check known biases: **position bias** in pairwise comparisons (run both orders), **verbosity bias** (longer answers scored higher), and **self-preference** (a judge favouring its own model family). Prefer explicit rubrics with binary or few-point scales over 1–10 scores. Pin the judge model and prompt version, because scores from different judge versions aren't comparable.

:::interview[Answering "how do you know your judge is right?"]
"I treat the judge as a model that needs its own eval. I take a few hundred examples that humans have labelled, measure the judge's agreement with them, and only trust it on criteria where agreement is high; where it's low, I tighten the rubric or keep a human in the loop. I also check position bias by swapping the order in pairwise comparisons, and I pin the judge's model and prompt versions so this week's scores are comparable with last month's."
:::

### Deep dive 2: CI gates and statistical noise

On each pull request, run a smoke dataset (50–200 rows) and compare **row by row** against the baseline experiment from the main branch, listing the rows that flipped from pass to fail. Small datasets are noisy: on 200 rows, a swing of a few points can be pure chance, so report a bootstrap confidence interval and gate on regressions beyond it, not on any drop. Caching model calls by model, prompt, parameters and input makes reruns cheap and keeps unchanged rows deterministic. Provider models can change behind the same name, so pin dated model versions where the provider offers them.

### Deep dive 3: storing traces

Traces are high-volume, append-only and queried by time, project, tags and scores, which is a columnar database's strength (ClickHouse, for example), with large prompts and outputs in object storage. Redact personal data at ingest, and tier retention (detailed spans for weeks, aggregates for longer).

::video{id="L8OoYeDI_ls" title="Evals Are Not Unit Tests — Ido Pesok, Vercel v0 — AI Engineer"}

**LLM-specific points to always raise:** the platform's own token cost (judges), with caching and sampling; latency matters less, but CI runs must finish in minutes, so concurrency is capped by provider limits; routing cheap judges for simple criteria and stronger ones for nuanced criteria; evals of the evaluator (judge calibration); guardrails mean redacting PII in stored traces; observability is the product itself, so trace completeness is an SLI.

Your Promitly project is a small version of this platform, and Braintrust at Tern is the production version you used, which gives you both builder and user perspectives. See [evals in practice](lesson:evals-in-practice) for the underlying methods.

## Design D: customer-support agent with guardrails

### Requirements

- Answer customers over chat and email using help-centre content and **the customer's own account data**.
- Take actions through tools: order status, address change, refunds up to a limit, creating tickets.
- **Hand off to a human** with full context when needed.
- Never leak another customer's data, never take an unauthorized action, never promise what policy doesn't allow.
- Cost per resolved conversation well below a human-handled ticket.

### Key numbers

| Quantity | Estimate | So… |
|---|---|---|
| Volume | 50k conversations/day × 6 turns = 300k turns/day ≈ 3.5/s average | Modest QPS |
| LLM calls | 2–4 calls per turn (planning, tool use, final answer) | Agent loops multiply cost; cap them |
| Tokens per call | ~4k in (system prompt, tool definitions, history, retrieved articles), ~300 out | Tool definitions are big and static, so cache them |
| Cost | One call per turn = 1.2B input + 90M output tokens/day ≈ $230/day on a small model or ≈ $5k/day on a frontier model (illustrative prices). At 3 calls per turn on the frontier model: ~$15k/day ≈ $0.30 per conversation | Route by intent; compare with the cost of a human-handled ticket |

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

### Deep dive 1: making tools safe

- The agent acts **with the customer's permissions**. The customer ID comes from the authenticated session and is injected by the tool gateway; the model never supplies it, so a prompt injection can't make it read someone else's account.
- A **policy engine outside the model** decides limits: refund at most a set amount, at most one per order, anything above needs human approval. The model proposes; deterministic code disposes.
- Tools are allow-listed per flow, parameters are validated against schemas, and **irreversible actions require explicit confirmation** from the customer.
- Every tool call carries an **idempotency key**, so a retry never issues a second refund, and is written to an audit log.

### Deep dive 2: human handoff

Trigger handoff when the customer asks for a human, when no grounded answer exists, after two turns without progress, on strong negative sentiment, on sensitive topics (legal threats, account security, safety), or when policy requires approval. The human receives a **summary, the detected intent, the steps already taken and the relevant account data**, so the customer never repeats themselves, and the customer is told the expected wait.

### Deep dive 3: layered guardrails and cost controls

Guardrails run in layers, cheapest first: input checks (prompt-injection and jailbreak classifiers, PII redaction before logging, topic restriction), retrieval limits (only help-centre content and this customer's data), action checks (the policy engine), and output checks (no off-policy promises, grounding against retrieved articles, no other customer's data). Cost controls: route simple intents (order status, FAQs) to a small model or a cached answer, cap tool calls per turn and tokens per conversation, summarize long histories, and cache the static system prompt and tool definitions.

**How you know it works**: resolution rate, *false* resolution (the customer comes back within a week about the same issue), escalation rate, CSAT, policy-violation rate from judge scoring plus human audits, and a CI suite of simulated customer scenarios that checks tool-call correctness. More on agent loops in [agents and MCP](lesson:agents-mcp).

**LLM-specific points to always raise:** cost per resolved conversation, including agent-loop multipliers; a TTFT budget for chat (stream the reply; show typing while tools run); routing by intent with a fallback provider through a gateway; prompt-prefix caching for tool definitions, and never caching personalized answers across customers; evals on resolution, false resolution and policy violations; layered guardrails with the policy engine outside the model; traces showing every tool call, its arguments and outcome.

:::warning[What interviewers push on]
For extraction: how confidence is computed and how you measure errors you auto-accepted. For voice: the latency budget, barge-in, and why agent workers aren't short-lived functions. For evals: how you validate the judge and handle noise in CI. For support agents: where authorization lives (never in the prompt) and what triggers handoff.
:::

## Check yourself

:::question[How do you decide which extracted fields go to human review?]
I compute a per-field confidence from verifiable signals: whether the value appears in the OCR text, the OCR confidence of that span, validator results, and agreement between two extraction passes. Then I set per-field thresholds on a labelled set to hit a target precision for auto-accepted fields. The threshold determines the review rate, which determines staffing, so it's a business trade-off I'd make explicit.
:::

:::question[How do you measure the accuracy of fields that were auto-accepted?]
Reviewers audit a random sample of auto-accepted documents, not just the flagged ones. Without that sample, I'd only ever see errors the system already suspected, and the real error rate of auto-accepted fields would be invisible.
:::

:::question[What's the latency budget for one turn of a voice agent?]
Roughly one second from the candidate stopping to hearing the reply: 200–500 ms for end-of-turn detection, 100–300 ms for the final transcript, 300–600 ms to the LLM's first token, 100–250 ms to the first TTS audio, and some network and jitter buffer. End-of-turn detection is the biggest and most delicate lever, and everything downstream streams.
:::

:::question[How do you implement barge-in correctly?]
When the candidate starts speaking during agent speech, I stop playback and flush audio buffers, cancel the in-flight LLM and TTS requests, and truncate the agent's last message in the history to what was actually played. Echo cancellation stops the agent triggering itself, and a minimum speech duration stops backchannels like "mm-hm" from interrupting.
:::

:::question[Why not run voice agent sessions on Lambda?]
Each session is stateful for 20–30 minutes with persistent streaming connections to STT, LLM and TTS, and Lambda caps executions at 15 minutes and isn't built for long-lived connections. So agent workers run as long-lived autoscaled containers with a dispatcher, while the stateless APIs and asynchronous scoring can stay serverless.
:::

:::question[How do you calibrate an LLM judge?]
I hand-label a few hundred examples and measure the judge's agreement with humans, with accuracy or Cohen's kappa, and only trust it on criteria where agreement is high. I check position bias by swapping orders, plus verbosity bias and self-preference. I use explicit rubrics with small scales and pin the judge's model and prompt versions.
:::

:::question[How do you stop an eval CI gate from failing on noise?]
Compare row by row against a baseline run on the same dataset version, and look at which rows flipped. Report a bootstrap confidence interval and only fail on drops beyond it, because a few points on 200 rows can be chance. Cache model calls so unchanged rows are deterministic and reruns are cheap.
:::

:::question[How do you stop a support agent from taking unauthorized actions?]
Authorization lives outside the model. The tool gateway injects the customer ID from the authenticated session, a deterministic policy engine enforces limits like refund caps, tools are allow-listed and schema-validated, and irreversible actions need explicit confirmation. Tool calls carry idempotency keys and are audited.
:::

:::question[When should a support agent hand off to a human?]
When the customer asks, when there's no grounded answer, after a couple of turns without progress, on strong negative sentiment or sensitive topics like legal threats or account security, and when policy requires approval. The handoff includes a summary, the intent, the steps taken and account context, so the customer doesn't repeat themselves.
:::

:::question[What LLM-specific points should you raise in any LLM system design?]
Token cost per unit of value, the latency budget with time to first token, model routing and fallback, caching (and what must never be cached), evals both offline and online including judge calibration, layered guardrails, and observability with per-request traces of tokens, cost, latency, model version and scores.
:::

## Say it out loud

1. Present the voice interview platform in five minutes: requirements, the per-turn latency budget, barge-in, scaling and cost per interview.
2. Explain to a non-technical government stakeholder why raising the auto-accept threshold means hiring more reviewers.
3. Answer "how do you know your LLM judge is right?" in under a minute, then "how do you stop the support agent refunding the wrong customer?"
