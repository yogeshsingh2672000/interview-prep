---
title: Project defense drill
summary: Resume के बारे में hiring manager जो भी question पूछेगा, वो सब, और textbook terms से आपके अपने code तक का concept map।
source_hash: 4dc5e2a274b8
---

Hiring-manager rounds में ज़्यादातर यही होता है: *"walk me through X"*, और फिर पाँच बार "क्यों?"।
हर bullet के लिए, **हर question के नीचे अपना जवाब अपने शब्दों में लिखें, बिना AI की मदद के।** अगर किसी का जवाब नहीं पता, तो जाकर अपना code पढ़ें, किसी colleague से पूछें, या measure करें। अगर फिर भी जवाब नहीं दे सकते, तो उस bullet को दोबारा लिखा जाएगा या हटा दिया जाएगा।

एक section लिख लेने के बाद उसे बोलकर practice करें: **2 मिनट का walkthrough, फिर follow-up questions।** Claude इसे [week 1](week:1) के Sunday mock के रूप में चलाता है।

---

## Part A: Concepts को अपने code से जोड़ें

यह textbook वाले polymorphism जवाब का इलाज है। ये concepts आप पहले ही इस्तेमाल कर चुके हैं; बस उन्हें नाम देना सीखिए।
**हर row को अपने असली code से check करें।** अगर code उस तरह काम नहीं करता, तो बताइए कि इसे *कैसे* करना चाहिए था, और यह बात ईमानदारी से कहिए।

| वो concept जिसके बारे में पूछते हैं | जहाँ आपने इसे (शायद) इस्तेमाल किया है | Status |
|---|---|---|
| **Polymorphism, strategy pattern** | super-agent: एक LLM interface, जिसके पीछे Bedrock, OpenAI, Ollama और LM Studio हैं। LangChain का `BaseChatModel` → `ChatOpenAI`, `ChatBedrock` वग़ैरह runtime polymorphism है। Tern में: Azure AI Language, OpenAI और Gemini पर audio analysis | ☐ verified |
| **Open/closed principle, plugin pattern** | self-learning-agent: agent का core code बदले बिना tools जोड़े जाते हैं (auto-discovery के साथ `BaseTool` subclasses) | ☐ verified |
| **Factory pattern** | super-agent startup पर config से provider चुनता है | ☐ verified |
| **Observer / pub-sub** | Relate: जब किसी model का status बदलता है तो subscribers को notify किया जाता है | ☐ verified |
| **OAuth 2.0 / OpenID Connect** | Google Sign-In (Conciselabs) और Cognito (Tern) दोनों OAuth 2.0 + OIDC इस्तेमाल करते हैं | ☐ learnt ([week 4](week:4)) |
| **JWT, access और refresh tokens** | realtime-downtime-structured-alerts-server (JWT auth), और Tern के token flows | ☐ verified |
| **Evals, LLM-as-judge** | Tern में Braintrust (58% → 93%), Promitly | ☐ verified |
| **Precision, recall, F1** | DoPT validator, measure होने के बाद | ☐ measured |
| **Vector DB, embeddings** | Friday में pgvector memory, MeitY का RAG | ☐ verified |
| **Query routing, guardrails** | MeitY का intent router (greeting / harmful / question) | ☐ verified |
| **Conversational memory, query rewriting** | MeitY का multi-turn RAG | ☐ verified |
| **Streaming, real-time systems** | LiveKit interview platform, Friday | ☐ verified |
| **Providers के बीच retries, fallbacks** | Relate (outage detection), super-agent | ☐ verified |

"Polymorphism का एक real use case बताइए" के लिए **template answer**, आपकी details के साथ:
> "Tern में post-interview analysis के लिए हम Azure AI Language, OpenAI और Gemini इस्तेमाल करते थे। हर provider एक ही interface implement करता था, कुछ ऐसा `analyze(audio) → ProficiencyReport`, और orchestrator सिर्फ़ उसी interface पर depend करता था। Gemini जोड़ने का मतलब था एक नई class लिखना, pipeline में कोई बदलाव नहीं, और tests में हम एक fake provider लगा देते थे। यह एक shared interface के ज़रिए runtime polymorphism है, और यही strategy pattern है।"
*(यह तभी कहें जब code सच में इसी तरह काम करता था। Check करें।)*

---

## Part B: MeitY (Digital India Corporation)

### DoPT Recruitment Rules validator
1. Recruitment Rules document में "anomaly" किसे माना जाता है? 3 ठोस examples दें।
2. Input format क्या है? उसमें से text कैसे निकलता है (OCR, कोई parser)?
3. यह एक prompt है या कई steps? कौन सा model, और वही क्यों?
4. आपको कैसे पता कि यह काम करता है? Dataset size, label किसने किया, और precision और recall क्या है।
5. यहाँ ज़्यादा बुरा क्या है, false positive या false negative? तो आप कौन सा metric optimise करते हैं?
6. जब LLM malformed या अधूरा output लौटाता है तब क्या होता है?
7. Per document latency और cost कितनी है?
8. पुराना "98%" कहाँ से आया था, और अगर कोई पुराने number के बारे में पूछे तो आप क्या कहेंगे?

