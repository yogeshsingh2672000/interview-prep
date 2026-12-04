---
title: AI Engineer interview loops कैसे काम करते हैं
summary: जानिए कि 2026 के AI Engineer loop का हर round क्या grade करता है, एक टूटा हुआ claim पूरे interview को क्यों डुबो सकता है, और उन questions को कैसे handle करें जिनका जवाब आपको नहीं पता या जो AI-assisted काम के बारे में हों।
week: 1
order: 2
minutes: 30
tags: [interviews, strategy, communication]
source_hash: 5b58e02a0dbb
---

Interview loop कई conversations का एक set है, और हर conversation एक अलग सवाल के लिए सबूत इकट्ठा करती है। एक बार आपको पता चल जाए कि हर round के पीछे सवाल क्या है, तो आप trivia रटने की जगह सबूत तैयार कर सकते हैं। यह lesson rounds का नक्शा बनाता है, फिर Celonis round के ज़रिए वो आदतें दिखाता है जो नतीजा बदल देती हैं।

## Loop एक नज़र में

2026 में ज़्यादातर AI Engineer loops का shape ऐसा होता है। Companies के बीच order बदलता है (आपका Celonis interview एक hiring-manager round था जो referral से आया था), लेकिन हिस्से जाने-पहचाने होते हैं।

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

"Technical rounds" का मतलब आमतौर पर इनमें से दो से चार होता है: coding (DSA या practical), fundamentals, AI/LLM depth और system design। एक typical loop दो से छह हफ़्तों में चार से सात conversations का होता है। बड़ी companies अक्सर धीमी होती हैं। Startups एक हफ़्ते में ख़त्म कर सकते हैं।

:::tip[नक्शा माँग लें]
Recruiters लगभग हमेशा बता देते हैं कि rounds कौन से हैं, हर एक कितना लंबा है, और कौन सी languages या tools allowed हैं। पहली call पर ही पूछ लें: "Could you walk me through the remaining rounds, and is there a policy on AI coding tools?" असली loop की तैयारी करना हर संभव loop की तैयारी करने से बेहतर है।
:::

## हर round क्या grade करता है

| Round | Length | असल में वो क्या grade कर रहे हैं | Fail होने का आम तरीका | यह plan इसे कहाँ cover करता है |
|---|---|---|---|---|
| Recruiter screen | 20–30 min | Fit, motivation, logistics (notice, location, pay), साफ़ communication | भटकता हुआ intro; छोड़ने की vague वजह; कम number बता देना | [Playbook](lesson:interview-day-playbook), [applying](lesson:tailoring-and-applying) |
| Hiring manager / project deep-dive | 45–60 min | Ownership, depth, decisions, numbers, ईमानदारी | Textbook answers; "हम" ही "हम", "मैं" कहीं नहीं; बिना source के numbers | [Project defense](guide:project-defense) |
| Coding: DSA | 45–60 min | Problem solving, communication, clean code, testing | चुपचाप coding करना; clarify करने से पहले coding शुरू करना | [DSA method](guide:dsa-method) |
| Coding: practical | 60–90 min | कुछ असली बनाना: एक endpoint, एक parser, async calls, किसी अनजान codebase को debug करना | Over-engineering; code कभी चलाकर न देखना | [Week 5](week:5), flagship |
| Fundamentals | 30–60 min | SQL, auth, HTTP, OOP और runtimes, first principles से समझाए गए | बिना example के definitions | [SQL joins](lesson:sql-joins), [auth](lesson:auth-sessions-jwt), [OOP](lesson:oop-polymorphism-solid) |
| AI/LLM depth | 45–60 min | RAG, evals, latency और cost, failure modes, judgment | सही लेकिन high-level, बिना numbers के | [Retrieval quality](lesson:rag-retrieval-quality), [evals in practice](lesson:evals-in-practice), [production](lesson:llm-production) |
| System design (general और LLM) | 45–60 min | Structure, trade-offs, scale; LLM systems के लिए evals, guardrails और cost भी | Requirements skip करना; कोई eval plan नहीं | [SD framework](lesson:sd-framework), [RAG at scale](lesson:sd-llm-rag-at-scale) |
| Behavioral | 30–45 min | Ownership, conflict, failure, सीखना, छोड़ने की वजहें, AI-tool का इस्तेमाल | कोई नतीजा नहीं; दूसरों पर दोष; पूरे समय "हम" | [Behavioral](guide:behavioral) |
| Take-home | 2–8 h, कभी-कभी एक paid trial day | Scoping, code quality, README, tests, evals | ज़रूरत से ज़्यादा बनाना; decisions समझाने वाला कोई README नहीं | [Flagship RAG](guide:flagship-rag) |

