---
title: How AI Engineer Interview Loops Work
summary: Learn what each round of a 2026 AI Engineer loop grades, why one collapsed claim can sink a whole interview, and how to handle questions you can't answer or questions about AI-assisted work.
week: 1
order: 2
minutes: 30
tags: [interviews, strategy, communication]
---

An interview loop is a set of conversations, and each one collects evidence for a different question. Once you know the question behind each round, you can prepare the evidence instead of memorising trivia. This lesson maps the rounds, then uses the Celonis round to show the habits that change the outcome.

## The loop at a glance

Most AI Engineer loops in 2026 have this shape. The order changes between companies (your Celonis interview was a hiring-manager round that came through a referral), but the pieces are familiar.

```mermaid
flowchart LR
  A["Application or referral"] --> B["Recruiter screen"]
  B --> C["Hiring manager: project deep-dive"]
  C --> D["Technical rounds"]
  D --> E["Behavioral and values"]
  E --> F["Debrief and decision"]
  F --> G["Offer and negotiation"]
  C -.-> H["Take-home or work trial (some companies)"]
  H -.-> D
```

"Technical rounds" usually means two to four of these: coding (DSA or practical), fundamentals, AI/LLM depth and system design. A typical loop is four to seven conversations over two to six weeks. Big companies tend to be slower. Startups can finish in a week.

:::tip[Ask for the map]
Recruiters will almost always tell you the rounds, how long each one is, and which languages or tools are allowed. Ask on the first call: "Could you walk me through the remaining rounds, and is there a policy on AI coding tools?" Preparing for the actual loop beats preparing for every possible loop.
:::

## What each round grades

| Round | Length | What they're really grading | Common way to fail | Where this plan covers it |
|---|---|---|---|---|
| Recruiter screen | 20–30 min | Fit, motivation, logistics (notice, location, pay), clear communication | Rambling intro; vague reason for leaving; naming a low number | [Playbook](lesson:interview-day-playbook), [applying](lesson:tailoring-and-applying) |
| Hiring manager / project deep-dive | 45–60 min | Ownership, depth, decisions, numbers, honesty | Textbook answers; "we" with no "I"; numbers with no source | [Project defense](guide:project-defense) |
| Coding: DSA | 45–60 min | Problem solving, communication, clean code, testing | Coding in silence; coding before clarifying | [DSA method](guide:dsa-method) |
| Coding: practical | 60–90 min | Building something real: an endpoint, a parser, async calls, debugging an unfamiliar codebase | Over-engineering; never running the code | [Week 5](week:5), the flagship |
| Fundamentals | 30–60 min | SQL, auth, HTTP, OOP and runtimes, explained from first principles | Definitions with no example | [SQL joins](lesson:sql-joins), [auth](lesson:auth-sessions-jwt), [OOP](lesson:oop-polymorphism-solid) |
| AI/LLM depth | 45–60 min | RAG, evals, latency and cost, failure modes, judgment | Accurate but high-level, with no numbers | [Retrieval quality](lesson:rag-retrieval-quality), [evals in practice](lesson:evals-in-practice), [production](lesson:llm-production) |
| System design (general and LLM) | 45–60 min | Structure, trade-offs, scale; for LLM systems also evals, guardrails and cost | Skipping requirements; no eval plan | [SD framework](lesson:sd-framework), [RAG at scale](lesson:sd-llm-rag-at-scale) |
| Behavioral | 30–45 min | Ownership, conflict, failure, learning, reasons for leaving, AI-tool use | No result; blaming others; "we" throughout | [Behavioral](guide:behavioral) |
| Take-home | 2–8 h, sometimes a paid trial day | Scoping, code quality, README, tests, evals | Building too much; no README explaining decisions | [Flagship RAG](guide:flagship-rag) |

A few rounds need more detail, because they look different for AI Engineers.

### Coding: DSA vs practical
DSA rounds are LeetCode-style problems, usually mediums, common at big tech and many Indian product companies. Practical rounds ask you to build something that resembles the job: an endpoint that calls an LLM with retries, a parser for messy JSON, or a bug hunt in an unfamiliar repo. Product companies and AI startups lean this way. Daily DSA covers the first; your Saturday builds cover the second.

