---
title: Interview-Day Playbook
summary: Interview वाले दिन के लिए round-by-round scripts, 90-second intro से लेकर follow-up email तक, साथ में एक रात पहले और उसी दिन के लिए printable checklists।
week: 15
order: 1
minutes: 30
tags: [interviews, communication, checklist]
source_hash: 5e4e3cddb7dd
---

[AI Engineer interview loops कैसे काम करते हैं](lesson:interview-loop) में समझाया गया था कि हर round में किस चीज़ को grade किया जाता है। यह lesson बताता है कि उस दिन आप असल में क्या करते हैं, round by round। Week 15 में इसे एक बार पूरा पढ़ें, फिर हर असली interview से 30 minutes पहले वह section दोबारा पढ़ें जिसकी आपको ज़रूरत है।

## पहले दो minutes

Interview पहले सवाल से पहले ही शुरू हो जाता है: एक relaxed greeting, "how's your day?" का एक line का जवाब, और फिर लगभग हमेशा, "Tell me about yourself."

यह जवाब agenda तय करता है, क्योंकि interviewers वही पूछते हैं जो आप mention करते हैं। इसलिए वही mention करें जिसके बारे में आप पूछा जाना चाहते हैं, और ऐसा कुछ भी नहीं जिसे आप defend न कर सकें।

इसे चार हिस्सों में बनाएँ (60–90 seconds, लगभग 150–200 शब्द):
1. **Present.** एक engineer के तौर पर आप कौन हैं, एक वाक्य में।
2. **Proof.** दो या तीन चीज़ें जो आपने बनाईं, असली numbers के साथ।
3. **Why this role.** एक specific वजह।
4. **Hand-off.** उस topic की तरफ़ इशारा करें जिसे आप चाहते हैं कि वे उठाएँ।

:::interview[Tell me about yourself (60–90 seconds)]
नीचे वाली script interview में English में ही बोलनी है:

"I'm Yogesh, an AI engineer with about four years of full-stack experience in Python and TypeScript. My recent work has centred on production LLM systems: document extraction, RAG, voice AI and evals.

Right now I'm at Digital India Corporation, deployed at the Ministry of Electronics and IT, where I build document-AI tools. One is an LLM-based validator that flags anomalies in government recruitment-rules documents. Another is a conversational RAG assistant with an intent router in front of it [add your measured result, e.g. "which keeps X% of queries out of the retrieval pipeline"].

Before that I spent just over two years at Tern Group. I built a real-time voice AI interview platform with automated reports, which cut manual screening effort by 80%, and an evaluation workflow in Braintrust that took our AI assessment accuracy from 58% to 93%.

Outside work I build in public, most recently [your flagship RAG project and its headline eval number].

I'm looking for [a team that ships LLM features to real users and takes evals seriously], and [one specific thing about this company] is why I applied. Happy to go deeper on any of it. The eval work is probably the most interesting story."
:::

इसे use करने से पहले हर bracket को किसी सच्ची बात से भरें। फिर खुद को time करें। अगर यह 90 seconds से ज़्यादा जाए, तो सबसे कमज़ोर वाक्य काटें, numbers नहीं।

:::yourwork[Week 15 से पहले ये facts पक्के कर लें]
- MeitY result: weeks 1–6 में जो router या validator number आपने measure किया, वही use करें। अगर कोई नहीं है, तो bracket हटा दें, उसे किसी vague claim में नरम न करें।
- Weeks 8–10 के eval harness से flagship का headline number।
- अगर आप 60 → 5 minutes जोड़ते हैं, तो पता होना चाहिए कि यह per candidate है या per batch।
- Intro अपने phone पर record करें, और check करें कि हर वाक्य तीन follow-ups झेल सके।
:::

Variants:
- **Recruiter screen (30 seconds):** present, एक number, why this role।
- **Startup founder:** इससे शुरू करें कि आपने end to end क्या ship किया (voice platform) और कितनी जल्दी।
- **Big tech:** इसे tight रखें और बाकी काम structured rounds को करने दें।