कुछ rounds पर और detail चाहिए, क्योंकि AI Engineers के लिए वो अलग दिखते हैं।

### Coding: DSA vs practical
DSA rounds LeetCode-style problems होते हैं, आमतौर पर mediums, जो big tech और कई Indian product companies में आम हैं। Practical rounds में आपसे कुछ ऐसा बनवाया जाता है जो असली काम जैसा हो: एक endpoint जो retries के साथ LLM call करे, messy JSON के लिए एक parser, या किसी अनजान repo में bug ढूँढना। Product companies और AI startups इसी तरफ़ झुकते हैं। Daily DSA पहले वाले को cover करता है; आपके Saturday builds दूसरे वाले को।

### AI/LLM depth
यही round एक AI Engineer को उस full-stack engineer से अलग करता है जिसने बस एक LLM API call की है। ऐसे follow-ups की उम्मीद रखें:
- "आपने chunk size कैसे चुना? क्या-क्या compare किया?"
- "आपको कैसे पता कि नया version बेहतर है? किस dataset पर?"
- "आपकी per query cost कितनी है, और time to first token कितना है?"
- "जब retrieval कुछ भी relevant नहीं लौटाता तब क्या होता है?"

हर सवाल एक number या एक method चाहता है। "हमने hybrid search और reranking इस्तेमाल की, जिससे quality बेहतर हुई" पर आपको एक विनम्र सिर हिलाना और low score मिलता है।

### System design, LLM design समेत
एक classic problem (URL shortener, notification system) या एक LLM वाली (लाखों documents पर RAG, एक extraction pipeline) की उम्मीद रखें। LLM versions में eval plan, guardrails, model routing, streaming latency और per request cost भी जुड़ जाते हैं।

### Take-homes और work trials
Startups और remote-first companies अक्सर एक coding round की जगह take-home ("इन documents पर एक छोटी RAG app बनाइए") या एक paid trial day रखती हैं। वो volume से ज़्यादा judgment grade करते हैं: आपने क्या *नहीं* बनाने का फ़ैसला किया, उसे कैसे test किया, और क्या आपका README numbers के साथ trade-offs समझाता है।

### Interviews के अंदर AI tools
कुछ companies अब ऐसे rounds चलाती हैं जिनमें आपसे AI assistant इस्तेमाल करने की उम्मीद होती है, और grade किया जाता है कि आप उसे कैसे direct और verify करते हैं। बाकी इसे मना करती हैं। पूछ लें, फिर rule को ठीक वैसे ही follow करें। No-AI round में छिपा हुआ tool एक integrity problem है, shortcut नहीं।

## Company type के हिसाब से loops कैसे अलग होते हैं

ये typical patterns हैं, rules नहीं। एक ही type की दो companies बहुत अलग loops चला सकती हैं, तो हमेशा recruiter से confirm करें।

| Company type | Typical shape | सबसे ज़्यादा वज़न किसका | किस पर नज़र रखें |
|---|---|---|---|
| Big tech | Online assessment या phone screen, फिर 4–6 rounds: 2–3 coding, 1 system design, 1 behavioral, कभी-कभी एक AI/ML domain round; फिर एक committee या leveling step | DSA और structured behavioral answers | धीमा (अक्सर 4–10 हफ़्ते); आपको जो level मिलता है वही आपका pay band तय करता है |
| Product companies (mid-size और late-stage, जैसे Celonis) | Recruiter, शुरुआत में ही hiring-manager deep-dive, practical या live coding, system design, team fit | आपके अपने projects पर depth; आपके resume से उठाए गए fundamentals | Resume की हर line एक संभावित सवाल है |
| AI startups | Founder या CTO call, take-home या paid trial, एक गहरी technical conversation | Shipping speed, LLM judgment, evals, product sense | तेज़; AI tools के साथ live build करवा सकते हैं; runway के बारे में पूछें |
| Remote-international companies | Recruiter, async take-home या pair programming, design, values; कभी-कभी एक written exercise | Written communication, self-management, time-zone overlap | India के candidates के लिए अक्सर contractor या EOR hiring; "remote" कुछ ही countries तक सीमित हो सकता है |
| Indian product companies और MNCs | Timed online DSA test, 2–3 technical rounds, एक managerial round, एक HR round | DSA, fundamentals, एक project discussion | HR round में notice period और current-CTC वाले सवाल |

