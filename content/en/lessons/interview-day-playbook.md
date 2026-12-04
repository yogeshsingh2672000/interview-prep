---
title: Interview-Day Playbook
summary: Round-by-round scripts for interview day, from a 90-second intro to the follow-up email, plus printable checklists for the night before and the day itself.
week: 15
order: 1
minutes: 30
tags: [interviews, communication, checklist]
---

[How AI Engineer interview loops work](lesson:interview-loop) explained what each round grades. This lesson is what you actually do on the day, round by round. Read it fully once in week 15, then re-read the section you need 30 minutes before each real interview.

## The first two minutes

Interviews start before the first question: a relaxed greeting, a one-line answer to "how's your day?", and then, almost always, "Tell me about yourself."

That answer sets the agenda, because interviewers ask about whatever you mention. So mention what you want to be asked about, and nothing you can't defend.

Structure it in four parts (60–90 seconds, about 150–200 words):
1. **Present.** Who you are as an engineer, in one sentence.
2. **Proof.** Two or three things you built, with real numbers.
3. **Why this role.** One specific reason.
4. **Hand-off.** Point at the topic you'd most like them to pick up.

:::interview[Tell me about yourself (60–90 seconds)]
"I'm Yogesh, an AI engineer with about four years of full-stack experience in Python and TypeScript. My recent work has centred on production LLM systems: document extraction, RAG, voice AI and evals.

Right now I'm at Digital India Corporation, deployed at the Ministry of Electronics and IT, where I build document-AI tools. One is an LLM-based validator that flags anomalies in government recruitment-rules documents. Another is a conversational RAG assistant with an intent router in front of it [add your measured result, e.g. "which keeps X% of queries out of the retrieval pipeline"].

Before that I spent just over two years at Tern Group. I built a real-time voice AI interview platform with automated reports, which cut manual screening effort by 80%, and an evaluation workflow in Braintrust that took our AI assessment accuracy from 58% to 93%.

Outside work I build in public, most recently [your flagship RAG project and its headline eval number].

I'm looking for [a team that ships LLM features to real users and takes evals seriously], and [one specific thing about this company] is why I applied. Happy to go deeper on any of it. The eval work is probably the most interesting story."
:::

Fill every bracket with something true before you use it. Then time yourself. If it runs over 90 seconds, cut the weakest sentence, not the numbers.

:::yourwork[Facts to lock before week 15]
- The MeitY result: use the router or validator number you measured in weeks 1–6. If there isn't one, drop the bracket rather than soften it into a vague claim.
- The flagship headline number from your week 8–10 eval harness.
- If you add 60 → 5 minutes, know whether it's per candidate or per batch.
- Record the intro on your phone, and check that every sentence could survive three follow-ups.
:::

Variants:
- **Recruiter screen (30 seconds):** present, one number, why this role.
- **Startup founder:** lead with what you shipped end to end (the voice platform) and how quickly.
- **Big tech:** keep it tight and let the structured rounds do the rest.

:::warning[Intro mistakes]
- Starting from college and walking through every job in order.
- Listing technologies instead of outcomes ("I know React, Node, Python, AWS…").
- Mentioning anything you can't survive three follow-ups on. The intro is an invitation to drill.
:::

::video{id="5F32KdQ0yvU" title="Tell Me About Yourself? A Different Approach — Jeff H Sipe (Practice Interviews)"}

## The project deep-dive

Use the same six steps for every project. Aim for about two and a half minutes, then stop and let them drill.

| Step | What to say | Time |
|---|---|---|
| 1. Context | The company, the users, the scale | 15–20 s |
| 2. Problem | What was broken or missing, and why it mattered | 15–20 s |
| 3. My role | What you owned, and what others owned | 10–15 s |
| 4. Decisions and trade-offs | Two or three decisions: "I chose X over Y because Z" | about 60 s |
| 5. Result with numbers | Before and after, and how it was measured | 15–20 s |
| 6. What I'd change | One honest improvement | 15 s |