:::warning[Intro की गलतियाँ]
- College से शुरू करना और हर job को क्रम से सुनाना।
- Outcomes के बजाय technologies की list बताना ("I know React, Node, Python, AWS…")।
- ऐसा कुछ भी mention करना जिस पर आप तीन follow-ups न झेल सकें। Intro खुद drill करने का न्योता है।
:::

::video{id="5F32KdQ0yvU" title="Tell Me About Yourself? A Different Approach — Jeff H Sipe (Practice Interviews)"}

## Project deep-dive

हर project के लिए यही छह steps use करें। लगभग ढाई minutes का target रखें, फिर रुकें और उन्हें drill करने दें।

| Step | क्या बोलना है | Time |
|---|---|---|
| 1. Context | Company, users, scale | 15–20 s |
| 2. Problem | क्या टूटा हुआ था या क्या missing था, और यह क्यों मायने रखता था | 15–20 s |
| 3. My role | आपने क्या own किया, और दूसरों ने क्या | 10–15 s |
| 4. Decisions और trade-offs | दो या तीन decisions: "I chose X over Y because Z" | लगभग 60 s |
| 5. Numbers के साथ result | Before और after, और इसे कैसे measure किया गया | 15–20 s |
| 6. मैं क्या बदलूँगा | एक ईमानदार improvement | 15 s |

:::example[58% → 93% story का skeleton]
- **Context:** At Tern Group, [what the AI assessments were and who used them].
- **Problem:** The AI's assessments matched [human graders, or the expected outcome] only 58% of the time, so [the consequence, e.g. recruiters re-checked everything by hand].
- **My role:** I built the evaluation workflow in Braintrust and iterated on the prompts and output validation. [Who else was involved.]
- **Decisions:** [Decision 1, e.g. building a labelled eval set of N examples before changing any prompt.] [Decision 2, e.g. structured prompts with a fixed output schema.] [Decision 3, e.g. validating outputs and retrying on schema failures.]
- **Result:** 58% → 93% on [eval set: size, source, who labelled it], scored by [scorer type].
- **What I'd change:** [e.g. a separate held-out set, so the prompts couldn't overfit to the eval set.]
:::

हर main project के लिए एक five-box architecture sketch तैयार रखें, और खुद offer करें: "Would it help if I sketched the architecture?" Drawing आपको अच्छे तरीके से धीमा करती है और interviewer को इशारा करने के लिए कुछ देती है। हर bracket के जवाब आपके [project defense](guide:project-defense) notes में होने चाहिए।

## Coding round

45-minute DSA round, minute by minute:

| Minutes | Step | आप क्या बोलते या करते हैं |
|---|---|---|
| 0–5 | Clarify | "Let me restate the problem… Can the input be empty? Duplicates? Roughly how large is n?" |
| 5–8 | Examples | एक normal example और एक edge case हाथ से चलाकर देखें |
| 8–12 | Brute force | "The simple approach is X, which is O(n²). Should I code it, or look for something better first?" |
| 12–20 | Optimise | बार-बार होने वाले काम को नाम दें, और वह pattern बताएँ जो उसे हटाता है |
| 20–35 | Code | Intent बोलते जाएँ, साफ़ names use करें, functions छोटे रखें |
| 35–42 | Test | अपना example line by line trace करें, फिर empty input, एक element, duplicates |
| 42–45 | Complexity | Time और space, और बहुत बड़े inputs के लिए आप क्या बदलेंगे |

### Minute 15 पर अटक गए
हर कोई कभी न कभी अटकता है। लोग अटकने से fail नहीं होते, चुप रहने से होते हैं।