यह video ML Engineer loops के बारे में है, जो इसका करीबी रिश्तेदार है। Structure वही है। AI Engineer roles में model-training की depth की जगह application की depth आती है: RAG, evals और product।

::video{id="s-MaQ6S9_DA" title="ML Engineer Interviews Explained (in 5 Minutes) — Aced (formerly Exponent)"}

## Project deep-dive में hiring manager असल में क्या test कर रहा है

"Walk me through a project" सुनने में friendly लगता है। असल में यह सबसे ज़्यादा signal वाला round है, क्योंकि hiring manager किसी ऐसी चीज़ में जितना चाहे उतना गहरा जा सकता है जो सिर्फ़ आप जानते हैं।

वो चार चीज़ें test कर रहे होते हैं।

| Signal | वो क्या पूछते हैं | मज़बूत जवाब कैसा लगता है | कमज़ोर जवाब कैसा लगता है |
|---|---|---|---|
| Ownership | "आपने ठीक-ठीक क्या बनाया?" | "Router और eval set मैंने बनाया। Ingestion एक colleague के पास था।" | "हमने एक RAG system बनाया।" |
| Depth | "यह अंदर से कैसे काम करता है?" | तीन levels नीचे जाता है: क्या, कैसे, और यह ऐसे क्यों काम करता है | पहला जवाब ही दूसरे शब्दों में दोहराता है |
| Decisions और numbers | "वो क्यों, alternative क्यों नहीं? आपको कैसे पता चला कि यह काम किया?" | "हमने 200 labelled questions पर X और Y compare किए। Y recall@5 पर जीता, 0.71 vs 0.58।" | "यह बहुत बेहतर काम किया।" |
| ईमानदारी | "यह number कहाँ से आया?" | Method और उसकी limits को लेकर precise | Vague, defensive, या ऐसा number जो सवालों के साथ बदलता रहे |

(0.71 vs 0.58 वाले figures सिर्फ़ उदाहरण हैं, आपके नहीं।)

उनकी technique एक **follow-up ladder** है। वो आपके resume की एक line उठाते हैं और ऊपर चढ़ते जाते हैं: आपने क्या बनाया → यह कैसे काम करता है → यह design क्यों → आपने और क्या सोचा था → आपने इसे कैसे measure किया → आप क्या बदलेंगे। तीसरी या चौथी सीढ़ी तक रटे हुए जवाब ख़त्म हो जाते हैं और सिर्फ़ असली समझ बचती है।

यह mock एक backend project पर एक लंबा, realistic deep-dive है, जिसके बाद ownership signals पर एक debrief है। यह project overview से शुरू होता है।

::video{id="c3TE7h9gA4g" title="Senior FAANG Engineer Behavioral Mock Interview | With Analysis — Aced (formerly Exponent)" start="195"}

## Case study: Celonis round

यह दोष देने के बारे में नहीं है। आपने असली AI systems ship किए हैं, और फिर भी round ख़राब गया। ठीक-ठीक समझना कि क्यों, यही इससे निकलने वाली सबसे काम की चीज़ है।

यह रहा कि क्या हुआ, और हर जवाब से interviewer ने सबसे ज़्यादा संभावना से क्या निष्कर्ष निकाला।