### Conversational RAG assistant + intent router
1. Corpus में क्या है: कौन से documents, कितने, और कितनी बार update होते हैं?
2. Chunking: कौन सी strategy, size और overlap? आपने क्या-क्या compare किया, और **फ़ैसला कैसे किया**?
3. कौन सा embedding model और कौन सा vector DB, और क्यों?
4. Top-k कितना है? क्या आप rerank करते हैं? क्या आप hybrid (keyword + vector) search इस्तेमाल करते हैं?
5. Multi-turn: क्या आप history जैसी है वैसी जोड़ देते हैं, या question को एक standalone query में rewrite करते हैं? जब history लंबी हो जाती है तब क्या होता है?
6. Router: कौन सा model? यह कितना accurate है? अगर किसी असली question को greeting classify कर दिया जाए तो क्या होता है?
7. क्या router call की cost उससे होने वाली बचत से ज़्यादा है? हिसाब दिखाइए।
8. आपको कैसे पता कि जवाब documents पर grounded हैं? Hallucination के लिए आप क्या करते हैं?
9. Time to first token: पहले कितना था, अब कितना है, और क्या बदला?
10. Parallel LLM calls: कौन सी calls, और उन्हें parallel में चलाना safe क्यों है?
11. Guardrails: input पर, output पर, या दोनों पर? Prompt injection को आप कैसे handle करते हैं?

### OCR document processing
1. कौन सा OCR engine? कौन से formats? Tables, scans और handwriting को कैसे handle करते हैं?
2. "Data loss" को आप कैसे define और measure करते हैं?
3. इसे बेहतर करने के लिए क्या बदला?

---

## Part C: Tern Group

### 58% → 93% assessment accuracy (आपकी सबसे अच्छी story; यह पूरी तरह पक्की होनी चाहिए)
1. किस चीज़ का assessment हो रहा था? Candidates के जवाब? Generate किए गए questions?
2. यहाँ "accuracy" का मतलब क्या है? Human graders से agreement? Exact match?
3. Eval dataset: कितने examples, कहाँ से आए, और label किसने किया?
4. Scorers: LLM-as-judge, heuristics, या human review? अगर LLM-as-judge है, तो judge को खुद कैसे check किया?
5. कौन से changes ने इसे 58 से 93 तक पहुँचाया? **किस एक change से सबसे बड़ा jump आया?**
6. आपने अपने prompts को eval set पर overfit होने से कैसे बचाया?
7. Deploy के बाद regressions कैसे पकड़े?

### Real-time AI voice interview platform
1. Architecture बनाइए: browser ↔ LiveKit ↔ agent ↔ speech-to-text ↔ LLM ↔ ElevenLabs text-to-speech। हर turn का latency budget क्या है?
2. जब candidate AI को बीच में टोकता है (barge-in), तो उसे कैसे handle करते हैं?
3. एक real-time system के लिए serverless क्यों? Cold starts का क्या?
4. एक साथ कितने interviews चल सकते थे, और limit किस चीज़ से आती थी? एक interview की cost कितनी थी?
5. 80% reduction कैसे measure हुआ?

### Resume-processing workflow
1. PDF और DOCX को कैसे parse करते हैं? क्या fail होता है?
2. Scoring rubric क्या है, और इसे किसने define किया?
3. 60 → 5 minutes per candidate है या per batch? इसे कैसे measure किया?
4. Failures कैसे handle होते हैं: retries, queues, partial results?

### Audio analysis + Storybook
1. तीन providers क्यों? उनके outputs को कैसे combine करते हैं? (यह आपका polymorphism example है; Part A देखें।)
2. Storybook: कितने components, किन teams ने इस्तेमाल किया, और इसकी versioning कैसे होती थी?

---

## Part D: Conciselabs

### Natural-language-to-SQL
1. आपने ठीक-ठीक कौन सा हिस्सा बनाया?
2. Model को schema कैसे दिया गया? बड़े schemas का क्या?
3. Destructive queries (`DROP`, `DELETE`) को कैसे रोका? Read-only DB role? SQL को parse करके?
4. Generate हुई SQL सही है, यह कैसे check किया? जब कोई query fail होती थी तब क्या होता था: क्या error वापस model को retry के लिए भेजा जाता था?
5. क्या कोई user question के ज़रिए malicious instructions inject कर सकता है?
6. **System जो SQL queries generate करेगा, उनके 3 examples लिखें**, जिनमें से एक में join हो। ([week 2](week:2) के बाद यह आसान होना चाहिए।)

### Google Sign-In
1. यह कौन सा OAuth flow था? *(जवाब [OAuth 2.0 और OIDC](lesson:auth-oauth-oidc) में सीखें।)*
2. ID token और access token में क्या फ़र्क है?
3. Session और tokens कहाँ store होते थे? Logout कैसे काम करता था?

### PostgreSQL optimisation
1. कौन सी query slow थी? आपको यह कैसे पता चला?
2. आपने क्या बदला: index, query, N+1 fix, caching?
3. पहले और बाद के numbers? **अगर इनका जवाब नहीं दे सकते, तो bullet हटा दें।**

---

## Part E: Public repos (Friday, Promitly, super-agent)
हर एक के लिए:
1. Architecture को 2 मिनट में, एक diagram के साथ समझाइए।
2. सबसे मुश्किल bug कौन सा था, और उसे कैसे fix किया?
3. कौन सा design decision अब आप बदलेंगे, और क्यों?
4. AI ने क्या लिखा और आपने क्या लिखा? *(एक ईमानदार, confident जवाब तैयार रखें: "मैंने Claude Code बहुत इस्तेमाल किया; design मेरा था और हर module मैंने review किया। जैसे, मैंने X को बदला क्योंकि Y।")*