1. **बोल दें।** "I'm stuck on avoiding the nested loop. Let me think out loud."
2. **Brute force पर वापस जाएँ।** वह कौन सा काम दोहराता है?
3. **Pattern list चलाएँ।** Sorted input → two pointers या binary search। "क्या मैंने यह पहले देखा है?" → hash map। Contiguous subarray → sliding window या prefix sums। Top k → heap। सारे combinations → backtracking। Grid या graph → BFS या DFS। Overlapping subproblems → dynamic programming। ([DSA method](guide:dsa-method) देखें।)
4. **एक छोटा example हाथ से try करें** और structure ढूँढें।
5. **Hint सही तरीके से माँगें।** "I see two directions, X and Y. Is one of them closer to what you have in mind?" अच्छे से use किया गया hint दस minutes की चुप्पी से कहीं कम महँगा है।
6. **लगभग minute 25 तक, brute force साफ़-साफ़ code करें** अगर बेहतर solution अब भी नहीं मिला। चलता हुआ, tested code आधे-अधूरे clever version से बेहतर है।

### Practical coding rounds
Steps वही हैं, बस emphasis अलग है। सबसे simple version जल्दी चालू करें, उसे बार-बार चलाएँ, errors handle करें (timeouts, malformed JSON, rate limits), कम से कम एक test लिखें, और आखिर में बताएँ कि ज़्यादा time मिलता तो आप क्या जोड़ते। अगर AI tools allowed हैं, तो उन्हें वैसे ही use करें जैसे काम पर करते हैं, और बोलते जाएँ कि आप उनके output को कैसे check कर रहे हैं।

::video{id="XKu_SEDAykw" title="How to: Work at Google — Example Coding/Engineering Interview — Life at Google"}

## System design round: time-boxing

ज़्यादातर कमज़ोर design rounds गलत नहीं होते। वे interesting हिस्से तक पहुँचने से पहले ही time खत्म कर देते हैं। शुरू करने से पहले budget तय करें।

| Phase | 45 min | 60 min | आप क्या produce करते हैं |
|---|---|---|---|
| Requirements | 5 | 7 | Functional, non-functional, scale; interviewer के साथ confirm किए हुए |
| Estimates (सिर्फ़ अगर ज़रूरी हों) | 2 | 3 | Requests per second, storage, tokens और cost per request |
| API और data model | 5 | 7 | Main endpoints और entities |
| High-level design | 10 | 15 | Boxes और arrows, एक request को end to end trace करके |
| Deep dives (दो) | 15 | 20 | Bottlenecks, failure modes, trade-offs |
| Wrap-up | 3 | 5 | Risks, monitoring, आगे आप क्या बनाएँगे |

हर transition पर ज़ोर से check in करें: "I'm about 15 minutes in. I'd like to lock this high-level design and go deep on retrieval and evals. Does that work for you?"

LLM problems के लिए, आपके deep dives में आमतौर पर eval plan, guardrails, latency (time to first token, streaming), cost per request, और model या provider fail होने पर fallbacks होने चाहिए। पूरा method [system design framework](lesson:sd-framework) और [LLM products design करना](lesson:sd-llm-products) में है।

## Behavioral: दो minutes में STAR

| Part | Time | Content |
|---|---|---|
| Situation | 15–20 s | बस इतना context कि बात समझ आ जाए |
| Task | 10–15 s | आपकी ज़िम्मेदारी क्या थी |
| Action | 60–75 s | आपने जो दो या तीन चीज़ें कीं, क्रम से |
| Result | 15–20 s | अगर कोई number है तो वह, फिर सीख |

"We" नहीं, "I" बोलें। ज़्यादातर time Action पर लगाएँ। हमेशा किसी result या सीख पर खत्म करें। अपने [story bank](guide:behavioral) से 8–10 stories तैयार रखें, हर एक ऐसी जो दो या तीन अलग सवालों का जवाब दे सके।

:::interview[लगभग एक साल बाद क्यों छोड़ रहे हैं?]
यह जवाब interview में English में बोलना है:

