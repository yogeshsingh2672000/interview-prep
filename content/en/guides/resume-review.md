---
title: Resume and GitHub review
summary: What to fix on the resume and GitHub, line by line, before you send it anywhere.
---

Reviewed: `Full_Stack_Engineer_Resume (2).pdf` (the version sent to Celonis) and github.com/yogeshsingh2672000 (public repos only), on 4 Dec 2026.

---

## 1. Verdict in one paragraph

The real content is **stronger AI Engineer material than you presented**:
- an eval-driven accuracy jump from 58% to 93%
- a real-time voice AI platform
- document AI and RAG work at MeitY
- strong public AI repos

But the resume is (a) positioned as a generic full-stack developer, (b) padded with numbers that aren't real, and (c) full of skills you can't currently defend. Fix (b) first. It's the one that can end an interview or an offer.

---

## 2. The honesty problem (fix this week)

| Claim on resume | Status | Action |
|---|---|---|
| 60 min → 5 min screening (Tern) | Measured | **Keep.** Know what the time was measured per: per candidate or per batch |
| 80% less manual screening effort (Tern) | Measured | **Keep.** Know how it was measured |
| 58% → 93% AI assessment accuracy (Tern) | Measured with Braintrust | **Keep and lead with it.** This is your best line |
| +25% pipeline throughput (Tern) | Not measured | **Remove** |
| 98% anomaly detection accuracy (MeitY) | Real figure ~50% from a spot-check, and uncertain | **Remove now.** Re-measure properly (see section 6) and use whatever the real number is |
| 40% less extracted-data loss (MeitY) | Made up | **Remove.** Measure it if you can (section 6) |
| +30% onboarding activation (Conciselabs) | Made up | **Remove** |
| 40% team productivity from Storybook (Tern) | Made up | **Remove.** Interviewers recognise this as a filler metric anyway |

**Why this isn't optional:**
- **It's dishonest.** I won't help keep these numbers.
- **The practical risk is worse than you think.** Interviewers ask "how did you measure 98%?" When you can't answer, they stop believing your **real** numbers too, including the 58% → 93% that should be winning you interviews.
- An AI engineering interviewer seeing "98% accuracy in anomaly detection" will ask for precision and recall straight away. A detector that never flags anything can still score 98% "accuracy" if only 2% of documents are anomalous. Quoting accuracy alone for anomaly detection signals that you don't know evals.

**Your real numbers are enough.** Three measured results plus a proper MeitY measurement beats eight numbers you can't explain.

---

## 3. Positioning: you're applying as an AI Engineer, so say so

Current headline: `FULL-STACK ENGINEER | REACT / NEXT.JS | NODE.JS / PYTHON | APIS & DATA`
Current profile ends with: *"third-party AI service integration"*. That describes your AI work as calling someone else's API, the weakest way to put it.

**Proposed headline:**
`AI ENGINEER | FULL-STACK | LLM APPLICATIONS · RAG · EVALS | PYTHON · TYPESCRIPT`

**Proposed profile (every claim below is backed by measured data or your own repos):**
> AI engineer with 4 years of full-stack experience building production LLM systems: document extraction and RAG pipelines, a real-time voice AI interview platform, and evaluation workflows that raised AI assessment accuracy from 58% to 93%. Works end to end across Python and TypeScript, Next.js and Node.js, AWS serverless, and OpenAI, Gemini and Bedrock models.

---

## 4. Section-by-section rewrite

Markers: `[MEASURE: …]` means get a real number before adding it. `[CONFIRM: …]` means check the fact, and drop the clause if you can't. Don't send this resume until every marker is resolved or deleted.

### Selected impact (real numbers only)
- 58% → 93% AI assessment accuracy (Braintrust evals)
- 60 min → 5 min resume screening
- 80% less manual screening effort
- (4th tile: leave empty until MeitY gives you a real number)

> **ATS note:** the 4-column impact strip may parse badly in some ATS systems. Keep it for the designed PDF, and use a plain single-column version for ATS portals.

### Software Developer – AI | Digital India Corporation (deployed at MeitY, Government of India) | Mar 2026 – Present
> **Employer name:** background verification checks the employer of record, which is Digital India Corporation. Listing only "MeitY" can cause a mismatch. Name both.