| सवाल | आपने क्या कहा | Interviewer ने शायद क्या निष्कर्ष निकाला |
|---|---|---|
| Polymorphism | सही textbook definition, आपके अपने code से कोई example नहीं | "Term जानता है। पक्का नहीं कि इसे जान-बूझकर इस्तेमाल किया है।" |
| Auth protocol | "JWT… I don't know." | Resume में "authentication/session handling" लिखा है, और JWT एक token format है, protocol नहीं। **पहला claim टूटा।** |
| SQL joins | समझा नहीं पाए | Resume में "PostgreSQL query optimisation" लिखा है। जिन queries को आप समझा नहीं सकते, उन्हें optimise नहीं कर सकते। **दूसरा claim टूटा।** |
| आपका RAG काम | सही लेकिन high-level, कोई numbers नहीं | उनका सबसे मज़बूत area किसी blog post के summary जैसा लगा। |

इनमें से हर जवाब अकेले में संभल सकता था। बहुत से लोग एक कमज़ोर जवाब के बाद भी hire होते हैं। नुकसान **pattern** से हुआ।

Interviewer आपके resume से बनी एक धारणा के साथ शुरू करता है, और हर जवाब उसे update करता है। जब एक claim टूटता है, तो वो चुपचाप बाकी claims को कम आँकने लगते हैं। जब दो टूटते हैं, तो वो सब कुछ कम आँकते हैं, उन claims को भी जो पूरी तरह सच हैं। जब तक आप RAG पर पहुँचे, एक ऐसे जवाब को, जो वरना ठीक-ठाक होता, भरोसा वापस जीतने के लिए numbers के साथ excellent होना ज़रूरी था।

इसीलिए plan का पहला rule है "कोई ऐसा claim नहीं जिसे आप तीन follow-ups तक defend न कर सकें"। आपका resume उन सब चीज़ों की list नहीं है जिन्हें आपने छुआ है। यह उन सब चीज़ों की list है जिनमें आप interviewer को गहराई तक खोदने का न्योता दे रहे हैं।

:::yourwork[Celonis के हर जवाब को एक fix में बदलें]
- **Polymorphism:** अपने code में असली example ढूँढें (super-agent का provider interface, या Tern का audio analysis अगर वो सच में ऐसे काम करता था), [project defense](guide:project-defense) के Part A और [OOP और SOLID](lesson:oop-polymorphism-solid) की मदद से।
- **Auth protocol:** [week 4](week:4) में OAuth 2.0 और OpenID Connect ठीक से सीखें, [sessions और JWT](lesson:auth-sessions-jwt) और [OAuth और OIDC](lesson:auth-oauth-oidc) के साथ। तब तक resume में सिर्फ़ वही लिखा हो जो आप defend कर सकें।
- **SQL joins:** [week 2](week:2) और [SQL joins](lesson:sql-joins)। "Query optimisation" हटा दें, जब तक आप यह न बता सकें कि आपने क्या बदला और उससे क्या हुआ।
- **Numbers के साथ RAG:** [flagship RAG project](guide:flagship-rag) और [evals in practice](lesson:evals-in-practice) आपको measured numbers देते हैं जो आपके अपने हैं।
- यह rejection आपके [behavioral bank](guide:behavioral) में story #5 है। 16 हफ़्तों के बाद यह एक मज़बूत "failure और मैंने क्या सीखा" जवाब बन जाता है।
:::

## "5 whys" drill

यह follow-up ladder है, जिसे interviewer से पहले आप खुद पर चलाते हैं।

1. Resume का एक bullet चुनें।
2. अपने जवाब के बारे में लगातार पाँच बार "क्यों?" या "कैसे?" पूछें।
3. हर जवाब अपने शब्दों में लिखें। कोई AI नहीं, कोई notes नहीं।
4. जहाँ आप अटकते हैं, उसे mark करें।

आप जहाँ अटकते हैं, वो बताता है कि आगे क्या करना है। या तो **उसे सीखें** (concept की कमी), **उसे measure करें** (number की कमी), या **bullet को दोबारा लिखें** (claim आपके किए काम से बड़ा है)। अगर आप तीसरे why से पहले अटक जाते हैं, तो वो bullet भेजने के लिए तैयार नहीं है।

:::example[MeitY intent router पर 5 whys]
Brackets वाले हिस्से आपको भरने हैं। उनका अंदाज़ा न लगाएँ; उन्हें पता करें।