"I joined Digital India Corporation for [your real reasons, e.g. better pay and the stability of a government-linked role], and the work has been good: [the validator and the RAG assistant]. Over the year I've realised I want [your real reason, e.g. to ship AI products to users at a product company's pace, alongside a larger AI engineering team]. That's what this role offers, which is why I'm here."

Brackets को सच्ची बातों से भरें। MeitY के बारे में positive रहें, "क्यों" पर एक या दो वाक्य बोलें, फिर role की तरफ़ मुड़ें।
:::

## Clarifying questions पूछना

Clarifying questions seniority का signal हैं, कमज़ोरी का नहीं। एक छोटा bank तैयार रखें (ये lines interview में English में ही बोलें):

- **Coding:** "What's the input size? Can values be negative or repeated? Should I optimise for time or memory? What should happen on invalid input?"
- **System design:** "Who are the users, and how many? What matters most: latency, cost or accuracy? Is it read-heavy or write-heavy? Any compliance rules on the data?"
- **LLM design:** "How do we know an answer is good? Is there a labelled set or human review? What's the target time to first token? Which models are we allowed to use?"
- **Behavioral:** "Would you like a work example or a side-project example?" इसे तभी use करें जब सवाल सच में open हो।
- **कोई भी round:** "Just to check I've understood, you're asking…"

## Pressure और follow-ups संभालना

Pushback तीन तरह का होता है। एक **depth probe** check करता है कि आपकी समझ और गहरी जाती है या नहीं। एक **stress test** check करता है कि आप शांत रहते हैं या नहीं। और कभी-कभी **आप बस गलत होते हैं**। हर बार जवाब का तरीका एक ही है: रुकें, फिर सटीक जवाब दें।

- **सटीक तरीके से मानें।** "That's fair, I overstated it. More precisely, it's X."
- **Numbers का अंदाज़ा न लगाएँ।** "I haven't measured that, so I won't guess. Here's how I'd measure it."
- **वजहों के साथ असहमत हों।** "I see it differently. My reasoning is X. If Y were true, I'd change my answer."
- **थोड़ा समय लें।** "Good question. Let me think for a few seconds."
- **Follow-up offer करें।** "I'd like to check that properly. Can I include it in my follow-up email?"

:::warning[Pressure में कभी कुछ गढ़ें नहीं]
Offer गँवाने का सबसे तेज़ तरीका है एक गढ़ा हुआ number। जब interviewer पूछे "how did you measure that?" और ईमानदार जवाब "roughly" या "we didn't" हो, तो वही बोलें और बताएँ कि आप इसे कैसे measure करेंगे। ऐसा जवाब भी अच्छा score कर सकता है। जो number अगले follow-up पर बिखर जाए, वह नहीं कर सकता।
:::

अगर कोई interviewer सच में rude है, तो विनम्र रहें और अच्छे से खत्म करें। यह भी team के बारे में एक जानकारी है।

## Remote interview setup

आपके ज़्यादातर interviews, और सारे remote-international वाले, video पर होंगे।

