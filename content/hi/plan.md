---
title: 16 हफ़्तों का plan
summary: AI Engineer interview की तैयारी — रोज़ 1–2 घंटे, 7 दिसंबर 2026 से 28 मार्च 2027 तक।
start: 2026-12-07
weeks: 16
source_hash: fc2e9cf75f3f
---

**लक्ष्य:** किसी भी company में AI Engineer (full-stack) interviews के लिए तैयार होना। Preference का order यह है: remote international, फिर international on-site, फिर Indian product companies, MNCs और AI startups।

**Budget:** full-time job के साथ रोज़ 1–2 घंटे, यानी हफ़्ते में लगभग 11 घंटे।

**Window:** 16 हफ़्ते, **सोम 7 दिसंबर 2026 → रवि 28 मार्च 2027**। कम priority वाली companies में [हफ़्ता 10](week:10) से apply करना शुरू करें, और top priority वाली companies में [हफ़्ता 14](week:14) से।

## Diagnosis: असल problem क्या है

1. **आपका output आपकी समझ से आगे निकल गया है।** आपने असली AI systems ship किए हैं, लेकिन ज़्यादातर code AI ने लिखा और आपने उसे बस सरसरी नज़र से देखा। Interview यह test करता है कि आपके दिमाग़ में क्या है।
2. **आपके resume में ऐसे claims हैं जिन्हें आप अभी defend नहीं कर सकते**, और उसके चार numbers असली नहीं थे। [Resume review](guide:resume-review) देखें। Celonis round शायद असल में इसी वजह से हाथ से गया: resume में लिखा था "PostgreSQL query optimisation" और "authentication/session handling", और फिर joins और auth protocol वाले सवालों का कोई जवाब नहीं निकला। एक claim गिरते ही interviewer बाकी सब पर भी भरोसा करना बंद कर देता है।
3. **Examples आपके पास पहले से हैं। बस आपने उन्हें concepts से जोड़ा नहीं है।** Polymorphism, OAuth/OIDC, JWT, evals, routing और guardrails, ये सब आपके अपने काम और repos में मौजूद हैं। [Project defense](guide:project-defense) में concept map देखें।
4. **आपका सबसे मज़बूत असली asset दबा पड़ा है:** evals की मदद से accuracy 58% → 93%, और साथ में Friday, Promitly और super-agent repos।

## पक्के नियम (इन पर कोई समझौता नहीं)

1. **Resume पर ऐसा कोई claim नहीं, जिसे आप 3 follow-up सवालों तक defend न कर सकें।** Defend नहीं कर सकते, तो उसे हटा दें या सीख लें।
2. **हर number का एक source होना चाहिए जिसे आप समझा सकें:** कौन-सा dataset, कैसे measure किया, और before और after क्या था। Source नहीं है, तो number हटेगा।
3. **Prep exercises में AI से code नहीं लिखवाना।** पहले खुद try करें। Claude को बाद में explain या review करने के लिए इस्तेमाल करें। सिर्फ़ एक exception है: हफ़्ता 10 का LangChain comparison build।
4. **काम पर "explain it back" rule follow करें:** AI का लिखा ऐसा कोई code merge न करें जिसे आप interview में defend न कर सकें। Log page पर रोज़ एक line लिखें: *"Chose X over Y because Z."* (यानी Y की जगह X चुना, क्योंकि Z)। यही lines आपका story bank बनेंगी।
5. **हर topic को बोलकर बताएँ।** हर topic के आख़िर में 2 मिनट का spoken explanation दें और उसे phone पर record करें। अगर बोल नहीं पा रहे, तो मतलब अभी वो topic आपको आता नहीं।
6. **हर रविवार weekly log भरें।** कोई हफ़्ता छूट जाए तो schedule आगे खिसका दें; हफ़्ता skip न करें।
7. **इसी site पर रहें।** जो कुछ चाहिए (theory, videos, flashcards, plan), सब यहीं है। बाहर जाने की एक ही वजह है: LeetCode problem solve करना, Python में।

## Weekly rhythm (~11 घंटे)

| कब | कितना समय | क्या |
|---|---|---|
| सोम–शुक्र | 30 मिनट | DSA: Python में 1–2 problems, बिना AI के। 25 मिनट खुद try करें, फिर यहीं solution video देखें, फिर अगले दिन उसे दोबारा solve करें |
| सोम–शुक्र | 60 मिनट | दिन का lesson: theory और video, notes, एक छोटी exercise, फिर 2 मिनट का spoken explanation |
| शनि | 2 घंटे | एक build session (hands-on, क्योंकि आप ऐसे ही सबसे अच्छा सीखते हैं) |
| रवि | 1–1.5 घंटे | हफ़्ते के topics पर Claude के साथ mock interview, फिर weekly log और flashcard review |

**हर हफ़्ते Claude के साथ कैसे काम करें:** बस बोलें *"start week N"*। हफ़्ते भर Claude आपसे सवाल पूछकर quiz करता है, और रविवार का mock चलाता है।

## Phases

| Phase | हफ़्ते | तारीख़ें | Focus |
|---|---|---|---|
| [0. सुधार](phase:0) | W1 | 7–13 दिसंबर | Resume को ईमानदार बनाना, GitHub साफ़ करना, अपने projects defend करना, काम पर measurement set up करना |
| [1. Fundamentals](phase:1) | W2–W5 | 14 दिसंबर – 10 जनवरी | SQL, databases, auth और web security, OOP और design patterns, language runtimes |
| [2. AI engineering](phase:2) | W6–W10 | 11 जनवरी – 14 फ़रवरी | LLM fundamentals, RAG गहराई से, evals, production concerns, agents; **flagship build** |
| [3. System design](phase:3) | W11–W14 | 15 फ़रवरी – 14 मार्च | General system design, फिर LLM products के लिए system design |
| [4. Interview mode](phase:4) | W15–W16 | 15–28 मार्च | पूरे mock interview loops, हर company के हिसाब से resume tailor करना, apply करना |
| पूरे समय | W1–W16 | – | DSA (रोज़ 30 मिनट), behavioral story bank, flashcard review |

**Holiday buffer:** 21 दिसंबर और 28 दिसंबर वाले हफ़्ते हल्के रह सकते हैं। अगर कोई हफ़्ता हाथ से निकल जाए, तो सब कुछ एक हफ़्ता आगे खिसका दें; 16 हफ़्तों का window 17 का हो जाएगा।

## एक typical AI Engineer interview loop क्या test करता है

| Round | वो क्या परखते हैं | कहाँ cover है |
|---|---|---|
| Recruiter या hiring-manager screen | आपके projects, ownership, resume पर लिखे numbers | [Phase 0](phase:0), [project defense](guide:project-defense) |
| Coding | Practical coding (APIs, parsing, async) और/या LeetCode mediums | DSA track, [Phase 1](phase:1) |
| Fundamentals | SQL, auth, OOP, HTTP, language runtimes | [Phase 1](phase:1) |
| AI/LLM depth | RAG, evals, latency और cost, agents, fine-tuning vs RAG | [Phase 2](phase:2) |
| System design | General और LLM systems, दोनों | [Phase 3](phase:3) |
| Behavioral | Ownership, failure, conflict, job छोड़ने की वजहें, आप AI tools कैसे इस्तेमाल करते हैं | [Behavioral guide](guide:behavioral) |
| Take-home (कुछ companies में) | एक छोटा RAG या agent app बनाना | [Flagship build](guide:flagship-rag) इसकी rehearsal है |
