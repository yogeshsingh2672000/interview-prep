---
title: Resume और GitHub review
summary: Resume और GitHub में कहीं भी भेजने से पहले लाइन-दर-लाइन क्या ठीक करना है।
source_hash: fd31f50133cc
---

Review किया गया: `Full_Stack_Engineer_Resume (2).pdf` (वही version जो Celonis को भेजा गया था) और github.com/yogeshsingh2672000 (सिर्फ़ public repos), 4 Dec 2026 को।

---

## 1. एक paragraph में फ़ैसला

आपका असली काम **जितना आपने दिखाया है, उससे कहीं ज़्यादा मज़बूत AI Engineer material है**:
- eval-driven तरीके से accuracy 58% से 93% तक पहुँचाई
- एक real-time voice AI platform
- MeitY में document AI और RAG का काम
- अच्छे public AI repos

लेकिन resume (a) एक generic full-stack developer की तरह position किया गया है, (b) ऐसे numbers से भरा है जो असली नहीं हैं, और (c) ऐसी skills से भरा है जिन्हें आप अभी defend नहीं कर सकते। सबसे पहले (b) ठीक करें। यही वो चीज़ है जो एक interview या offer को ख़त्म कर सकती है।

---

## 2. ईमानदारी वाली समस्या (इसी हफ़्ते ठीक करें)

| Resume पर claim | Status | Action |
|---|---|---|
| 60 min → 5 min screening (Tern) | Measured | **रखें।** पता होना चाहिए कि time किस हिसाब से measure हुआ: per candidate या per batch |
| 80% कम manual screening effort (Tern) | Measured | **रखें।** पता होना चाहिए कि इसे कैसे measure किया गया |
| 58% → 93% AI assessment accuracy (Tern) | Braintrust से measured | **रखें और इसी से शुरुआत करें।** यह आपकी सबसे अच्छी line है |
| +25% pipeline throughput (Tern) | Measure नहीं हुआ | **हटाएँ** |
| 98% anomaly detection accuracy (MeitY) | Spot-check से असली figure ~50%, और वो भी पक्का नहीं | **अभी हटाएँ।** ठीक से दोबारा measure करें (section 6 देखें) और जो असली number आए वही इस्तेमाल करें |
| 40% कम extracted-data loss (MeitY) | बनाया हुआ | **हटाएँ।** हो सके तो measure करें (section 6) |
| +30% onboarding activation (Conciselabs) | बनाया हुआ | **हटाएँ** |
| Storybook से 40% team productivity (Tern) | बनाया हुआ | **हटाएँ।** Interviewers इसे वैसे भी filler metric के रूप में पहचान लेते हैं |

**यह optional क्यों नहीं है:**
- **यह बेईमानी है।** मैं इन numbers को रखने में मदद नहीं करूँगा।
- **Practical risk आपकी सोच से ज़्यादा बड़ा है।** Interviewers पूछते हैं "98% आपने कैसे measure किया?" जब आप जवाब नहीं दे पाते, तो वो आपके **असली** numbers पर भी भरोसा करना बंद कर देते हैं, उस 58% → 93% पर भी जो आपको interviews जिता सकता है।
- एक AI engineering interviewer "anomaly detection में 98% accuracy" देखते ही precision और recall पूछेगा। अगर सिर्फ़ 2% documents anomalous हैं, तो एक detector जो कभी कुछ flag ही नहीं करता, वो भी 98% "accuracy" score कर सकता है। Anomaly detection के लिए सिर्फ़ accuracy बताने का मतलब है कि आपको evals समझ नहीं आते।

**आपके असली numbers काफ़ी हैं।** तीन measured results और MeitY का एक ठीक से किया गया measurement, ऐसे आठ numbers से बेहतर है जिन्हें आप समझा नहीं सकते।

---

## 3. Positioning: आप AI Engineer के लिए apply कर रहे हैं, तो साफ़ लिखें

अभी का headline: `FULL-STACK ENGINEER | REACT / NEXT.JS | NODE.JS / PYTHON | APIS & DATA`
अभी का profile इस पर ख़त्म होता है: *"third-party AI service integration"*। इसका मतलब निकलता है कि आपका AI काम बस किसी और की API call करना है, और इसे कहने का यह सबसे कमज़ोर तरीका है।