- Built an LLM-based validator that flags anomalies in DoPT Recruitment Rules documents `[MEASURE: precision and recall on a labelled set of ≥100 rules]`.
- Built a conversational RAG assistant with multi-turn context and an LLM intent router (greeting / harmful / question) that answers non-questions with static responses, keeping them out of the costly retrieval pipeline `[MEASURE: % of queries short-circuited and estimated cost saved]`.
- `[CONFIRM: time to first token, parallel LLM calls, guardrails, evals. You mentioned these to Celonis, but none are on the resume. Add only what you built and can explain, e.g. "Cut time-to-first-token from X s to Y s with streaming and parallel LLM calls."]`
- Improved OCR-based extraction across `[CONFIRM: formats]` for downstream AI validation `[MEASURE: field-level extraction accuracy on a labelled sample]`.

> "Context-aware retrieval" is the wrong term for what you built. What you described (sending previous questions with the current one) is **conversational memory**. If you rewrite the follow-up into a standalone query before retrieval, that's **history-aware query rewriting**. "Contextual retrieval" is a different, specific technique: adding document context to each chunk before embedding it. Use the right term, or an interviewer will catch it.

### Software Engineer – Full Stack | Tern Group | Dec 2023 – Feb 2026
- Raised AI-generated assessment accuracy from 58% to 93% by building a Braintrust evaluation workflow, iterating on structured prompts, and adding output validation `[CONFIRM: eval set size and scorer type]`.
- Built a real-time AI voice interview platform (Next.js, Node.js, AWS Serverless, OpenAI, ElevenLabs, LiveKit) with automated reporting, reducing manual screening effort by 80%.
- Built a multi-step resume-processing workflow (ingestion, parsing, candidate scoring), cutting screening time from 60 to 5 minutes `[CONFIRM: per candidate or per batch]`.
- Built post-interview audio analysis combining Azure AI Language, OpenAI and Gemini into structured proficiency reports. Built a shared Storybook component library `[CONFIRM: how many components or apps used it]`.

### Software Development Engineer | Conciselabs | Oct 2022 – Sep 2023
- Built `[CONFIRM: your exact part]` of an LLM-powered natural-language-to-SQL feature that let non-technical users query structured data in plain English.
  > Change "Designed" to "Built" unless you designed the core. You told me others built the core.
- Integrated Google Sign-In and session handling.
  > After Phase 1 week 4, rewrite it as "Google Sign-In (OAuth 2.0 / OpenID Connect)". Name the protocol only once you can defend it.
- `[KEEP ONLY IF you can say what you changed: indexes? an N+1 fix? query rewrite?]` Optimised PostgreSQL queries to improve API response times.
- Built reusable React upload and search components with debouncing and throttling.

### Intern | LetsDressUp | Jan–Jun 2022
Keep it to one line. That's fine at your level.

### Projects: replace both current ones
- **Theft detection:** remove it. It sends frames to an LLM, was never integrated, and "real-time camera monitoring with WhatsApp alerts" overstates it.
- **Relate:** still in progress. Bring it back when it's live.

Replace them with your strongest public repos, **but only after you can walk through the code** (see [project defense](guide:project-defense)):
- **Friday:** a real-time voice assistant: wake word → streaming speech-to-text (Deepgram) → multi-agent Claude on Bedrock with tool use → text-to-speech, with long-term memory in pgvector.
- **Promitly:** a local-first platform for testing and evaluating prompts: regression tests, structured-output contracts, cross-provider comparison (Bedrock, OpenAI, Anthropic, Google), with CI.
- **Super Agent:** an autonomous terminal agent with one provider abstraction over Bedrock, OpenAI, Ollama and LM Studio, plus browser control, memory and cost tracking.
- From week 10, add the **flagship RAG-from-scratch project with eval numbers**. It can replace one of the above.