:::example[Skeleton for the 58% → 93% story]
- **Context:** At Tern Group, [what the AI assessments were and who used them].
- **Problem:** The AI's assessments matched [human graders, or the expected outcome] only 58% of the time, so [the consequence, e.g. recruiters re-checked everything by hand].
- **My role:** I built the evaluation workflow in Braintrust and iterated on the prompts and output validation. [Who else was involved.]
- **Decisions:** [Decision 1, e.g. building a labelled eval set of N examples before changing any prompt.] [Decision 2, e.g. structured prompts with a fixed output schema.] [Decision 3, e.g. validating outputs and retrying on schema failures.]
- **Result:** 58% → 93% on [eval set: size, source, who labelled it], scored by [scorer type].
- **What I'd change:** [e.g. a separate held-out set, so the prompts couldn't overfit to the eval set.]
:::

Have a five-box architecture sketch ready for each main project, and offer it: "Would it help if I sketched the architecture?" Drawing slows you down in a good way and gives the interviewer something to point at. The answers to every bracket belong in your [project defense](guide:project-defense) notes.

## The coding round

A 45-minute DSA round, minute by minute:

| Minutes | Step | What you say or do |
|---|---|---|
| 0–5 | Clarify | "Let me restate the problem… Can the input be empty? Duplicates? Roughly how large is n?" |
| 5–8 | Examples | Walk through one normal example and one edge case by hand |
| 8–12 | Brute force | "The simple approach is X, which is O(n²). Should I code it, or look for something better first?" |
| 12–20 | Optimise | Name the repeated work and the pattern that removes it |
| 20–35 | Code | Narrate intent, use clear names, keep functions small |
| 35–42 | Test | Trace your example line by line, then empty input, one element, duplicates |
| 42–45 | Complexity | Time and space, and what you'd change for much larger inputs |

### Stuck at minute 15
Everyone gets stuck sometimes. Silence is what fails people, not being stuck.

1. **Say it.** "I'm stuck on avoiding the nested loop. Let me think out loud."
2. **Go back to the brute force.** What work does it repeat?
3. **Run the pattern list.** Sorted input → two pointers or binary search. "Have I seen this before?" → hash map. Contiguous subarray → sliding window or prefix sums. Top k → heap. All combinations → backtracking. Grid or graph → BFS or DFS. Overlapping subproblems → dynamic programming. (See the [DSA method](guide:dsa-method).)
4. **Try a tiny example by hand** and look for structure.
5. **Ask for a hint the right way.** "I see two directions, X and Y. Is one of them closer to what you have in mind?" A well-used hint costs far less than ten minutes of silence.
6. **By about minute 25, code the brute force cleanly** if the better solution still isn't there. Working, tested code beats a half-finished clever version.

### Practical coding rounds
The steps are the same with a different emphasis. Get the simplest version running early, run it often, handle errors (timeouts, malformed JSON, rate limits), write at least one test, and finish by saying what you'd add with more time. If AI tools are allowed, use them the way you would at work, and narrate how you're checking what they produce.

::video{id="XKu_SEDAykw" title="How to: Work at Google — Example Coding/Engineering Interview — Life at Google"}

## The system design round: time-boxing

Most weak design rounds aren't wrong. They run out of time before reaching the interesting part. Set the budget before you start.

| Phase | 45 min | 60 min | What you produce |
|---|---|---|---|
| Requirements | 5 | 7 | Functional, non-functional, scale; confirmed with the interviewer |
| Estimates (only if they matter) | 2 | 3 | Requests per second, storage, tokens and cost per request |
| API and data model | 5 | 7 | Main endpoints and entities |
| High-level design | 10 | 15 | Boxes and arrows, with one request traced end to end |
| Deep dives (two) | 15 | 20 | Bottlenecks, failure modes, trade-offs |
| Wrap-up | 3 | 5 | Risks, monitoring, what you'd build next |

Check in out loud at each transition: "I'm about 15 minutes in. I'd like to lock this high-level design and go deep on retrieval and evals. Does that work for you?"