**Proposed headline:**
`AI ENGINEER | FULL-STACK | LLM APPLICATIONS · RAG · EVALS | PYTHON · TYPESCRIPT`

**Proposed profile (नीचे का हर claim measured data या आपके अपने repos से backed है):**
> AI engineer with 4 years of full-stack experience building production LLM systems: document extraction and RAG pipelines, a real-time voice AI interview platform, and evaluation workflows that raised AI assessment accuracy from 58% to 93%. Works end to end across Python and TypeScript, Next.js and Node.js, AWS serverless, and OpenAI, Gemini and Bedrock models.

---

## 4. Section-by-section rewrite

Markers: `[MEASURE: …]` का मतलब है कि इसे जोड़ने से पहले असली number लाएँ। `[CONFIRM: …]` का मतलब है कि fact check करें, और अगर confirm नहीं कर सकते तो वो हिस्सा हटा दें। जब तक हर marker resolve या delete न हो जाए, यह resume न भेजें।

### Selected impact (सिर्फ़ असली numbers)
- 58% → 93% AI assessment accuracy (Braintrust evals)
- 60 min → 5 min resume screening
- 80% कम manual screening effort
- (चौथी tile: जब तक MeitY से असली number न मिले, खाली छोड़ें)

> **ATS note:** 4-column वाली impact strip कुछ ATS systems में ठीक से parse नहीं होती। Designed PDF में इसे रखें, और ATS portals के लिए एक simple single-column version इस्तेमाल करें।

### Software Developer – AI | Digital India Corporation (deployed at MeitY, Government of India) | Mar 2026 – Present
> **Employer name:** background verification में employer of record check होता है, जो Digital India Corporation है। सिर्फ़ "MeitY" लिखने से mismatch हो सकता है। दोनों के नाम लिखें।

- Built an LLM-based validator that flags anomalies in DoPT Recruitment Rules documents `[MEASURE: precision and recall on a labelled set of ≥100 rules]`.
- Built a conversational RAG assistant with multi-turn context and an LLM intent router (greeting / harmful / question) that answers non-questions with static responses, keeping them out of the costly retrieval pipeline `[MEASURE: % of queries short-circuited and estimated cost saved]`.
- `[CONFIRM: time to first token, parallel LLM calls, guardrails, evals. You mentioned these to Celonis, but none are on the resume. Add only what you built and can explain, e.g. "Cut time-to-first-token from X s to Y s with streaming and parallel LLM calls."]`
- Improved OCR-based extraction across `[CONFIRM: formats]` for downstream AI validation `[MEASURE: field-level extraction accuracy on a labelled sample]`.

> आपने जो बनाया उसके लिए "Context-aware retrieval" ग़लत term है। आपने जो describe किया (पिछले questions को current question के साथ भेजना) वो **conversational memory** है। अगर retrieval से पहले आप follow-up को एक standalone query में rewrite करते हैं, तो वो **history-aware query rewriting** है। "Contextual retrieval" एक अलग और specific technique है: embedding से पहले हर chunk में document का context जोड़ना। सही term इस्तेमाल करें, वरना interviewer पकड़ लेगा।

### Software Engineer – Full Stack | Tern Group | Dec 2023 – Feb 2026
- Raised AI-generated assessment accuracy from 58% to 93% by building a Braintrust evaluation workflow, iterating on structured prompts, and adding output validation `[CONFIRM: eval set size and scorer type]`.
- Built a real-time AI voice interview platform (Next.js, Node.js, AWS Serverless, OpenAI, ElevenLabs, LiveKit) with automated reporting, reducing manual screening effort by 80%.
- Built a multi-step resume-processing workflow (ingestion, parsing, candidate scoring), cutting screening time from 60 to 5 minutes `[CONFIRM: per candidate or per batch]`.
- Built post-interview audio analysis combining Azure AI Language, OpenAI and Gemini into structured proficiency reports. Built a shared Storybook component library `[CONFIRM: how many components or apps used it]`.