1. **आपने intent router क्यों जोड़ा?** Greetings और harmful queries का जवाब static responses से देने के लिए, ताकि वो कभी retrieval pipeline तक न पहुँचें।
2. **यह क्यों मायने रखता है?** हर pipeline call की cost [N LLM calls और लगभग X seconds] है। Static reply लगभग free और तुरंत होता है।
3. **Rules या किसी छोटे model की जगह LLM classifier क्यों?** [आपकी असली वजह, जैसे mixed Hindi-English input जिसे keyword rules पकड़ नहीं पाते थे।]
4. **आपको कैसे पता कि यह सही route करता है?** [MEASURE: 100 असली queries हाथ से label करें और compare करें। Accuracy report करें और, उससे भी ज़रूरी, यह कि इसने कितने असली questions को "greeting" में भेज दिया।]
5. **जब कोई असली question misroute होता है तब क्या होता है?** [असली fallback, या ईमानदार version: "आज कोई fallback नहीं है। मैं एक confidence threshold जोड़ूँगा और जिस पर भी शक हो उसे full pipeline में भेजूँगा।"]
:::

यही drill अपने सबसे अच्छे bullet, Tern के 58% → 93%, पर चलाएँ। Interviewer जो ladder चढ़ेगा वो कुछ ऐसी दिखती है:
- ठीक-ठीक किस चीज़ का assessment हो रहा था, और यहाँ "accuracy" का मतलब क्या है?
- Eval set में कितने examples थे, और उन्हें किसने label किया?
- किस एक change से सबसे बड़ा jump आया, और उसने मदद क्यों की?
- आपको कैसे पता कि आपने prompts को eval set पर overfit नहीं किया?
- Release के एक महीने बाद आप regression कैसे पकड़ेंगे?

:::tip[सिर्फ़ लिखें नहीं, बोलें]
हर जवाब 30–45 seconds में बोलकर बताएँ और record करें। लिखे हुए जवाब हिचक को छिपा लेते हैं। बोले गए जवाब उसे सामने ला देते हैं, और मकसद यही है।
:::

## "मुझे नहीं पता" अच्छे से कैसे कहें

आपके सामने ऐसे सवाल आएँगे जिनका जवाब आप नहीं दे सकते। सबके सामने आते हैं। Grade इस पर होता है कि उसके बाद क्या होता है।

सिर्फ़ "मुझे नहीं पता" बात वहीं ख़त्म कर देता है और interviewer को score करने के लिए कुछ नहीं देता। Bluff करना और बुरा है: experienced interviewers पकड़ लेते हैं, और ठीक वहीं खोदते हैं।

तीन हिस्से इस्तेमाल करें, लगभग 30–60 seconds में:

1. **मैं क्या जानता हूँ।** पास की किसी ऐसी चीज़ से शुरुआत करें जिस पर आप पक्के हैं।
2. **मैं इसके बारे में कैसे सोचूँगा।** बोलकर सोचें और अपनी assumptions बताएँ।
3. **मैं कैसे पता करूँगा।** एक ठोस तरीका: docs, code, एक experiment, एक measurement।

:::example[1. "Google Sign-In के लिए आपने कौन सा auth protocol इस्तेमाल किया?"]
**Celonis में क्या हुआ:** "JWT… I don't know."

**इससे नुकसान क्यों हुआ:** JWT एक token format है, protocol नहीं, और जवाब वहीं रुक गया।

**बेहतर, और ईमानदार भी, भले ही आपने उसका सिर्फ़ एक हिस्सा बनाया हो:**
"Sign in with Google, OpenID Connect पर बना है, जो OAuth 2.0 के ऊपर एक identity layer है। मेरा हिस्सा था [जो आपने सच में बनाया, जैसे frontend integration और login के बाद की session handling]। मुझे यह पक्का नहीं पता कि हमारा backend authorization-code flow इस्तेमाल करता था या browser से post किया गया ID token accept करता था। मैं check करूँगा कि backend ने Google के token endpoint पर कोई code exchange किया था या नहीं; अगर किया था, तो वो code flow है। दोनों ही तरह, ID token एक JWT होता है, और session बनाने से पहले backend को उसका signature Google की public keys से verify करना होता है और audience, issuer और expiry check करने होते हैं।"