### Skills: lead with AI, and cut anything you can't defend
- **AI / LLM:** RAG, evaluation (Braintrust), prompt engineering, structured outputs, tool calling and agents, LangChain, OpenAI, Gemini, Claude / AWS Bedrock, Vercel AI SDK, pgvector, ElevenLabs, LiveKit, Deepgram
- **Languages:** Python, TypeScript, JavaScript, SQL *(SQL only after Phase 1)*
- **Backend and data:** Node.js, REST APIs, PostgreSQL, MongoDB *(you use it now and it's missing)*, authentication (OAuth 2.0 / OIDC, JWT) *(after [week 4](week:4))*
- **Frontend:** React, Next.js, Tailwind CSS, Storybook, Jest
- **Cloud and tools:** AWS (Lambda, S3, EC2, RDS), GCP, Vercel, Docker, GitHub Actions

**Remove** Bootstrap (it adds nothing at your level). Remove Redux and GraphQL unless you can answer 3 follow-up questions on each.

### Contact line
Write out the URLs (`github.com/yogeshsingh2672000`, `linkedin.com/in/…`). Many ATS systems drop hyperlinks, so "LinkedIn | GitHub" ends up as plain text with no link.
Rename the file `Yogesh_Kumar_AI_Engineer.pdf`. The current name ("Full_Stack_Engineer_Resume (2).pdf") gets seen by recruiters.

---

## 5. Tailoring rules (master resume → company version)
1. The **master stays honest**. Tailoring only changes the order of bullets and keywords, never the facts.
2. Copy 5–8 keywords from the job description into the profile and skills, **only if they're true**.
3. Move the most relevant bullet in each role to the top.
4. Keep one designed PDF (for humans) and one plain single-column version (for ATS portals).

---

## 6. Measurements to run at work (W1–W6)

How to do each one properly: [measuring your work honestly](lesson:honest-metrics).
You still work at MeitY, so you can turn made-up numbers into real ones. This is also excellent eval practice.

| Measure | How | Gives you |
|---|---|---|
| DoPT validator quality | Label 100–200 rules by hand (anomaly or not, and which type). Run the validator. Compute **precision, recall and F1**, not just accuracy | A defensible number plus a strong eval story |
| Intent router impact | Log the class of every query for 2 weeks. Report the % that skip the pipeline, multiplied by the cost per pipeline call | A cost-saving number |
| Router accuracy | Hand-label 100 real queries and compare with the router | The answer to "what if it misclassifies a real question?" |
| OCR extraction quality | Take 30–50 documents and hand-check the key fields. Compute field-level accuracy, before and after if you change something | Replaces the made-up 40% |
| Time to first token | Log time from request to first token, before and after any change | A latency number |

---

## 7. GitHub review

**What's good (better than your resume):** Friday, Promitly, super-agent and self-learning-agent are real AI engineering work: multi-agent systems, voice, pgvector memory, eval tooling, multiple providers. They're recent and active.

**The risk:** they read as AI-generated (emoji bullet lists, "Why Developers Click Star"). Interviewers **will** open them and ask "why did you design it this way?" The same rule applies as for the resume: only pin what you can walk through.

**Cleanup checklist (W1):**
- [ ] **Delete or make private the fork of the leaked Claude Code source** (`claude-code-source-code-leak`). Leaked proprietary code on your profile is a red flag anywhere, and especially at AI companies.
- [ ] **Delete or make private the Cluely-style "interview copilot" fork** (`natively-cluely-ai-assistant`). An interview-cheating tool on your profile while you're interviewing sends exactly the wrong message.
- [ ] Make private or archive the 2022–23 tutorial repos (inotebook, news-monkey, calculator, todo-*, quiz-master, my-app, learning_node and so on) and forks you don't contribute to. You have about 100 public repos; recruiters look at about 6.
- [ ] **Pin 4–6 repos:** Friday, Promitly, super-agent, self-learning-agent, and later the flagship RAG project.
- [ ] Add a README to `rag-chatbot`, or hide it.
- [ ] Update your bio. Currently it's "SWE | Typescript, Next, React, Node, PostgreSQL". Change it to something like "AI Engineer · LLM apps, RAG, evals, agents · Python/TypeScript".
- [ ] Each pinned README should open with **what it does, an architecture diagram, how to run it, and design decisions and trade-offs**, written by you so it sounds like you.