### Software Development Engineer | Conciselabs | Oct 2022 – Sep 2023
- Built `[CONFIRM: your exact part]` of an LLM-powered natural-language-to-SQL feature that let non-technical users query structured data in plain English.
  > जब तक core आपने design नहीं किया, "Designed" को "Built" में बदलें। आपने मुझे बताया था कि core दूसरों ने बनाया था।
- Integrated Google Sign-In and session handling.
  > Phase 1 के week 4 के बाद इसे "Google Sign-In (OAuth 2.0 / OpenID Connect)" के रूप में rewrite करें। Protocol का नाम तभी लिखें जब आप उसे defend कर सकें।
- `[KEEP ONLY IF you can say what you changed: indexes? an N+1 fix? query rewrite?]` Optimised PostgreSQL queries to improve API response times.
- Built reusable React upload and search components with debouncing and throttling.

### Intern | LetsDressUp | Jan–Jun 2022
इसे एक line में रखें। आपके level पर इतना ठीक है।

### Projects: अभी के दोनों projects बदल दें
- **Theft detection:** इसे हटा दें। यह frames को एक LLM को भेजता है, कभी integrate नहीं हुआ, और "real-time camera monitoring with WhatsApp alerts" इसे बढ़ा-चढ़ाकर बताता है।
- **Relate:** अभी भी चल रहा है। Live होने पर वापस जोड़ें।

इनकी जगह अपने सबसे मज़बूत public repos डालें, **लेकिन तभी जब आप उनका code walk through कर सकें** (देखें [project defense](guide:project-defense)):
- **Friday:** एक real-time voice assistant: wake word → streaming speech-to-text (Deepgram) → Bedrock पर tool use के साथ multi-agent Claude → text-to-speech, और pgvector में long-term memory।
- **Promitly:** prompts को test और evaluate करने के लिए एक local-first platform: regression tests, structured-output contracts, cross-provider comparison (Bedrock, OpenAI, Anthropic, Google), CI के साथ।
- **Super Agent:** एक autonomous terminal agent, जिसमें Bedrock, OpenAI, Ollama और LM Studio के ऊपर एक ही provider abstraction है, साथ में browser control, memory और cost tracking।
- Week 10 से **eval numbers वाला flagship RAG-from-scratch project** जोड़ें। यह ऊपर वालों में से किसी एक की जगह ले सकता है।

### Skills: AI से शुरुआत करें, और जो defend नहीं कर सकते वो हटा दें
- **AI / LLM:** RAG, evaluation (Braintrust), prompt engineering, structured outputs, tool calling और agents, LangChain, OpenAI, Gemini, Claude / AWS Bedrock, Vercel AI SDK, pgvector, ElevenLabs, LiveKit, Deepgram
- **Languages:** Python, TypeScript, JavaScript, SQL *(SQL सिर्फ़ Phase 1 के बाद)*
- **Backend और data:** Node.js, REST APIs, PostgreSQL, MongoDB *(आप इसे अभी इस्तेमाल करते हैं और यह list में नहीं है)*, authentication (OAuth 2.0 / OIDC, JWT) *([week 4](week:4) के बाद)*
- **Frontend:** React, Next.js, Tailwind CSS, Storybook, Jest
- **Cloud और tools:** AWS (Lambda, S3, EC2, RDS), GCP, Vercel, Docker, GitHub Actions

Bootstrap **हटा दें** (आपके level पर इससे कुछ नहीं जुड़ता)। Redux और GraphQL भी हटा दें, जब तक आप हर एक पर 3 follow-up questions का जवाब न दे सकें।

### Contact line
URLs पूरे लिखें (`github.com/yogeshsingh2672000`, `linkedin.com/in/…`)। कई ATS systems hyperlinks हटा देते हैं, तो "LinkedIn | GitHub" बिना link के सिर्फ़ plain text रह जाता है।
File का नाम बदलकर `Yogesh_Kumar_AI_Engineer.pdf` करें। अभी का नाम ("Full_Stack_Engineer_Resume (2).pdf") recruiters को दिखता है।

---