[Week 4](week:4) के बाद आपको details पता होंगी और आप असली code check कर चुके होंगे, तो आपको बीच वाले अनिश्चित हिस्से की ज़रूरत नहीं पड़ेगी।
:::

:::example[2. "HNSW index neighbours कैसे ढूँढता है, और ef_search क्या करता है?"]
"मैंने HNSW को गहराई से tune नहीं किया है, लेकिन जो जानता हूँ वो यह है। यह एक approximate nearest-neighbour index है, जिसे pgvector और कई vector databases इस्तेमाल करते हैं, और यह full scan से कहीं तेज़ search के बदले थोड़ा recall छोड़ता है। जितना मैं समझता हूँ, यह एक layered graph है: लंबी छलांगों के लिए sparse ऊपरी layers, और local search के लिए एक dense निचली layer। मेरे ख़याल से ef_search यह control करता है कि search कितने candidates को साथ लेकर चलता है, तो इसे बढ़ाने से recall बेहतर होता है और latency बढ़ती है। पक्का करने के लिए मैं pgvector docs check करूँगा, फिर अपने data पर कुछ ef_search values पर exact search के मुकाबले recall@10 measure करूँगा, और वो point चुनूँगा जहाँ recall में ज़्यादा सुधार होना बंद हो जाए।"
:::

:::example[3. "आपके voice platform पर per-turn latency कितनी थी?"]
"उस समय मैंने per-turn latency percentiles measure नहीं किए थे, और यह एक असली कमी है। जो मैं जानता हूँ वो हर turn का रास्ता है: speech-to-text, फिर LLM, फिर ElevenLabs text-to-speech, सब LiveKit के ऊपर, और [जहाँ आपको सच में delays दिखे]। अगर मैं इसे अब measure करता, तो हर hop पर timestamp लगाता, एक हफ़्ते तक हर stage का p50 और p95 log करता, और सबसे बड़े stage पर पहले काम करता। Voice के लिए आमतौर पर पहली जीत होती है LLM के output को पूरे response का इंतज़ार किए बिना text-to-speech में stream करना।"
:::

बदलने वाले phrases:

| इसकी जगह | यह कहें |
|---|---|
| "मुझे नहीं पता।" | "मैंने इसके साथ सीधे काम नहीं किया है। मैं इसके बारे में ऐसे सोचूँगा…" |
| "हमने वो किया।" | "मेरा हिस्सा था…" |
| "यह बहुत बेहतर हुआ।" | "[dataset] पर यह X से Y हुआ, [method] से measure किया गया।" |
| "Sorry, मैं इसमें कमज़ोर हूँ।" | "मुझे एक पल बोलकर सोचने दीजिए।" |
| एक confident अंदाज़ा | "इसे fact के रूप में कहने से पहले मैं check करना चाहूँगा। मेरा best guess X है, क्योंकि Y।" |

:::warning[यह formula कोई भेष नहीं है]
तीन हिस्सों वाला जवाब उन चीज़ों के लिए काम करता है जो आपके experience से बाहर हैं। यह आपके अपने resume के claims के लिए काम नहीं करता। अगर आप किसी ऐसी चीज़ को नहीं समझा सकते जिसे आपने list किया है, तो कोई भी phrasing उसे नहीं बचाएगी। Resume ठीक करें।
:::

## AI-assisted काम के बारे में बात करना

2026 में ज़्यादातर engineers AI coding tools इस्तेमाल करते हैं, और interviewers यह जानते हैं। वो यह test कर रहे होते हैं कि जो ship हुआ उसे आप समझते हैं या नहीं, फ़ैसले आपने लिए या नहीं, और AI के ग़लत होने पर आप उसे पकड़ सकते हैं या नहीं।

इसे ग़लत करने के दो तरीके:
- **इसे छिपाना।** आप ऐसा जताते हैं कि सब कुछ आपने हाथ से लिखा, फिर पूछे जाने पर किसी module को समझा नहीं पाते। यह फिर से Celonis वाला pattern है।
- **इसे ज़रूरत से ज़्यादा credit देना।** "ज़्यादातर Claude ने बनाया" interviewer को बताता है कि आप बस दर्शक थे।