### AI/LLM depth
This round separates an AI Engineer from a full-stack engineer who has called an LLM API. Expect follow-ups like these:
- "How did you choose the chunk size? What did you compare?"
- "How do you know the new version is better? On what dataset?"
- "What's your cost per query, and your time to first token?"
- "What happens when retrieval returns nothing relevant?"

Each wants a number or a method. "We used hybrid search and reranking, which improved quality" gets a polite nod and a low score.

### System design, including LLM design
Expect a classic problem (URL shortener, notification system) or an LLM one (RAG over millions of documents, an extraction pipeline). LLM versions add an eval plan, guardrails, model routing, streaming latency and cost per request.

### Take-homes and work trials
Startups and remote-first companies often swap a coding round for a take-home ("build a small RAG app over these documents") or a paid trial day. They grade judgment more than volume: what you chose not to build, how you tested it, and whether your README explains the trade-offs with numbers.

### AI tools inside interviews
Some companies now run rounds where you're expected to use an AI assistant, and grade how you direct and verify it. Others forbid it. Ask, then follow the rule exactly. A hidden tool in a no-AI round is an integrity problem, not a shortcut.

## How loops differ by company type

These are typical patterns, not rules. Two companies of the same type can run very different loops, so always confirm with the recruiter.

| Company type | Typical shape | What weighs most | Watch for |
|---|---|---|---|
| Big tech | Online assessment or phone screen, then 4–6 rounds: 2–3 coding, 1 system design, 1 behavioral, sometimes an AI/ML domain round; then a committee or leveling step | DSA and structured behavioral answers | Slow (often 4–10 weeks); the level you're given decides your pay band |
| Product companies (mid-size and late-stage, like Celonis) | Recruiter, a hiring-manager deep-dive early, practical or live coding, system design, team fit | Depth on your own projects; fundamentals picked from your resume | Every resume line is a possible question |
| AI startups | Founder or CTO call, take-home or paid trial, one deep technical conversation | Shipping speed, LLM judgment, evals, product sense | Fast; may ask you to build live with AI tools; ask about runway |
| Remote-international companies | Recruiter, async take-home or pair programming, design, values; sometimes a written exercise | Written communication, self-management, time-zone overlap | For candidates in India, often contractor or EOR hiring; "remote" may be limited to certain countries |
| Indian product companies and MNCs | Timed online DSA test, 2–3 technical rounds, a managerial round, an HR round | DSA, fundamentals, one project discussion | Notice period and current-CTC questions in the HR round |

This video is about ML Engineer loops, a close cousin. The structure is the same. AI Engineer roles swap model-training depth for application depth: RAG, evals and product.

::video{id="s-MaQ6S9_DA" title="ML Engineer Interviews Explained (in 5 Minutes) — Aced (formerly Exponent)"}

## What a hiring manager is really testing in a project deep-dive

"Walk me through a project" sounds friendly. It's actually the round with the most signal, because the hiring manager can go as deep as they like into something only you know.

They're testing four things.

| Signal | What they ask | A strong answer sounds like | A weak answer sounds like |
|---|---|---|---|
| Ownership | "What exactly did you build?" | "I built the router and the eval set. A colleague owned ingestion." | "We built a RAG system." |
| Depth | "How does that work underneath?" | Goes three levels down: what, how, and why it works that way | Repeats the first answer in different words |
| Decisions and numbers | "Why that and not the alternative? How did you know it worked?" | "We compared X and Y on 200 labelled questions. Y won on recall@5, 0.71 vs 0.58." | "It worked much better." |
| Honesty | "Where does this number come from?" | Precise about the method and its limits | Vague, defensive, or a number that shifts under questioning |

(The 0.71 vs 0.58 figures are illustrative, not yours.)

Their technique is a **follow-up ladder**. They pick one line from your resume and climb: what did you build → how does it work → why this design → what else did you consider → how did you measure it → what would you change. By the third or fourth rung, memorised answers run out and only real understanding is left.

This mock is a long, realistic deep-dive on a backend project, followed by a debrief on ownership signals. It starts at the project overview.

::video{id="c3TE7h9gA4g" title="Senior FAANG Engineer Behavioral Mock Interview | With Analysis — Aced (formerly Exponent)" start="195"}