## 5. Tailoring rules (master resume → company version)
1. **Master ईमानदार रहता है**। Tailoring में सिर्फ़ bullets का order और keywords बदलते हैं, facts कभी नहीं।
2. Job description से 5–8 keywords profile और skills में copy करें, **सिर्फ़ तभी जब वो सच हों**।
3. हर role में सबसे relevant bullet को सबसे ऊपर ले आएँ।
4. एक designed PDF (इंसानों के लिए) और एक simple single-column version (ATS portals के लिए) रखें।

---

## 6. काम पर करने वाले measurements (W1–W6)

हर एक को ठीक से कैसे करें: [अपने काम को ईमानदारी से measure करना](lesson:honest-metrics)।
आप अभी भी MeitY में काम करते हैं, तो बनाए हुए numbers को असली numbers में बदल सकते हैं। यह eval की भी बहुत अच्छी practice है।

| Measure | कैसे | आपको क्या मिलता है |
|---|---|---|
| DoPT validator quality | 100–200 rules को हाथ से label करें (anomaly है या नहीं, और किस type की)। Validator चलाएँ। सिर्फ़ accuracy नहीं, **precision, recall और F1** निकालें | एक defensible number और एक मज़बूत eval story |
| Intent router impact | 2 हफ़्ते तक हर query की class log करें। जितने % pipeline skip करते हैं, उसे per pipeline call cost से multiply करके report करें | Cost-saving का number |
| Router accuracy | 100 असली queries को हाथ से label करें और router से compare करें | "अगर यह किसी असली question को misclassify कर दे तो?" का जवाब |
| OCR extraction quality | 30–50 documents लें और key fields हाथ से check करें। Field-level accuracy निकालें, और अगर कुछ बदलते हैं तो पहले और बाद में | बनाए हुए 40% की जगह लेता है |
| Time to first token | Request से first token तक का time log करें, किसी भी change से पहले और बाद में | Latency का number |

---

## 7. GitHub review

**क्या अच्छा है (आपके resume से बेहतर):** Friday, Promitly, super-agent और self-learning-agent असली AI engineering काम हैं: multi-agent systems, voice, pgvector memory, eval tooling, multiple providers। ये recent हैं और active हैं।

**Risk:** ये AI-generated लगते हैं (emoji bullet lists, "Why Developers Click Star")। Interviewers इन्हें **ज़रूर** खोलेंगे और पूछेंगे "आपने इसे ऐसे design क्यों किया?" Resume वाला rule यहाँ भी लागू होता है: सिर्फ़ वही pin करें जिसे आप walk through कर सकें।

**Cleanup checklist (W1):**
- [ ] **Leaked Claude Code source का fork delete करें या private करें** (`claude-code-source-code-leak`)। आपकी profile पर leaked proprietary code कहीं भी red flag है, और AI companies में तो ख़ासकर।
- [ ] **Cluely-style "interview copilot" fork delete करें या private करें** (`natively-cluely-ai-assistant`)। Interview देते समय आपकी profile पर interview-cheating tool बिल्कुल ग़लत message देता है।
- [ ] 2022–23 के tutorial repos (inotebook, news-monkey, calculator, todo-*, quiz-master, my-app, learning_node वग़ैरह) और जिन forks में आप contribute नहीं करते, उन्हें private या archive करें। आपके लगभग 100 public repos हैं; recruiters लगभग 6 देखते हैं।
- [ ] **4–6 repos pin करें:** Friday, Promitly, super-agent, self-learning-agent, और बाद में flagship RAG project।
- [ ] `rag-chatbot` में README जोड़ें, या उसे hide करें।
- [ ] अपना bio update करें। अभी यह "SWE | Typescript, Next, React, Node, PostgreSQL" है। इसे कुछ ऐसा करें: "AI Engineer · LLM apps, RAG, evals, agents · Python/TypeScript"।
- [ ] हर pinned README की शुरुआत **यह क्या करता है, एक architecture diagram, इसे कैसे चलाएँ, और design decisions और trade-offs** से होनी चाहिए, और आपकी अपनी लिखी हुई, ताकि वो आपकी आवाज़ में लगे।