ईमानदार बीच का रास्ता ही सबसे मज़बूत जवाब भी है।

:::interview[आप AI coding tools कैसे इस्तेमाल करते हैं?]
"मैं Claude Code बहुत इस्तेमाल करता हूँ, ज़्यादातर scaffolding, boilerplate और first drafts के लिए। जो हिस्से मायने रखते हैं वो मैं अपने पास रखता हूँ: design, interfaces और data model, और वो evals जो बताते हैं कि यह काम करता है या नहीं। मैं हर diff review करता हूँ, और ऐसा कुछ भी merge नहीं करता जिसे मैं code review में समझा न सकूँ। जैसे, [एक असली case: AI ने X suggest किया, और मैंने उसे Y में बदला क्योंकि Z]। AI ने code लिखना सस्ता कर दिया, तो bottleneck code को judge करने पर आ गया, और मैं अपना समय वहीं लगाता हूँ।"
:::

:::yourwork[सबूत अभी से बनाएँ]
"Explain it back" rule (plan rule 4) ही उस जवाब को सच बनाता है। रोज़ एक line, "X की जगह Y चुना क्योंकि Z", week 10 तक आपको 40 या उससे ज़्यादा असली examples देती है। Interviews के लिए सबसे अच्छे तीन चुनें। Friday, Promitly और super-agent के लिए ठीक-ठीक बताने को तैयार रहें कि आपने क्या design किया, AI ने क्या draft किया, और review के बाद आपने एक चीज़ क्या बदली।
:::

## बोलकर सोचना

Interviewer सिर्फ़ वही grade कर सकता है जो वो सुनता है। दस मिनट की चुप्पी उन्हें score करने के लिए कुछ नहीं देती, भले ही आख़िर में आप सही जवाब तक पहुँच जाएँ।

इसे अच्छे से कैसे करें:
- **Keystrokes नहीं, intent बताएँ।** "मैं value से index तक का एक hash map रखूँगा ताकि हर lookup O(1) हो" काम का है। "अब मैं एक for loop लिख रहा हूँ" नहीं।
- **Assumptions को सवालों में बदलें।** "मैं मान रहा हूँ कि input memory में fit हो जाता है। क्या यह ठीक है?"
- **Signpost करें।** "मेरे पास एक brute force है। इसे improve करने से पहले इसकी complexity check कर लेता हूँ।"
- **बताएँ कि आप कहाँ अटके हैं।** "मुझे अभी nested loop से बचने का तरीका नहीं दिख रहा। जो काम बार-बार हो रहा है वो है…" जब interviewers साफ़ देख पाते हैं कि आप कहाँ अटके हैं, तो अक्सर hint दे देते हैं।
- **चुप्पी छोटी रखें।** 20–30 seconds तक चुपचाप सोचें, फिर बताएँ कि आप कहाँ हैं।

यही आदत design और deep-dive rounds में भी काम करती है। हफ़्ते में एक बार practice करें: एक DSA problem बोलकर solve करें और खुद को record करें, फिर सुनें कि आप किन पलों में चुप हो गए।

## खुद को जाँचें

:::question[AI Engineer loop के मुख्य rounds कौन से हैं, और हर एक क्या grade करता है?]
Recruiter screen (fit, motivation, logistics), hiring-manager deep-dive (ownership, depth, decisions, numbers, ईमानदारी), coding (DSA problem solving या practical building), fundamentals (first principles से SQL, auth, OOP, HTTP), AI/LLM depth (RAG, evals, cost, latency, judgment), LLM systems समेत system design (structure, trade-offs, एक eval plan) और behavioral (ownership, failure, conflict, छोड़ने की वजहें)। कुछ companies एक take-home भी जोड़ती हैं, जो scoping और judgment grade करता है।
:::