For LLM problems, your deep dives should usually include the eval plan, guardrails, latency (time to first token, streaming), cost per request, and fallbacks when a model or provider fails. The full method is in [the system design framework](lesson:sd-framework) and [designing LLM products](lesson:sd-llm-products).

## Behavioral: STAR in two minutes

| Part | Time | Content |
|---|---|---|
| Situation | 15–20 s | Just enough context to follow |
| Task | 10–15 s | What you were responsible for |
| Action | 60–75 s | Two or three things you did, in order |
| Result | 15–20 s | A number if there is one, then the lesson |

Say "I", not "we". Spend most of the time on Action. Always end with a result or a lesson. Have 8–10 stories ready from your [story bank](guide:behavioral), each able to answer two or three different questions.

:::interview[Why are you leaving after about a year?]
"I joined Digital India Corporation for [your real reasons, e.g. better pay and the stability of a government-linked role], and the work has been good: [the validator and the RAG assistant]. Over the year I've realised I want [your real reason, e.g. to ship AI products to users at a product company's pace, alongside a larger AI engineering team]. That's what this role offers, which is why I'm here."

Fill the brackets with what's true. Stay positive about MeitY, give one or two sentences of why, then turn to the role.
:::

## Asking clarifying questions

Clarifying questions signal seniority, not weakness. Keep a small bank ready.

- **Coding:** "What's the input size? Can values be negative or repeated? Should I optimise for time or memory? What should happen on invalid input?"
- **System design:** "Who are the users, and how many? What matters most: latency, cost or accuracy? Is it read-heavy or write-heavy? Any compliance rules on the data?"
- **LLM design:** "How do we know an answer is good? Is there a labelled set or human review? What's the target time to first token? Which models are we allowed to use?"
- **Behavioral:** "Would you like a work example or a side-project example?" Use this only when the question is genuinely open.
- **Any round:** "Just to check I've understood, you're asking…"

## Handling pressure and follow-ups

Pushback comes in three kinds. A **depth probe** checks whether your understanding goes further. A **stress test** checks whether you stay calm. And sometimes **you're simply wrong**. The response is the same each time: pause, then answer precisely.

- **Concede precisely.** "That's fair, I overstated it. More precisely, it's X."
- **Don't guess numbers.** "I haven't measured that, so I won't guess. Here's how I'd measure it."
- **Disagree with reasons.** "I see it differently. My reasoning is X. If Y were true, I'd change my answer."
- **Buy a moment.** "Good question. Let me think for a few seconds."
- **Offer a follow-up.** "I'd like to check that properly. Can I include it in my follow-up email?"

:::warning[Never invent under pressure]
A made-up number is the fastest way to lose an offer. When an interviewer asks "how did you measure that?" and the honest answer is "roughly" or "we didn't", say so and describe how you would. That answer can still score well. A number that falls apart on the next follow-up can't.
:::

If an interviewer is genuinely rude, stay courteous and finish well. It's also information about the team.

## Remote interview setup

Most of your interviews, and all remote-international ones, will be on video.

- **Camera** at eye level, face lit from the front (a window or lamp behind the camera), plain background.
- **Audio:** wired earphones with a mic, or a headset. Laptop speakers cause echo. Test on the actual platform (Zoom, Meet, Teams) the day before.
- **Internet:** sit near the router or use a cable. Keep a phone hotspot ready, and keep the recruiter's email open so you can message them if you drop.
- **Distractions:** close Slack, email and messaging apps, turn on Do Not Disturb, and keep the laptop on charge.
- **Screen sharing:** share one window, not the whole screen. Close tabs with personal information. Make the editor font bigger than feels normal.
- **Shared editors:** ask which language to use and whether you can run code. Type your plan as comments before coding. Don't paste code from elsewhere. Say so before you look something up: "Is it OK if I check the docs for the heapq signature?"
- **Notes:** one page of keywords (intro outline, three stories, your questions) is usually fine. Don't read from it; look at the camera.
- **Time zones:** confirm the time zone in the invite. In March the US and Europe move to summer time on different dates (in 2027, the US on 14 March and the EU on 28 March), and India doesn't change, so offsets shift during exactly your interview weeks.
- **No hidden AI helpers.** Unless the company explicitly allows AI in that round, don't use anything that listens or suggests answers. It's dishonest, interviewers increasingly spot it, and it ends the process.

