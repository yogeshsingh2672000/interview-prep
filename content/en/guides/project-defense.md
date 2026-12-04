---
title: Project defense drill
summary: Every question a hiring manager will ask about your resume, and the concept map from textbook terms to your own code.
---

Hiring-manager rounds are mostly this: *"walk me through X"*, followed by "why?" five times.
For every bullet, **write your answer under each question in your own words, with no AI help.** If you don't know an answer, go and read your code, ask a colleague, or measure it. If you still can't answer, the bullet gets reworded or removed.

Once a section is written, practise it out loud: **a 2-minute walkthrough, then follow-up questions.** Claude runs this as the Sunday mock in [week 1](week:1).

---

## Part A: Map concepts to your own code

This is the fix for the textbook polymorphism answer. You've already used these concepts; learn to name them.
**Check each row against your actual code.** If the code doesn't do it that way, describe how it *should* have been done and say so honestly.

| Concept they ask about | Where you've (probably) used it | Status |
|---|---|---|
| **Polymorphism, strategy pattern** | super-agent: one LLM interface with Bedrock, OpenAI, Ollama and LM Studio behind it. LangChain's `BaseChatModel` → `ChatOpenAI`, `ChatBedrock` and so on is runtime polymorphism. At Tern: audio analysis across Azure AI Language, OpenAI and Gemini | ☐ verified |
| **Open/closed principle, plugin pattern** | self-learning-agent: tools are added without changing the agent's core code (`BaseTool` subclasses with auto-discovery) | ☐ verified |
| **Factory pattern** | super-agent picks the provider at startup from config | ☐ verified |
| **Observer / pub-sub** | Relate: subscribers are notified when a model's status changes | ☐ verified |
| **OAuth 2.0 / OpenID Connect** | Google Sign-In (Conciselabs) and Cognito (Tern) both use OAuth 2.0 + OIDC | ☐ learnt ([week 4](week:4)) |
| **JWT, access and refresh tokens** | realtime-downtime-structured-alerts-server (JWT auth), and the Tern token flows | ☐ verified |
| **Evals, LLM-as-judge** | Braintrust at Tern (58% → 93%), Promitly | ☐ verified |
| **Precision, recall, F1** | DoPT validator, once measured | ☐ measured |
| **Vector DB, embeddings** | pgvector memory in Friday, the MeitY RAG | ☐ verified |
| **Query routing, guardrails** | The MeitY intent router (greeting / harmful / question) | ☐ verified |
| **Conversational memory, query rewriting** | The MeitY multi-turn RAG | ☐ verified |
| **Streaming, real-time systems** | The LiveKit interview platform, Friday | ☐ verified |
| **Retries, fallbacks across providers** | Relate (outage detection), super-agent | ☐ verified |

**Template answer** for "give a real use case of polymorphism", with your details filled in:
> "In our post-interview analysis at Tern we used Azure AI Language, OpenAI and Gemini. Each provider implemented the same interface, something like `analyze(audio) → ProficiencyReport`, and the orchestrator depended only on that interface. Adding Gemini meant writing one new class with no change to the pipeline, and in tests we swapped in a fake provider. That's runtime polymorphism through a shared interface, and it's the strategy pattern."
*(Only say this if the code really worked this way. Check it.)*

---

## Part B: MeitY (Digital India Corporation)

### DoPT Recruitment Rules validator
1. What counts as an "anomaly" in a Recruitment Rules document? Give 3 concrete examples.
2. What's the input format? How does text get out of it (OCR, a parser)?
3. Is it one prompt or several steps? Which model, and why that one?
4. How do you know it works? Dataset size, who labelled it, and the precision and recall.
5. Which is worse here, a false positive or a false negative? So which metric do you optimise?
6. What happens when the LLM returns malformed or incomplete output?
7. What's the latency and cost per document?
8. Where did the original "98%" come from, and what will you say if someone asks about the old number?