:::question[Project deep-dive में hiring manager कौन सी चार चीज़ें test कर रहा है?]
Ownership (मैंने क्या बनाया बनाम team ने), depth (क्या मैं तीन levels नीचे जा सकता हूँ), decisions और numbers (alternative की जगह यह क्यों, और मैंने इसे कैसे measure किया) और ईमानदारी (numbers कहाँ से आए और उनकी limits क्या हैं, इसे लेकर precise)। वो इसे resume की एक line पर follow-up ladder से test करते हैं: क्या, कैसे, क्यों, alternatives, measurement, मैं क्या बदलूँगा।
:::

:::question[Celonis में दो कमज़ोर जवाबों ने अलग-अलग दो कमज़ोर जवाबों से ज़्यादा नुकसान क्यों किया?]
क्योंकि दोनों resume claims थे: "authentication/session handling" और "PostgreSQL query optimisation"। जब एक claim टूटता है, तो interviewer बाकी resume को कम आँकने लगता है, सच्चे हिस्सों को भी। दो के बाद, भरोसा वापस लाने के लिए RAG वाले जवाब को भी excellent और numbers से backed होना ज़रूरी था, और वो high-level था। नुकसान pattern ने किया, किसी एक जवाब ने नहीं।
:::

:::question[जब आपको किसी सवाल का जवाब नहीं पता, तो आप कैसे जवाब देते हैं?]
30–60 seconds में तीन हिस्से: मैं क्या जानता हूँ (पास की किसी ऐसी चीज़ से जुड़ा जिस पर मैं पक्का हूँ), मैं इसके बारे में कैसे सोचूँगा (बोलकर सोचना, assumptions बताना) और मैं कैसे पता करूँगा (docs, code, एक experiment या एक measurement)। मैं कभी bluff नहीं करता और कभी "मुझे नहीं पता" पर नहीं रुकता। यह मेरे अपने resume के claims को नहीं बचाता; उन्हें तो मुझे defend कर पाना ही चाहिए।
:::

:::question[Sign in with Google कौन सा auth protocol इस्तेमाल करता है, और "JWT" ग़लत जवाब क्यों है?]
OpenID Connect, जो OAuth 2.0 के ऊपर एक identity layer है। JWT एक token format है, protocol नहीं: Google जो ID token लौटाता है वो एक JWT है, जिसे backend अपना session बनाने से पहले verify करता है (Google की public keys से signature, साथ में audience, issuer और expiry)। Integration के हिसाब से flow या तो authorization-code flow होता है या browser सीधे ID token पाता है।
:::

:::question[आपका कितना code AI लिखता है?]
"First drafts का बहुत हिस्सा, और यह कहने में मुझे कोई झिझक नहीं। Design, interfaces और evals मेरे होते हैं, मैं हर diff review करता हूँ, और ऐसा कुछ भी merge नहीं करता जिसे मैं code review में समझा न सकूँ। जैसे, [एक असली case जहाँ मैंने AI का output पकड़ा या बदला]। AI ने code लिखना सस्ता कर दिया, तो मैं अपना समय उसे judge करने में लगाता हूँ।"
:::

:::question[5 whys drill क्या है, और जहाँ आप अटकते हैं वहाँ क्या करते हैं?]
Resume का एक bullet लें और पाँच बार "क्यों?" या "कैसे?" पूछें, हर जवाब अपने शब्दों में लिखते हुए। जहाँ मैं अटकता हूँ, वहाँ या तो concept सीखता हूँ, missing number measure करता हूँ, या bullet को दोबारा लिखता हूँ ताकि वो मेरे असल में किए काम से match करे। अगर मैं तीसरे why से पहले अटक जाऊँ, तो bullet भेजने के लिए तैयार नहीं है।
:::

:::question[AI startup loops आमतौर पर big tech loops से कैसे अलग होते हैं?]
Startups आमतौर पर तेज़ होते हैं (एक से तीन हफ़्ते) और एक founder conversation, एक take-home या paid trial, और shipping और LLM judgment पर गहरे सवालों पर निर्भर करते हैं, DSA कम होता है। Big tech आमतौर पर standardised rounds चलाता है, जिनमें DSA ज़्यादा, एक system design round, structured behavioral questions और एक leveling step होता है, कई हफ़्तों में। ये patterns हैं, इसलिए मैं असली loop recruiter से confirm करता हूँ।
:::