- **Camera** आँखों के level पर, चेहरे पर सामने से रोशनी (camera के पीछे खिड़की या lamp), सादा background।
- **Audio:** mic वाले wired earphones, या headset। Laptop speakers से echo होता है। एक दिन पहले असली platform (Zoom, Meet, Teams) पर test करें।
- **Internet:** router के पास बैठें या cable use करें। Phone hotspot तैयार रखें, और recruiter का email खुला रखें ताकि connection टूटे तो उन्हें message कर सकें।
- **Distractions:** Slack, email और messaging apps बंद करें, Do Not Disturb on करें, और laptop charging पर रखें।
- **Screen sharing:** पूरी screen नहीं, एक window share करें। Personal जानकारी वाले tabs बंद करें। Editor font को normal से बड़ा रखें।
- **Shared editors:** पूछें कि कौन सी language use करनी है और क्या आप code चला सकते हैं। Coding से पहले अपना plan comments में type करें। कहीं और से code paste न करें। कुछ look up करने से पहले बता दें: "Is it OK if I check the docs for the heapq signature?"
- **Notes:** keywords का एक page (intro outline, तीन stories, आपके सवाल) आमतौर पर ठीक है। उससे पढ़ें नहीं; camera की तरफ़ देखें।
- **Time zones:** invite में time zone confirm करें। March में US और Europe अलग-अलग तारीखों पर summer time में जाते हैं (2027 में, US 14 March को और EU 28 March को), और India में बदलाव नहीं होता, इसलिए offsets ठीक आपके interview वाले हफ़्तों में बदलते हैं।
- **कोई छिपे हुए AI helpers नहीं।** जब तक company उस round में AI को साफ़ तौर पर allow न करे, ऐसा कुछ use न करें जो सुनता हो या जवाब suggest करता हो। यह बेईमानी है, interviewers इसे ज़्यादा से ज़्यादा पकड़ रहे हैं, और इससे process वहीं खत्म हो जाता है।

## उनसे पूछने वाले सवाल

हर round में एक या दो पूछें, और कभी वह न पूछें जिसका जवाब careers page पर पहले से है। Pay और benefits recruiter के लिए बचाकर रखें। (ये सवाल interview में English में ही पूछें।)

| Interviewer | अच्छे सवाल |
|---|---|
| Hiring manager | "How do you evaluate LLM features before and after release?" · "What would make someone excellent in this role in the first six months?" · "What's the biggest technical risk on this year's roadmap?" |
| Engineer | "What does a normal week look like?" · "Who owns evals, and how does a prompt change get reviewed?" · "How does the team use AI coding tools?" |
| Recruiter | "What are the remaining rounds, and is there a policy on AI tools?" · "What range is budgeted for this role?" · "Would this be employment through an Indian entity, an employer of record, or a contract?" |
| Startup founder | "What do the next 18 months look like for funding and milestones?" · "What's the one thing the AI product must get right this year?" |
| Remote team | "How are working hours spread across time zones, and how much overlap do you expect?" · "How do decisions get made: written docs, meetings, or both?" |

## Interview के बाद

### 30 minutes के अंदर notes
याददाश्त जल्दी धुँधली होती है। जब तक बातें ताज़ा हैं, यह लिख लें, भले ही round अच्छा गया हो।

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
इसे उसी दिन भेजें, अगर interviewer का address नहीं है तो recruiter को। इसे लगभग 120 शब्दों से कम रखें। अगर आपने कुछ check करने का वादा किया था, तो वह बात यहीं पूरी करें। जिस सवाल पर आप लड़खड़ाए थे, उसका सटीक जवाब call के बाद point वापस जीतने के गिने-चुने तरीकों में से एक है।

```text
Subject: Thank you – [Role] interview

Hi [Name],

Thank you for the conversation today about [team or role]. I especially enjoyed [one specific topic, e.g. how your team evaluates extraction quality].

On [the question you said you'd check]: [two or three precise sentences].

I'm excited about [one specific reason]. Looking forward to hearing about next steps.

Best regards,
Yogesh
```

अगर उनकी बताई तारीख तक कुछ नहीं सुना, तो दो working days रुकें, फिर एक छोटा, विनम्र reminder भेजें।

## Rejection को plan में बदलें

Rejections normal हैं, strong candidates के लिए भी, और loops में काफ़ी noise होता है। हर एक को data की तरह लें।

1. **Feedback एक बार माँगें।** (यह line English में भेजें:) "Thank you for letting me know. If there's any feedback you can share on where I fell short, I'd really value it as I keep preparing." कई companies details share नहीं करेंगी। ज़ोर न डालें।
2. **अपने notes से हर अटकाव को classify करें**:
   - **Knowledge gap:** आपको concept नहीं पता था।
   - **Story gap:** आप अपना काम जानते थे लेकिन उसे decisions और numbers के साथ समझा नहीं पाए।
   - **Delivery gap:** बेमतलब लंबा बोलना, चुप्पी, या time खत्म हो जाना।
   - **Fit:** role को कुछ ऐसा चाहिए था जो आप नहीं करते। Note करें और आगे बढ़ें।