## Questions to ask them

Ask one or two per round, and never ask what the careers page already answers. Save pay and benefits for the recruiter.

| Interviewer | Good questions |
|---|---|
| Hiring manager | "How do you evaluate LLM features before and after release?" · "What would make someone excellent in this role in the first six months?" · "What's the biggest technical risk on this year's roadmap?" |
| Engineer | "What does a normal week look like?" · "Who owns evals, and how does a prompt change get reviewed?" · "How does the team use AI coding tools?" |
| Recruiter | "What are the remaining rounds, and is there a policy on AI tools?" · "What range is budgeted for this role?" · "Would this be employment through an Indian entity, an employer of record, or a contract?" |
| Startup founder | "What do the next 18 months look like for funding and milestones?" · "What's the one thing the AI product must get right this year?" |
| Remote team | "How are working hours spread across time zones, and how much overlap do you expect?" · "How do decisions get made: written docs, meetings, or both?" |

## After the interview

### Notes within 30 minutes
Memory fades fast. Write this while it's fresh, even after a round that went well.

```text
Company / role / round / interviewer / date:
Questions asked (as close to word-for-word as I can):
Where I was strong:
Where I stalled (exact question + what I said):
What I'd say now:
What their questions told me about the team:
Next step and the date they promised:
```

### Follow-up email
Send it the same day, to the recruiter if you don't have the interviewer's address. Keep it under about 120 words. If you promised to check something, close that loop here. A precise answer to a question you fumbled is one of the few ways to win back a point after the call.

```text
Subject: Thank you – [Role] interview

Hi [Name],

Thank you for the conversation today about [team or role]. I especially enjoyed [one specific topic, e.g. how your team evaluates extraction quality].

On [the question you said you'd check]: [two or three precise sentences].

I'm excited about [one specific reason]. Looking forward to hearing about next steps.

Best regards,
Yogesh
```

If you've heard nothing by the date they gave, wait two working days, then send one short, polite nudge.

## Turn a rejection into the plan

Rejections are normal, even for strong candidates, and loops are noisy. Treat each one as data.

1. **Ask for feedback once.** "Thank you for letting me know. If there's any feedback you can share on where I fell short, I'd really value it as I keep preparing." Many companies won't share details. Don't push.
2. **Classify each stall** from your notes:
   - **Knowledge gap:** you didn't know the concept.
   - **Story gap:** you knew your work but couldn't explain it with decisions and numbers.
   - **Delivery gap:** rambling, silence, or running out of time.
   - **Fit:** the role wanted something you don't do. Note it and move on.
3. **Map each gap to a lesson and a week**, and schedule it within the next two weeks inside your normal hours.
4. **Re-run the exact question** in the next Sunday mock until the answer is solid.
5. **Log it** in your Sunday progress log.

Here's that process applied to the Celonis round:

| Stall | Gap type | Fix | Where |
|---|---|---|---|
| Textbook polymorphism | Story | One real example from your own code | [OOP and SOLID](lesson:oop-polymorphism-solid), [week 5](week:5) |
| "JWT… I don't know" | Knowledge, plus a resume claim | Learn OAuth 2.0 and OIDC; reword the auth bullet | [OAuth and OIDC](lesson:auth-oauth-oidc), [week 4](week:4) |
| SQL joins | Knowledge, plus a resume claim | Joins, and 15 queries on your own schema | [SQL joins](lesson:sql-joins), [week 2](week:2) |
| RAG with no numbers | Story | Measured flagship results | [Flagship RAG](guide:flagship-rag), [evals in practice](lesson:evals-in-practice) |

## Checklists