## Case study: the Celonis round

This isn't about blame. You've shipped real AI systems, and the round still went badly. Understanding exactly why is the most useful thing you can take from it.

Here's what happened, and what the interviewer most likely concluded from each answer.

| Question | What you said | What the interviewer probably concluded |
|---|---|---|
| Polymorphism | A correct textbook definition, with no example from your own code | "Knows the term. Not sure he's used it on purpose." |
| Auth protocol | "JWT… I don't know." | The resume says "authentication/session handling", and JWT is a token format, not a protocol. **First claim collapses.** |
| SQL joins | Couldn't explain them | The resume says "PostgreSQL query optimisation". You can't optimise queries you can't explain. **Second claim collapses.** |
| Your RAG work | Accurate but high-level, no numbers | His strongest area sounded like a summary of a blog post. |

Each of these answers alone was recoverable. Plenty of people get hired after one weak answer. The damage came from the **pattern**.

An interviewer starts with a belief formed from your resume, and every answer updates it. When one claim collapses, they quietly discount the others. When two collapse, they discount everything, including the claims that are completely true. By the time you reached RAG, an answer that might otherwise have been fine needed to be excellent, with numbers, to win back trust.

That's why the plan's first rule is "no claim you can't defend through three follow-ups". Your resume isn't a list of everything you've touched. It's a list of everything you're inviting the interviewer to drill into.