3. **हर gap को एक lesson और एक week से map करें**, और उसे अगले दो हफ़्तों में अपने normal hours के अंदर schedule करें।
4. **वही सवाल दोबारा चलाएँ** अगले Sunday mock में, जब तक जवाब पक्का न हो जाए।
5. **इसे log करें** अपने Sunday progress log में।

Celonis round पर यही process ऐसे लागू होता है:

| अटकाव | Gap type | Fix | कहाँ |
|---|---|---|---|
| Textbook वाला polymorphism | Story | आपके अपने code से एक असली example | [OOP और SOLID](lesson:oop-polymorphism-solid), [week 5](week:5) |
| "JWT… I don't know" | Knowledge, साथ में एक resume claim | OAuth 2.0 और OIDC सीखें; auth वाला bullet दोबारा लिखें | [OAuth और OIDC](lesson:auth-oauth-oidc), [week 4](week:4) |
| SQL joins | Knowledge, साथ में एक resume claim | Joins, और अपने खुद के schema पर 15 queries | [SQL joins](lesson:sql-joins), [week 2](week:2) |
| बिना numbers वाला RAG | Story | Flagship के measured results | [Flagship RAG](guide:flagship-rag), [evals in practice](lesson:evals-in-practice) |

## Checklists

### एक रात पहले
- [ ] Invite से time, time zone, link और interviewers के नाम confirm करें
- [ ] Job description दोबारा पढ़ें और वे पाँच keywords mark करें जिन्हें आप अपनी stories से जोड़ेंगे
- [ ] Company के recent launches या engineering posts पढ़ें और दो specific observations लिख लें
- [ ] Resume का वही exact version दोबारा पढ़ें जो आपने उन्हें भेजा था
- [ ] 60–90 second intro ज़ोर से, दो बार, timer के साथ rehearse करें
- [ ] एक दो-minute project deep-dive rehearse करें, यह भी कि हर number कहाँ से आता है
- [ ] उनसे पूछने के लिए तीन सवाल चुनें
- [ ] Camera, mic, headphones और interview link test करें
- [ ] Laptop और phone charge करें, और check करें कि hotspot चलता है
- [ ] Desk पर पानी, pen और कोरे काग़ज़ रखें
- [ ] तय कर लें कि क्या पहनेंगे
- [ ] एक fixed time पर पढ़ाई बंद करें और सात या उससे ज़्यादा घंटे सोएँ

### उसी दिन
- [ ] सिर्फ़ हल्का review: intro, top तीन stories, company notes। कोई नया topic नहीं।
- [ ] Coding round से पहले, एक आसान problem ज़ोर से बोलकर solve करके warm up करें
- [ ] 30 minutes पहले: Slack, email और messaging apps बंद करें; Do Not Disturb on करें
- [ ] 15 minutes पहले: link खोलें, audio और video check करें, और editor या whiteboard tool test करें
- [ ] Editor का font size बढ़ाएँ
- [ ] दो-तीन minutes पहले join करें
- [ ] Round के दौरान: पहले clarify करें, ज़ोर से सोचें, हर phase पर time check करें
- [ ] अपने तैयार सवालों में से एक या दो पूछें
- [ ] खत्म होने के 30 minutes के अंदर: template से notes लिखें
- [ ] उसी दिन: follow-up email भेजें
- [ ] अपने application tracker में stage, date और next step update करें

## खुद को जाँचें