### The night before
- [ ] Confirm the time, time zone, link and interviewer names from the invite
- [ ] Re-read the job description and mark the five keywords you'll connect to your stories
- [ ] Read the company's recent launches or engineering posts and write down two specific observations
- [ ] Re-read the exact resume version you sent them
- [ ] Rehearse the 60–90 second intro out loud, twice, with a timer
- [ ] Rehearse one two-minute project deep-dive, including where each number comes from
- [ ] Pick three questions to ask them
- [ ] Test the camera, mic, headphones and the interview link
- [ ] Charge the laptop and phone, and check the hotspot works
- [ ] Put water, a pen and blank paper on the desk
- [ ] Decide what you'll wear
- [ ] Stop studying at a fixed time and get seven or more hours of sleep

### The day of
- [ ] Light review only: intro, top three stories, company notes. No new topics.
- [ ] Before a coding round, warm up with one easy problem, solved out loud
- [ ] 30 minutes before: close Slack, email and messaging apps; turn on Do Not Disturb
- [ ] 15 minutes before: open the link, check audio and video, and test the editor or whiteboard tool
- [ ] Increase the editor font size
- [ ] Join two or three minutes early
- [ ] During the round: clarify first, think aloud, check the time at each phase
- [ ] Ask one or two of your prepared questions
- [ ] Within 30 minutes after: write notes with the template
- [ ] Same day: send the follow-up email
- [ ] Update your application tracker with the stage, date and next step

## Check yourself

:::question[Give your 60–90 second "tell me about yourself".]
Present, proof, why this role, hand-off. "I'm an AI engineer with about four years of full-stack experience in Python and TypeScript, focused on production LLM systems." Then the current MeitY work (validator, RAG assistant with intent router), then Tern: the voice AI platform (80% less manual screening effort) and the Braintrust evals (58% → 93%). Close with one specific reason for this company and point them at the eval story. Only true numbers, under 90 seconds.
:::

:::question[What are the six steps of a project deep-dive answer?]
Context (company, users, scale), problem (what was broken and why it mattered), my role (what I owned versus others), decisions and trade-offs (two or three "chose X over Y because Z"), result with numbers (before and after, and how it was measured), and what I'd change. About two and a half minutes, then I stop and let them drill.
:::

:::question[It's minute 15 of a coding round and you're stuck. What do you do?]
Say that I'm stuck and on what, out loud. Go back to the brute force and find the repeated work. Run the pattern list (hash map, two pointers, sliding window, heap, BFS/DFS, DP). Try a tiny example by hand. Ask for a hint by offering two directions. If nothing better appears by about minute 25, code the brute force cleanly and test it.
:::

:::question[How do you time-box a 45-minute system design round?]
Requirements about 5 minutes, estimates about 2 (only if they matter), API and data model about 5, high-level design about 10, two deep dives about 15, wrap-up about 3. I check in out loud at each transition. For LLM systems the deep dives cover evals, guardrails, latency, cost and fallbacks.
:::

:::question[Why are you leaving after about a year?]
One or two true sentences on why I joined (for example, better pay and the stability of a government-linked role), something positive about the work at MeitY, then the real reason I want this kind of role (for example, shipping AI products at a product company's pace with a larger AI team), and a link to this company. No complaints, and no invented motivation.
:::

:::question[An interviewer says, "That number sounds too good. How did you measure it?" How do you respond?]
Calmly and precisely: the dataset (size, source, who labelled it), the metric and scorer, and the before and after. If part of it was rough, say so and explain how I'd measure it properly now. Never defend a number I can't source; concede precisely instead.
:::

:::question[What goes into a follow-up email after an interview?]
A thank-you, one specific thing from the conversation, a precise answer to any question I promised to check, and one line on why I'm excited about the role. Same day, under about 120 words, sent to the recruiter if I don't have the interviewer's address.
:::

:::question[How do you turn a rejection into changes to your plan?]
Ask for feedback once, without pushing. Classify each stall from my notes as a knowledge, story, delivery or fit gap. Map each gap to a lesson and week, schedule it within two weeks, re-run the exact question in the Sunday mock, and log it in the progress log.
:::
