---
title: The 16-week plan
summary: AI Engineer interview prep — 1–2 hours a day, 7 Dec 2026 to 28 Mar 2027.
start: 2026-12-07
weeks: 16
---

**Goal:** be ready for AI Engineer (full-stack) interviews at any company, in this order of preference: remote international, international on-site, then Indian product companies, MNCs and AI startups.

**Budget:** 1–2 hours a day alongside a full-time job, about 11 hours a week.

**Window:** 16 weeks, **Mon 7 Dec 2026 → Sun 28 Mar 2027**. Start applying to lower-priority companies from [week 10](week:10) and to top-priority ones from [week 14](week:14).

## The diagnosis

1. **Your output is ahead of your understanding.** You've shipped real AI systems, but AI wrote much of the code and you skimmed it. Interviews test what's in your head.
2. **Your resume makes claims you can't defend yet**, and four of its numbers weren't real. See the [resume review](guide:resume-review). This is probably what really ended the Celonis round: the resume said "PostgreSQL query optimisation" and "authentication/session handling", and then joins and the auth protocol got no answer. Once one claim collapses, the interviewer stops trusting the rest.
3. **You already have the examples. You just haven't connected them to the concepts.** Polymorphism, OAuth/OIDC, JWT, evals, routing and guardrails all exist in your own work and repos. See the concept map in [project defense](guide:project-defense).
4. **Your strongest real asset is buried:** 58% → 93% accuracy using evals, plus the Friday, Promitly and super-agent repos.

## Non-negotiable rules

1. **No claim on your resume that you can't defend through 3 follow-up questions.** If you can't defend it, remove it or learn it.
2. **Every number needs a source you can describe:** the dataset, how it was measured, and the before and after. If there's no source, the number goes.
3. **No AI writing code during prep exercises.** Try first. Use Claude afterwards to explain or review. The only exception is the LangChain comparison build in week 10.
4. **At work, follow the "explain it back" rule:** don't merge AI-written code you couldn't defend in an interview. Write one line a day on the Log page: *"Chose X over Y because Z."* That becomes your story bank.
5. **Say every topic out loud.** Finish each topic with a 2-minute spoken explanation and record it on your phone. If you can't say it, you don't know it yet.
6. **Fill in the weekly log every Sunday.** If you miss a week, push the schedule back; don't skip the week.
7. **Stay on this site.** Everything you need (theory, videos, flashcards, the plan) is here. The only reason to leave is to solve a LeetCode problem, in Python.

## Weekly rhythm (~11 h)

| When | Time | What |
|---|---|---|
| Mon–Fri | 30 min | DSA: 1–2 problems in Python, no AI. 25 minutes trying, then watch the solution video here, then redo it the next day |
| Mon–Fri | 60 min | The day's lesson: theory and video, notes, a small exercise, then a 2-minute spoken explanation |
| Sat | 2 h | A build session (hands-on, which is how you learn best) |
| Sun | 1–1.5 h | A mock interview with Claude on the week's topics, then the weekly log and flashcard review |

**How to work with Claude each week:** say *"start week N"*. Claude quizzes you during the week and runs the Sunday mock.

## Phases

| Phase | Weeks | Dates | Focus |
|---|---|---|---|
| [0. Repair](phase:0) | W1 | 7–13 Dec | Make the resume honest, clean up GitHub, defend your own projects, set up measurements at work |
| [1. Fundamentals](phase:1) | W2–W5 | 14 Dec – 10 Jan | SQL, databases, auth and web security, OOP and design patterns, language runtimes |
| [2. AI engineering](phase:2) | W6–W10 | 11 Jan – 14 Feb | LLM fundamentals, RAG in depth, evals, production concerns, agents; **flagship build** |
| [3. System design](phase:3) | W11–W14 | 15 Feb – 14 Mar | General system design, then system design for LLM products |
| [4. Interview mode](phase:4) | W15–W16 | 15–28 Mar | Full mock interview loops, tailoring the resume per company, applying |
| Throughout | W1–W16 | – | DSA (30 min a day), behavioral story bank, flashcard review |

**Holiday buffer:** the weeks of 21 Dec and 28 Dec may be lighter. If you lose one, push everything back a week; the 16-week window becomes 17.

## What a typical AI Engineer interview loop tests

| Round | What they probe | Covered in |
|---|---|---|
| Recruiter or hiring-manager screen | Your projects, ownership, the numbers on your resume | [Phase 0](phase:0), [project defense](guide:project-defense) |
| Coding | Practical coding (APIs, parsing, async) and/or LeetCode mediums | DSA track, [Phase 1](phase:1) |
| Fundamentals | SQL, auth, OOP, HTTP, language runtimes | [Phase 1](phase:1) |
| AI/LLM depth | RAG, evals, latency and cost, agents, fine-tuning vs RAG | [Phase 2](phase:2) |
| System design | General plus LLM systems | [Phase 3](phase:3) |
| Behavioral | Ownership, failure, conflict, reasons for leaving, how you use AI tools | [Behavioral guide](guide:behavioral) |
| Take-home (some companies) | Build a small RAG or agent app | The [flagship build](guide:flagship-rag) is your rehearsal |