:::yourwork[Turn each Celonis answer into a fix]
- **Polymorphism:** find the real example in your own code (super-agent's provider interface, or the Tern audio analysis if it really worked that way), using Part A of [project defense](guide:project-defense) and [OOP and SOLID](lesson:oop-polymorphism-solid).
- **Auth protocol:** learn OAuth 2.0 and OpenID Connect properly in [week 4](week:4), with [sessions and JWT](lesson:auth-sessions-jwt) and [OAuth and OIDC](lesson:auth-oauth-oidc). Until then, the resume says only what you can defend.
- **SQL joins:** [week 2](week:2) and [SQL joins](lesson:sql-joins). Remove "query optimisation" unless you can say what you changed and what it did.
- **RAG with numbers:** the [flagship RAG project](guide:flagship-rag) and [evals in practice](lesson:evals-in-practice) give you measured numbers that are yours.
- This rejection is story #5 in your [behavioral bank](guide:behavioral). After 16 weeks it becomes a strong "failure and what I learnt" answer.
:::

## The "5 whys" drill

This is the follow-up ladder, run on yourself before an interviewer does it.

1. Pick one resume bullet.
2. Ask "why?" or "how?" about your answer, five times in a row.
3. Write each answer in your own words. No AI, no notes.
4. Mark where you stall.

Where you stall tells you what to do next. Either **learn it** (a concept gap), **measure it** (a missing number), or **reword the bullet** (the claim is bigger than what you did). If you stall before the third why, the bullet isn't ready to send.

:::example[5 whys on the MeitY intent router]
The parts in brackets are yours to fill. Don't guess them; find them.

1. **Why did you add an intent router?** To answer greetings and harmful queries with static responses, so they never reach the retrieval pipeline.
2. **Why does that matter?** Each pipeline call costs [N LLM calls and about X seconds]. A static reply is almost free and instant.
3. **Why an LLM classifier rather than rules or a small model?** [Your real reason, for example mixed Hindi-English input that keyword rules missed.]
4. **How do you know it routes correctly?** [MEASURE: hand-label 100 real queries and compare. Report accuracy and, more importantly, how many real questions it sent to "greeting".]
5. **What happens when a real question is misrouted?** [The real fallback, or the honest version: "There's no fallback today. I'd add a confidence threshold and send anything uncertain to the full pipeline."]
:::

Run the same drill on your best bullet, 58% → 93% at Tern. The ladder an interviewer would climb looks like this:
- What exactly was being assessed, and what does "accuracy" mean here?
- How many examples were in the eval set, and who labelled them?
- Which single change gave the biggest jump, and why did it help?
- How do you know you didn't overfit the prompts to the eval set?
- How would you catch a regression a month after release?

:::tip[Say it, don't just write it]
Say each answer out loud in 30–45 seconds and record it. Written answers hide hesitation. Spoken ones expose it, which is the point.
:::

## How to say "I don't know" well

You will hit questions you can't answer. Everyone does. What gets graded is what happens next.

A bare "I don't know" ends the thread and gives the interviewer nothing to score. Bluffing is worse: experienced interviewers notice, and they drill exactly there.

Use three parts, in about 30–60 seconds:

1. **What I do know.** Anchor to something nearby that you're sure of.
2. **How I'd reason about it.** Think out loud and state your assumptions.
3. **How I'd find out.** A concrete method: the docs, the code, an experiment, a measurement.

:::example[1. "What auth protocol did you use for Google Sign-In?"]
**What happened at Celonis:** "JWT… I don't know."

**Why it hurt:** JWT is a token format, not a protocol, and the answer stopped there.

**Better, and honest even if you only built part of it:**
"Sign in with Google is built on OpenID Connect, which is an identity layer on top of OAuth 2.0. My part was [what you actually built, for example the frontend integration and the session handling after login]. What I'm not certain of is whether our backend used the authorization-code flow or accepted an ID token posted from the browser. I'd check whether the backend exchanged a code at Google's token endpoint; if it did, that's the code flow. Either way, the ID token is a JWT, and the backend has to verify its signature against Google's public keys and check the audience, issuer and expiry before it creates a session."

After [week 4](week:4) you'll know the details and will have checked the real code, so you won't need the uncertain middle part.
:::

:::example[2. "How does an HNSW index find neighbours, and what does ef_search do?"]
"I haven't tuned HNSW in depth, but here's what I know. It's an approximate nearest-neighbour index, used by pgvector and many vector databases, and it trades a little recall for much faster search than a full scan. As I understand it, it's a layered graph: sparse upper layers for long jumps, and a dense bottom layer for the local search. I believe ef_search controls how many candidates the search keeps in play, so raising it improves recall and costs latency. To be sure, I'd check the pgvector docs, then measure recall@10 against exact search on our own data at a few ef_search values, and pick the point where recall stops improving much."
:::

:::example[3. "What was the per-turn latency on your voice platform?"]
"I didn't measure per-turn latency percentiles at the time, and that's a real gap. What I do know is the path for each turn: speech-to-text, then the LLM, then ElevenLabs text-to-speech, all over LiveKit, and [where you actually saw delays]. If I were measuring it now, I'd timestamp each hop, log p50 and p95 per stage for a week, and work on the biggest stage first. For voice, the usual first win is streaming the LLM's output into text-to-speech instead of waiting for the full response."
:::

Phrases to swap:

| Instead of | Say |
|---|---|
| "I don't know." | "I haven't worked with that directly. Here's how I'd reason about it…" |
| "We did that." | "My part was…" |
| "It improved a lot." | "It went from X to Y on [dataset], measured by [method]." |
| "Sorry, I'm bad at this." | "Let me think out loud for a moment." |
| A confident guess | "I'd want to check that before stating it as fact. My best guess is X, because Y." |

:::warning[The formula is not a disguise]
The three-part answer works for things outside your experience. It doesn't work for claims on your own resume. If you can't explain something you listed, no phrasing will save it. Fix the resume.
:::

## Talking about AI-assisted work

In 2026 most engineers use AI coding tools, and interviewers know it. They're testing whether you understand what shipped, whether you made the decisions, and whether you can catch the AI when it's wrong.

Two ways to get this wrong:
- **Hiding it.** You imply you hand-wrote everything, then can't explain a module when asked. That's the Celonis pattern again.
- **Over-crediting it.** "Claude built most of it" tells the interviewer you were a spectator.

The honest middle is also the strongest answer.

:::interview[How do you use AI coding tools?]
"I use Claude Code heavily, mostly for scaffolding, boilerplate and first drafts. I keep the parts that matter for myself: the design, the interfaces and data model, and the evals that tell us whether it works. I review every diff, and I don't merge anything I couldn't explain in a code review. For example, [a real case: the AI proposed X, and I changed it to Y because Z]. AI made writing code cheaper, so the bottleneck moved to judging code, and that's where I put my time."
:::

:::yourwork[Build the evidence now]
The "explain it back" rule (plan rule 4) is what makes that answer true. One line a day, "Chose X over Y because Z", gives you 40 or more real examples by week 10. Pick the three best for interviews. For Friday, Promitly and super-agent, be ready to say exactly what you designed, what the AI drafted, and one thing you changed after review.
:::

## Thinking aloud

The interviewer can only grade what they hear. Ten silent minutes give them nothing to score, even if you reach the right answer at the end.

How to do it well:
- **Narrate intent, not keystrokes.** "I'll keep a hash map from value to index so each lookup is O(1)" is useful. "Now I'm writing a for loop" isn't.
- **Turn assumptions into questions.** "I'll assume the input fits in memory. Is that OK?"
- **Signpost.** "I have a brute force. Let me check its complexity before I try to improve it."
- **Name what you're stuck on.** "I can't see how to avoid the nested loop yet. The repeated work is…" Interviewers often give a hint when they can see exactly where you're stuck.
- **Keep silences short.** Think quietly for up to 20–30 seconds, then say where you are.

The same habit works in design and deep-dive rounds. Practise it once a week: solve one DSA problem out loud while recording yourself, then listen back for the moments you went quiet.

## Check yourself

:::question[What are the main rounds in an AI Engineer loop, and what does each one grade?]
Recruiter screen (fit, motivation, logistics), hiring-manager deep-dive (ownership, depth, decisions, numbers, honesty), coding (DSA problem solving or practical building), fundamentals (SQL, auth, OOP, HTTP from first principles), AI/LLM depth (RAG, evals, cost, latency, judgment), system design including LLM systems (structure, trade-offs, an eval plan) and behavioral (ownership, failure, conflict, reasons for leaving). Some companies add a take-home, which grades scoping and judgment.
:::

:::question[What four things is a hiring manager testing in a project deep-dive?]
Ownership (what I built versus the team), depth (can I go three levels down), decisions and numbers (why this over the alternative, and how I measured it) and honesty (precise about where numbers come from and their limits). They test it with a follow-up ladder on one resume line: what, how, why, alternatives, measurement, what I'd change.
:::

:::question[Why did two weak answers at Celonis hurt more than two weak answers on their own?]
Because both were resume claims: "authentication/session handling" and "PostgreSQL query optimisation". When a claim collapses, the interviewer discounts the rest of the resume, including the true parts. After two, even the RAG answer needed to be excellent and backed by numbers to restore trust, and it was high-level. The pattern did the damage, not any single answer.
:::

:::question[How do you answer a question when you don't know the answer?]
Three parts in 30–60 seconds: what I do know (anchored to something nearby that I'm sure of), how I'd reason about it (thinking aloud, stating assumptions) and how I'd find out (docs, code, an experiment or a measurement). I never bluff and never stop at "I don't know". This doesn't rescue claims on my own resume; those I must be able to defend.
:::

:::question[What auth protocol does Sign in with Google use, and why is "JWT" the wrong answer?]
OpenID Connect, an identity layer on top of OAuth 2.0. JWT is a token format, not a protocol: the ID token Google returns is a JWT, which the backend verifies (signature against Google's public keys, plus audience, issuer and expiry) before creating its own session. Depending on the integration, the flow is the authorization-code flow or the browser receiving the ID token directly.
:::

:::question[How much of your code is written by AI?]
"A lot of the first drafts, and I'm comfortable saying so. I own the design, the interfaces and the evals, I review every diff, and I don't merge anything I couldn't explain in a code review. For example, [a real case where I caught or changed AI output]. AI made code cheap to write, so I spend my time judging it."
:::

:::question[What is the 5 whys drill, and what do you do where you stall?]
Take one resume bullet and ask "why?" or "how?" five times, writing each answer in my own words. Where I stall, I either learn the concept, measure the missing number, or reword the bullet to match what I actually did. If I stall before the third why, the bullet isn't ready to send.
:::

:::question[How do AI startup loops typically differ from big tech loops?]
Startups are usually faster (one to three weeks) and lean on a founder conversation, a take-home or paid trial, and deep questions about shipping and LLM judgment, with less DSA. Big tech usually runs standardised rounds with heavier DSA, a system design round, structured behavioral questions and a leveling step, over several weeks. These are patterns, so I confirm the actual loop with the recruiter.
:::