### Conversational RAG assistant + intent router
1. What's in the corpus: which documents, how many, and how often are they updated?
2. Chunking: which strategy, size and overlap? What did you compare, and **how did you decide**?
3. Which embedding model and which vector DB, and why?
4. What top-k? Do you rerank? Do you use hybrid (keyword + vector) search?
5. Multi-turn: do you append history as-is, or rewrite the question into a standalone query? What happens when the history gets long?
6. Router: which model? How accurate is it? What happens if a real question is classified as a greeting?
7. Does the router call cost more than it saves? Show the maths.
8. How do you know the answers are grounded in the documents? What do you do about hallucination?
9. Time to first token: what was it, what is it now, and what changed?
10. Parallel LLM calls: which calls, and why are they safe to run in parallel?
11. Guardrails: on input, output, or both? How do you handle prompt injection?

### OCR document processing
1. Which OCR engine? Which formats? How do you handle tables, scans and handwriting?
2. How do you define and measure "data loss"?
3. What changed to improve it?

---

## Part C: Tern Group

### 58% → 93% assessment accuracy (your best story; it must be rock solid)
1. What was being assessed? Candidate answers? Generated questions?
2. What does "accuracy" mean here? Agreement with human graders? Exact match?
3. The eval dataset: how many examples, where did they come from, and who labelled them?
4. Scorers: LLM-as-judge, heuristics, or human review? If LLM-as-judge, how did you check the judge itself?
5. Which changes took it from 58 to 93? **Which single change gave the biggest jump?**
6. How did you avoid overfitting your prompts to the eval set?
7. How did you catch regressions after deploying?

### Real-time AI voice interview platform
1. Draw the architecture: browser ↔ LiveKit ↔ agent ↔ speech-to-text ↔ LLM ↔ ElevenLabs text-to-speech. What's the latency budget per turn?
2. How do you handle a candidate interrupting the AI (barge-in)?
3. Why serverless for a real-time system? What about cold starts?
4. How many interviews could run at once, and what limited it? What did one interview cost?
5. How was the 80% reduction measured?

### Resume-processing workflow
1. How do you parse PDF and DOCX? What fails?
2. What's the scoring rubric, and who defined it?
3. Is 60 → 5 minutes per candidate or per batch? How was it measured?
4. How are failures handled: retries, queues, partial results?

### Audio analysis + Storybook
1. Why three providers? How do you combine their outputs? (This is your polymorphism example; see Part A.)
2. Storybook: how many components, which teams used it, and how was it versioned?

---

## Part D: Conciselabs

### Natural-language-to-SQL
1. Exactly which part did you build?
2. How was the schema given to the model? What about large schemas?
3. How did you stop destructive queries (`DROP`, `DELETE`)? A read-only DB role? Parsing the SQL?
4. How did you check that the generated SQL was correct? What happened when a query failed: was the error sent back to the model to retry?
5. Can a user inject malicious instructions through the question?
6. **Write 3 example SQL queries the system would generate**, including one with a join. (After [week 2](week:2) this should be easy.)

### Google Sign-In
1. Which OAuth flow was it? *(Learn the answer in [OAuth 2.0 and OIDC](lesson:auth-oauth-oidc).)*
2. What's the difference between an ID token and an access token?
3. Where were the session and tokens stored? How did logout work?

### PostgreSQL optimisation
1. Which query was slow? How did you find it?
2. What did you change: an index, the query, an N+1 fix, caching?
3. Before and after numbers? **If you can't answer these, remove the bullet.**

---

## Part E: Public repos (Friday, Promitly, super-agent)
For each one:
1. Explain the architecture in 2 minutes, with a diagram.
2. What's the hardest bug you hit, and how did you fix it?
3. What design decision would you change now, and why?
4. What did AI write and what did you write? *(Have an honest, confident answer: "I used Claude Code heavily; I owned the design and reviewed every module. For example, I changed X because Y.")*