:::question[अपना 60–90 second वाला "tell me about yourself" बोलिए।]
Present, proof, why this role, hand-off। "I'm an AI engineer with about four years of full-stack experience in Python and TypeScript, focused on production LLM systems." फिर current MeitY काम (validator, intent router वाला RAG assistant), फिर Tern: voice AI platform (80% कम manual screening effort) और Braintrust evals (58% → 93%)। इस company के लिए एक specific वजह से खत्म करें और उन्हें eval story की तरफ़ इशारा करें। सिर्फ़ सच्चे numbers, 90 seconds से कम में।
:::

:::question[Project deep-dive जवाब के छह steps क्या हैं?]
Context (company, users, scale), problem (क्या टूटा था और यह क्यों मायने रखता था), my role (मैंने क्या own किया बनाम दूसरों ने), decisions और trade-offs (दो या तीन "chose X over Y because Z"), numbers के साथ result (before और after, और कैसे measure किया), और मैं क्या बदलूँगा। लगभग ढाई minutes, फिर मैं रुकता हूँ और उन्हें drill करने देता हूँ।
:::

:::question[Coding round का minute 15 है और आप अटक गए हैं। क्या करेंगे?]
ज़ोर से बोल दूँगा कि मैं अटका हूँ और किस बात पर। Brute force पर वापस जाऊँगा और दोहराया जा रहा काम ढूँढूँगा। Pattern list चलाऊँगा (hash map, two pointers, sliding window, heap, BFS/DFS, DP)। एक छोटा example हाथ से try करूँगा। दो directions offer करके hint माँगूँगा। अगर लगभग minute 25 तक कुछ बेहतर नहीं मिलता, तो brute force साफ़-साफ़ code करके test करूँगा।
:::

:::question[45-minute system design round को time-box कैसे करते हैं?]
Requirements लगभग 5 minutes, estimates लगभग 2 (सिर्फ़ अगर ज़रूरी हों), API और data model लगभग 5, high-level design लगभग 10, दो deep dives लगभग 15, wrap-up लगभग 3। हर transition पर मैं ज़ोर से check in करता हूँ। LLM systems के लिए deep dives में evals, guardrails, latency, cost और fallbacks आते हैं।
:::

:::question[लगभग एक साल बाद क्यों छोड़ रहे हैं?]
मैंने क्यों join किया था, इस पर एक या दो सच्चे वाक्य (उदाहरण के लिए, बेहतर pay और government-linked role की stability), MeitY के काम के बारे में कुछ positive, फिर असली वजह कि मुझे इस तरह का role क्यों चाहिए (उदाहरण के लिए, बड़ी AI team के साथ product company की speed से AI products ship करना), और इस company से जुड़ाव। कोई शिकायत नहीं, और कोई गढ़ी हुई motivation नहीं।
:::

:::question[Interviewer कहता है, "That number sounds too good. How did you measure it?" आप कैसे जवाब देंगे?]
शांति से और सटीक: dataset (size, source, किसने label किया), metric और scorer, और before और after। अगर कोई हिस्सा rough था, तो वही बोलूँगा और समझाऊँगा कि अब मैं उसे ठीक से कैसे measure करूँगा। जिस number का source मैं न दे सकूँ, उसे कभी defend नहीं करूँगा; उसकी जगह सटीक तरीके से मान लूँगा।
:::

:::question[Interview के बाद follow-up email में क्या होता है?]
Thank-you, बातचीत से एक specific बात, किसी भी ऐसे सवाल का सटीक जवाब जिसे check करने का मैंने वादा किया था, और एक line कि मैं role को लेकर क्यों excited हूँ। उसी दिन, लगभग 120 शब्दों से कम, और अगर interviewer का address नहीं है तो recruiter को।
:::

:::question[Rejection को अपने plan में बदलाव में कैसे बदलते हैं?]
एक बार feedback माँगें, ज़ोर डाले बिना। अपने notes से हर अटकाव को knowledge, story, delivery या fit gap में classify करें। हर gap को एक lesson और week से map करें, उसे दो हफ़्तों के अंदर schedule करें, Sunday mock में वही सवाल दोबारा चलाएँ, और progress log में दर्ज करें।
:::
