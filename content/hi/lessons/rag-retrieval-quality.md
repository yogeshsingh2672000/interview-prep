---
title: "RAG II: Retrieval की Quality (Hybrid Search, Reranking, Query Rewriting)"
summary: समझिए कि naive RAG क्यों चूकता है, उसे hybrid search, reciprocal rank fusion, rerankers, query transformations और contextual retrieval से ठीक कीजिए, और numbers से साबित कीजिए कि हर fix ने मदद की।
week: 7
order: 2
minutes: 45
tags: [rag, retrieval, bm25, reranking, query-rewriting]
source_hash: 3b9dca6e221c
---

[RAG I](lesson:rag-chunking-embeddings) में index बना। यह lesson query side के बारे में है। यह W7 के interview सवाल का जवाब देता है: **"Retrieval relevant documents miss कर रहा है। आप क्या-क्या try करेंगे, किस order में, और कैसे पता चलेगा कि उससे मदद मिली?"** आख़िर तक आपके पास हर failure mode के लिए एक technique होगी, और यह तय करने का एक playbook कि कौन-सी use करनी है।

## Naive RAG कैसे fail होता है

Naive RAG का मतलब: user के raw message को embed करो, cosine similarity से top 5 लो, और उन्हें prompt में भर दो। यह predictable तरीकों से fail होता है:

| Failure | उदाहरण | Vector search क्यों चूकता है |
|---|---|---|
| Exact identifiers | "Rule 7(2) क्या कहता है?" | Embeddings मतलब पकड़ते हैं और "7(2)", form numbers, acronyms और names जैसे exact tokens को धुंधला कर देते हैं |
| Follow-up सवाल | "और SC candidates के लिए?" | अकेले message में कोई topic नहीं है; context पिछले turns में है |
| Vocabulary mismatch | User कहता है "retirement age", document कहता है "age of superannuation" | कभी-कभी embeddings यह gap भर देते हैं, अक्सर नहीं, ख़ासकर domain jargon में |
| Context-free chunks | Chunk कहता है "the limit is relaxable by 5 years", पर यह नहीं बताता कि किस post की | Chunk के embedding को नहीं पता कि "the limit" किस चीज़ की बात है |
| सही document 8वें नंबर पर | Recall@20 ठीक है, recall@5 कमज़ोर है | First-stage similarity relevance का एक मोटा-मोटा signal है |
| Multi-part सवाल | "Post X के लिए 2019 और 2023 के rules compare कीजिए" | एक query vector दो जगहों की तरफ़ point नहीं कर सकता |
| Metadata constraints | "सिर्फ़ latest notification" | Similarity को dates या versions के बारे में कुछ नहीं पता |
| Corpus में है ही नहीं | Out-of-scope सवाल | Top-k हमेशा *कुछ न कुछ* return करता है, इसलिए model कचरे से जवाब दे देता है |

नीचे की हर technique कुछ ख़ास rows को target करती है। इन सबको एक साथ, बिना measure किए लगा देना ही वह तरीका है जिससे pipelines धीमी हो जाती हैं और किसी को पता नहीं होता क्यों।

```mermaid
flowchart LR
    Q["User message + history"] --> RW["Rewrite to a standalone query"]
    RW --> F["Extract metadata filters"]
    F --> B["BM25 top 50"]
    F --> V["Vector top 50"]
    B --> RRF["Reciprocal rank fusion"]
    V --> RRF
    RRF --> RR["Cross-encoder rerank to top 5"]
    RR --> P["Order, de-duplicate, add source IDs"]
    P --> G["LLM answers with citations"]
```

## BM25: keyword search, सही तरीके से

BM25 standard keyword-ranking function है, TF-IDF का एक बेहतर रूप। Query Q और document D के लिए:

`score(D, Q) = Σ over query terms q of IDF(q) × f(q,D) × (k1 + 1) / (f(q,D) + k1 × (1 − b + b × |D| / avgdl))`

- **IDF(q):** rare terms का वज़न ज़्यादा होता है। "superannuation" मायने रखता है, "the" नहीं। एक आम form है ln((N − n(q) + 0.5) / (n(q) + 0.5) + 1), जहाँ N documents की संख्या है और n(q) यह है कि कितने documents में q है।
- **f(q, D), k1 (लगभग 1.2–2.0) के साथ:** *saturation* वाली term frequency। दसवीं बार आने से पहली बार के मुकाबले बहुत कम फ़र्क पड़ता है।
- **b (लगभग 0.75), |D| / avgdl के साथ:** length normalisation, ताकि लंबे documents सिर्फ़ ज़्यादा शब्द होने की वजह से न जीतें।

यह रहा पूरा implementation:

```python
import math
import re
from collections import Counter

# \w+ alone shreds Devanagari words at vowel signs; include the Devanagari block (minus the danda marks)
TOKEN = re.compile(r"[\wऀ-ॣ०-ॿ]+")

def tokenize(text: str) -> list[str]:
    return TOKEN.findall(text.lower())

class BM25:
    def __init__(self, docs: list[str], k1: float = 1.5, b: float = 0.75):
        self.k1, self.b = k1, b
        self.docs = [tokenize(d) for d in docs]
        self.doc_len = [len(d) for d in self.docs]
        self.avgdl = sum(self.doc_len) / len(self.docs)
        self.tf = [Counter(d) for d in self.docs]
        df = Counter(term for d in self.docs for term in set(d))   # document frequency
        n = len(self.docs)
        self.idf = {t: math.log((n - f + 0.5) / (f + 0.5) + 1) for t, f in df.items()}

    def score(self, query_terms: list[str], i: int) -> float:
        s, tf, length = 0.0, self.tf[i], self.doc_len[i]
        for term in query_terms:
            f = tf.get(term, 0)
            if f == 0:
                continue
            length_norm = 1 - self.b + self.b * length / self.avgdl
            s += self.idf[term] * f * (self.k1 + 1) / (f + self.k1 * length_norm)
        return s

    def search(self, query: str, k: int = 10) -> list[tuple[int, float]]:
        terms = tokenize(query)
        scored = [(i, self.score(terms, i)) for i in range(len(self.docs))]
        return sorted([x for x in scored if x[1] > 0], key=lambda x: x[1], reverse=True)[:k]

corpus = [
    "Rule 7(2): the upper age limit is relaxable for SC/ST candidates by five years.",
    "Age relaxation applies to ex-servicemen as notified by the government.",
    "The selection committee shall consist of three members.",
]
print(BM25(corpus).search("rule 7 age relaxation SC"))   # document 0 ranks first
```

:::warning[BM25 का आधा काम tokenization है]
Python का `\w+` "नमस्ते" को टुकड़ों में तोड़ देता है, क्योंकि regex engine के लिए Devanagari की मात्राएँ (vowel signs) "word characters" नहीं हैं। इसीलिए ऊपर के pattern में Devanagari range अलग से जोड़ी गई है। असली systems को stemming या lemmatisation, stop-word handling, और "7(2)" जैसे identifiers के बारे में फ़ैसलों की भी ज़रूरत होती है। यह भी ध्यान रखिए कि Postgres का built-in `ts_rank` BM25 **नहीं** है। Postgres में असली BM25 के लिए आपको extension चाहिए, या फिर इसे अपनी app में या किसी search engine में compute कीजिए।
:::

## Hybrid search दोनों में से किसी एक से बेहतर क्यों है

दोनों retrievers अलग-अलग तरीके से fail होते हैं:

| | BM25 (sparse, lexical) | Embeddings (dense, semantic) |
|---|---|---|
| किसमें मज़बूत | Exact terms, IDs, names, rare jargon, codes | Paraphrases, synonyms, cross-lingual matches, vague सवाल |
| किसमें कमज़ोर | Synonyms, paraphrase, typos, दूसरी languages | Exact identifiers, rare terms, numbers, negation |
| Explainable | हाँ: ये शब्द match हुए | यह बताना मुश्किल कि किसी का score 0.83 क्यों आया |

दोनों चलाइए और results को fuse कीजिए, तो आपको दोनों की ताकतें एक साथ मिलती हैं। Practice में hybrid retrieval आमतौर पर दोनों में से किसी एक से बेहतर होता है, और यह सबसे सस्ते improvements में से एक है। Anthropic के contextual retrieval experiments (नीचे देखें) में भी पाया गया कि embeddings के साथ BM25 जोड़ने से retrieval बेहतर हुआ।

## Reciprocal rank fusion (RRF)

आप BM25 scores को सीधे cosine similarities में जोड़ नहीं सकते। BM25 scores की कोई upper limit नहीं होती (3.2, 17.9), cosine similarities −1 और 1 के बीच रहती हैं, और इनके distributions हर query के साथ बदलते हैं। RRF इस problem से बचता है, **सिर्फ़ ranks** use करके:

`RRF(d) = Σ over rankers r of 1 / (k + rank_r(d))`, जहाँ ranks 1 से शुरू होते हैं और k = 60 है (Cormack और साथियों के original 2009 paper वाली value)।

जो document किसी ranker की list में नहीं है, उसे उस ranker से कुछ नहीं मिलता। k सबसे ऊपर वाले ranks के फ़ायदे को कम करता है, इसलिए जो document *दोनों* lists में लगातार अच्छा है, वह उस document को हरा देता है जो एक list में excellent है और दूसरी में है ही नहीं।

:::example[RRF हाथ से]
BM25 `[A, D, E]` return करता है। Vector search `[C, D, A, B]` return करता है।

- A: 1/(60+1) + 1/(60+3) = 0.01639 + 0.01587 = **0.03227**
- D: 1/(60+2) + 1/(60+2) = **0.03226**
- C: 1/(60+1) = **0.01639** (सिर्फ़ vector list में)
- E: 1/(60+3) = **0.01587**
- B: 1/(60+4) = **0.01562**

Final order: A, D, C, E, B। C vector search का *सबसे ऊपर* वाला result था, लेकिन A और D दोनों lists में हैं और उसे हरा देते हैं।
:::

```python
from collections import defaultdict

def rrf(rankings: list[list[str]], k: int = 60, weights: list[float] | None = None) -> list[tuple[str, float]]:
    weights = weights or [1.0] * len(rankings)
    scores: dict[str, float] = defaultdict(float)
    for w, ranking in zip(weights, rankings):
        for rank, doc_id in enumerate(ranking, start=1):
            scores[doc_id] += w / (k + rank)
    return sorted(scores.items(), key=lambda x: x[1], reverse=True)

for doc_id, score in rrf([["A", "D", "E"], ["C", "D", "A", "B"]]):
    print(doc_id, round(score, 5))   # A 0.03227, D 0.03226, C 0.01639, E 0.01587, B 0.01562
```

Weights से आप किसी एक retriever को ज़्यादा अहमियत दे सकते हैं (मान लीजिए vector के लिए 1.0, BM25 के लिए 0.7)। इन्हें अपने eval set पर tune कीजिए। दूसरा तरीका है min-max-normalised scores का *convex combination* (α × vector + (1 − α) × BM25), जो बेहतर कर सकता है लेकिन tuning माँगता है और score distributions के प्रति sensitive है। RRF robust default है।

## Rerankers: पहले सस्ता recall, फिर महँगी precision

**Bi-encoders** (आपका embedding model) query और document को *अलग-अलग* encode करते हैं। Document vectors index time पर एक बार compute होते हैं, इसलिए search तेज़ है, लेकिन query और document एक-दूसरे को कभी "देखते" नहीं। सारी बारीकी को एक-एक vector में compress होकर भी बचे रहना पड़ता है।

**Cross-encoders** query और एक candidate को *एक साथ*, एक input के रूप में लेते हैं (`[query] [SEP] [document]`) और एक relevance score देते हैं। Query का हर token document के हर token पर attend कर सकता है, इसलिए ये कहीं ज़्यादा accurate होते हैं। लेकिन कुछ भी पहले से compute नहीं हो सकता: 50 candidates को score करने का मतलब है हर query पर 50 transformer passes।

इसलिए आप इन्हें दो stages में जोड़ते हैं: **तेज़ hybrid search से top 50 retrieve कीजिए (high recall के लिए), फिर cross-encoder से top 5 तक rerank कीजिए (high precision के लिए)।** आपको bi-encoder की cost पर cross-encoder वाली quality मिलती है।

```python
from sentence_transformers import CrossEncoder

# English model; for Hindi or mixed corpora use a multilingual reranker such as "BAAI/bge-reranker-v2-m3"
reranker = CrossEncoder("cross-encoder/ms-marco-MiniLM-L-6-v2")

def rerank(query: str, candidates: list[dict], top_n: int = 5) -> list[dict]:
    scores = reranker.predict([(query, c["content"]) for c in candidates])
    ranked = sorted(zip(candidates, scores), key=lambda x: x[1], reverse=True)
    return [{**c, "rerank_score": float(s)} for c, s in ranked[:top_n]]
```

Options कई हैं: छोटे open-source cross-encoders (GPU पर 50 pairs के लिए दसियों milliseconds, CPU पर धीमे), hosted rerank APIs, और list को rerank करता हुआ LLM (सबसे flexible, सबसे धीमा और सबसे महँगा)। Rerank scores की मदद से आप हमेशा ठीक पाँच भेजने के बजाय, threshold से नीचे वाले कमज़ोर candidates को **हटा** भी सकते हैं।

::video{id="Uh9bYiVrW_s" title="RAG But Better: Rerankers with Cohere AI — James Briggs"}

:::tip[कौन-सा metric बदलता है?]
Reranker recall@50 ठीक नहीं कर सकता: अगर सही chunk candidates में है ही नहीं, तो order बदलने से वह अचानक नहीं आ जाएगा। यह **precision@5, MRR और nDCG** को बेहतर करता है। अगर recall@50 कम है, तो आपकी problem upstream है (parsing, chunking, query या retriever), ranking नहीं।
:::

## Query transformations

### History-aware query rewriting (multi-turn chat को यही चाहिए)

Conversation में latest message अक्सर अपने आप में बेमतलब होता है:

> User: Assistant Section Officer post के लिए age limit क्या है?
> Assistant: *(rules से जवाब देता है)*
> User: **और SC candidates के लिए?**

उस आख़िरी message के लिए retrieve करने के तीन तरीके हैं:

1. **सिर्फ़ "और SC candidates के लिए?" को embed कीजिए।** आपको SC candidates के बारे में कुछ भी मिलेगा, किसी भी rule से।
2. **पूरी history को जोड़कर embed कीजिए।** यह बेहतर है, लेकिन पुराने topics vector को dilute कर देते हैं, और chat जितनी लंबी होती है, हालत उतनी बिगड़ती है।
3. **इसे एक standalone query में rewrite कीजिए**, एक छोटी, तेज़ LLM call से, फिर rewrite से retrieve कीजिए। जवाब देने वाले model को फिर भी history *और* retrieved chunks दोनों मिलते हैं।

Option 3 है **history-aware query rewriting** (LangChain अपने version को `create_history_aware_retriever` कहता है)। एक अच्छा rewrite prompt:

```text
Rewrite the user's latest message as a standalone search query for a document search engine.

Rules:
- Resolve references ("it", "that post", "the second one", "and for ...") using the conversation.
- Keep exact identifiers verbatim: rule numbers, post names, years, form numbers.
- If the latest message is already standalone, return it unchanged.
- Do not answer the question. Output only the query, on one line.

<conversation>
User: What is the age limit for the Assistant Section Officer post?
Assistant: (answer about the general age limit)
</conversation>

<latest_message>and for SC candidates?</latest_message>
```

Expected output कुछ ऐसा होगा: `Age limit relaxation for SC candidates for the Assistant Section Officer post`।

Practical बातें:

- **पहले turn पर rewrite skip कीजिए** (resolve करने को कुछ नहीं है), या तब जब कोई सस्ता check बताए कि message पहले से standalone है।
- **Temperature 0 पर छोटा model use कीजिए।** यह एक छोटा, साफ़-साफ़ परिभाषित task है, और इसमें कुछ सौ milliseconds जुड़ते हैं, इसलिए TTFT पर नज़र रखिए।
- **इसे parallel में चलाइए** independent steps के साथ, जैसे आपका intent router, एक के बाद एक नहीं।
- **इसे measure कीजिए:** 30–50 multi-turn conversations बनाइए जिनके आख़िरी turn के relevant documents labelled हों, और recall@5 compare कीजिए: (a) raw message, (b) जोड़ी हुई history और (c) rewrite।

:::yourwork[MeitY: इसे सही नाम दीजिए]
आपने MeitY में जो बनाया, वह नए सवाल के साथ chat history भी भेजता है। यह **conversational memory** है, "context-aware retrieval" नहीं, और *contextual retrieval* (नीचे देखें) तो बिल्कुल नहीं। अगर आपकी pipeline search करने से पहले follow-up को standalone query में rewrite करती है, तो वह **history-aware query rewriting** है। अगर नहीं करती, तो यही आपका अगला natural improvement है, और आप इसे ऊपर वाले तीन-तरफ़ा comparison से measure कर सकते हैं। Interview से पहले अपना code check कीजिए और वही term use कीजिए जो सच है।
:::

### Multi-query

LLM से query के 3–5 अलग-अलग शब्दों वाले versions माँगिए, हर एक के लिए retrieve कीजिए, और lists को RRF से fuse कीजिए। इससे vocabulary mismatch और ambiguous queries में मदद मिलती है। इसकी cost है एक LLM call और N retrievals।

### HyDE (hypothetical document embeddings)

LLM से *एक plausible answer passage लिखने* को कहिए, फिर सवाल की जगह **उसे** embed कीजिए। यह इसलिए काम करता है क्योंकि जवाब जैसा दिखने वाला passage, एक छोटे सवाल के मुकाबले, embedding space में असली answer passages के ज़्यादा पास होता है। Risks: hypothetical answer में गढ़ी हुई details हो सकती हैं जो retrieval को गलत दिशा में ले जाएँ, और latency में एक पूरी generation जुड़ जाती है। जो embedding models question-to-passage pairs पर train हुए हैं, उनके साथ यह कम काम का है।

### Decomposition

Multi-part या multi-hop सवालों को sub-questions में तोड़िए ("2019 rules for post X: age limit" और "2023 rules for post X: age limit"), हर एक के लिए retrieve कीजिए, फिर सारे evidence के साथ जवाब दीजिए। Iterative, agent-style retrieval इसी का बड़ा रूप है: retrieve करो, पढ़ो, तय करो क्या कमी है, फिर retrieve करो। देखें [Agents और MCP](lesson:agents-mcp)।

| Technique | क्या ठीक करती है | Cost | Risk |
|---|---|---|---|
| History-aware rewrite | Chat में follow-ups | 1 छोटी LLM call | खराब rewrite user का intent खो देता है |
| Multi-query + RRF | Vocabulary mismatch, ambiguity | 1 LLM call + N searches | Latency; off-topic variants की तरफ़ भटकना |
| HyDE | छोटे सवाल बनाम लंबे passages | 1 generation | Hallucinated details retrieval को bias करती हैं |
| Decomposition | Comparisons, multi-hop सवाल | 1 LLM call + N searches | ज़्यादा complex orchestration |

## Contextual retrieval (Anthropic की technique)

**Problem:** chunks अपना context खो देते हैं। एक chunk जो कहता है *"The upper age limit is relaxable by 5 years for candidates of this category"*, वह यह नहीं बताता कि कौन-सी post, कौन-से rules या कौन-सी category। उसका embedding धुंधला है, और BM25 post का नाम match नहीं कर सकता क्योंकि वह chunk में है ही नहीं।

**Technique**, Anthropic की 2024 की post *Introducing Contextual Retrieval* से:

1. Index time पर हर chunk के लिए, LLM को **पूरा document** और **chunk** देकर call कीजिए, और एक छोटा context माँगिए (लगभग 50–100 tokens) जो बताए कि document में यह chunk कहाँ और किस बारे में है।
2. वह context chunk text के आगे **prepend** कीजिए।
3. Contextualised text से embedding index ("contextual embeddings") और BM25 index ("contextual BM25") **दोनों** बनाइए।

```text
<document>
{whole_document}
</document>

Here is a chunk from the document:
<chunk>
{chunk}
</chunk>

Write a short, succinct context (one or two sentences) that situates this chunk within the
overall document, to improve search retrieval of the chunk. Answer only with the context.
```

Example output, जो embedding से पहले prepend किया जाता है: *"From the Recruitment Rules 2019 for the post of Assistant Section Officer, Schedule column 5 (age limit), describing relaxation for reserved categories."*

Anthropic ने report किया कि उनके benchmarks पर contextual embeddings ने top-20 retrieval failure rate को लगभग 35% कम किया, contextual BM25 जोड़ने पर यह कमी लगभग 49% हुई, और reranking जोड़ने पर लगभग 67%। इन्हें उनके numbers मानिए, अपने corpus के लिए guarantee नहीं।

**Cost** है हर chunk पर एक LLM call, जो **index time पर एक बार** लगती है, हर query पर नहीं। Prompt caching इसे affordable बनाता है: उस document के हर chunk के लिए पूरा document एक ही cached prefix है, और सिर्फ़ chunk वाला हिस्सा बदलता है।

**एक सस्ता variant, जिसे पहले try करना चाहिए:** बिना किसी LLM call के document title और heading path ("Recruitment Rules 2019 > Schedule > Age limit") prepend कीजिए। Structure-aware chunking के साथ, इससे बहुत सारा फ़ायदा मुफ़्त में मिल जाता है।

:::warning[तीनों "context" वाले terms को आपस में मत मिलाइए]
- **Contextual retrieval:** chunks का *document-side*, *index-time* enrichment।
- **Conversational memory:** query time पर model को chat history देना।
- **History-aware query rewriting:** follow-ups की *query-side*, *query-time* rewriting।

Interview में एक का नाम दूसरे के लिए use करना दिखाता है कि आपने ये शब्द library docs से सीखे हैं। इन्हें सही बोलना depth दिखाता है।
:::

::video{id="tmiBae2goJM" title="The Best RAG Technique Yet? Anthropic's Contextual Retrieval Explained! — Prompt Engineering"}

## Metadata filtering

कुछ constraints semantic नहीं होते: "latest notification", "सिर्फ़ Ministry X", "हिंदी में documents", "इस user को क्या देखने की इजाज़त है"।

- **Filters कहाँ से आएँ:** UI controls से, user permissions से (हमेशा), या एक LLM से जो structured output के साथ सवाल में से उन्हें निकालता है, जैसे `{"year": 2023, "doc_type": "notification"}`। इस आख़िरी pattern को कभी-कभी self-querying कहते हैं।
- **इन्हें database query में लगाइए** (`WHERE`), LLM से documents ignore करने को कहकर नहीं।
- **ANN interaction पर नज़र रखिए:** approximate index scan के बाद filter करने से बहुत कम results आ सकते हैं। देखें [RAG I](lesson:rag-chunking-embeddings)।
- **Extracted filters को validate कीजिए।** गलत निकाला गया साल चुपचाप कुछ भी return नहीं करता, इसलिए जब filter से कोई result न आए तो unfiltered search पर fall back कीजिए।

## Query time पर parent-document retrieval

अगर आपने छोटे child chunks `parent_id` के साथ index किए हैं (देखें RAG I), तो query time पर children retrieve कीजिए, उन्हें उनके parent sections से map कीजिए, **de-duplicate** कीजिए (एक ही section के तीन children एक parent बनने चाहिए), और token budget तक parents भेजिए। आपको precise matching और काफ़ी context दोनों मिलते हैं।

## Context का order, और "lost in the middle"

Models लंबे context की शुरुआत और अंत का सबसे अच्छा use करते हैं। इसलिए:

- **कम लेकिन बेहतर chunks भेजिए:** हमेशा 10 भेजने के बजाय rerank कीजिए और score threshold लगाइए।
- **सबसे relevant chunk सबसे पहले रखिए।** कुछ teams दूसरे सबसे अच्छे chunk को आख़िर में रखती हैं, ताकि दोनों "hot" ends का use हो।
- **एक ही document के chunks को साथ रखिए**, उनके original order में, ताकि model coherent text पढ़े।
- **Near-duplicates हटाइए** (एक ही rule किसी document के दो versions में), और metadata से latest version को प्राथमिकता दीजिए।

## Citations और grounding

Prompt में हर chunk को एक ID दीजिए, और model के लिए उन्हें cite करना ज़रूरी बनाइए:

```text
Answer the question using only the sources below.
After each sentence, cite the supporting source IDs in square brackets, like [2] or [1][3].
If the sources do not contain the answer, reply exactly: "I could not find this in the provided documents."

<source id="1" doc="Recruitment Rules 2019" section="Schedule, column 5" page="4">
...
</source>
<source id="2" doc="Notification 2023-14" section="Para 3" page="1">
...
</source>

<question>{standalone_question}</question>
```

फिर, code में:

- **Citations validate कीजिए:** हर cited ID मौजूद होनी चाहिए, और बिना citations वाला जवाब संदिग्ध है।
- **UI में sources दिखाइए** document, section और page के साथ, ताकि users verify कर सकें।
- **Faithfulness check कीजिए:** एक LLM judge या entailment model check करता है कि हर sentence अपने cited source से supported है। देखें [Evals: Metrics](lesson:evals-metrics)।
- **Abstention को feature मानिए।** Out-of-scope सवाल पर "not found" एक *सही* जवाब है, और आपके eval set में ऐसे सवाल होने चाहिए।

## Debugging playbook

**"Retrieval relevant documents miss कर रहा है। आप क्या-क्या try करेंगे, किस order में, और कैसे पता चलेगा कि उससे मदद मिली?"**

```mermaid
flowchart TD
    S["Golden set: queries labelled with relevant sources"] --> M["Measure recall@5, recall@50 and MRR, then read the failures"]
    M --> P{"Is the answer in the parsed text?"}
    P -->|no| FX1["Fix parsing, OCR or tables"]
    P -->|yes| R50{"Is recall@50 OK?"}
    R50 -->|"no: representation problem"| FX2["Query side: rewriting, multi-query. Chunk side: chunking, heading context, contextual retrieval. Retriever: add BM25 hybrid, try another embedding model, check filters"]
    R50 -->|"yes, but recall@5 or MRR is low"| FX3["Ranking problem: add a cross-encoder reranker, tune RRF weights"]
    FX1 --> RE["Re-run the same eval and compare, segment by segment"]
    FX2 --> RE
    FX3 --> RE
```

1. **पहले measure कीजिए।** Labelled relevant sources वाली 50–100 queries का golden set बनाइए या बढ़ाइए। recall@5, recall@50 और MRR निकालिए। फिर **20 failures पढ़िए** और उन्हें categories में बाँटिए: identifier queries, follow-ups, jargon, multi-part सवाल, filters।
2. **Check कीजिए कि text मौजूद है।** Parsed text में जवाब search कीजिए। अगर वह गायब है या बिगड़ा हुआ है, तो parsing या OCR ठीक कीजिए। आगे का कोई भी step इसे ठीक नहीं कर सकता।
3. **Representation और ranking को अलग कीजिए।** अगर recall@50 कम है, तो सही chunk candidate भी नहीं है। Query, chunks या retriever ठीक कीजिए। अगर recall@50 ज़्यादा है लेकिन recall@5 कम, तो यह ranking problem है, और इसका जवाब reranker है।
4. **Fix को failure category से match कीजिए:** identifiers → BM25 hybrid; follow-ups → history-aware rewriting; jargon → hybrid, multi-query, या बेहतर या fine-tuned embedding model; context-free chunks → heading prefixes या contextual retrieval; बँटे हुए जवाब → structure-aware या parent-child chunking; गलत versions → metadata filters।
5. **एक बार में एक ही चीज़ बदलिए** और वही eval set दोबारा चलाइए। हर segment के लिए report कीजिए (हिंदी बनाम अंग्रेज़ी, follow-up बनाम पहला turn), ताकि average किसी regression को छिपा न सके।
6. **Cost side check कीजिए:** जोड़े गए हर stage के लिए latency (p50 और p95) और cost per query। जो reranker recall के +2 points के लिए 400 ms जोड़ता है, वह worth it हो भी सकता है और नहीं भी।
7. **End to end confirm कीजिए।** बेहतर retrieval को बेहतर answer correctness और faithfulness के रूप में दिखना चाहिए, और आगे चलकर online signals में भी, जैसे कम thumbs-down और कम दोबारा पूछे गए सवाल।

:::interview[Retrieval relevant documents miss कर रहा है। आप क्या करेंगे?]
"पहले मैं इसे measurable बनाता हूँ: असली queries का एक golden set, जिन पर उन sources का label हो जो उनका जवाब देते हैं, और baseline के रूप में recall@5, recall@50 और MRR। फिर मैं failures पढ़ता हूँ और उन्हें categories में बाँटता हूँ, क्योंकि fix वजह पर निर्भर करता है।

मैं check करता हूँ कि जवाब parsed text में मौजूद है, क्योंकि parsing और OCR problems आम हैं और आगे का कोई step उन्हें ठीक नहीं कर सकता। फिर मैं representation को ranking से अलग करता हूँ। अगर recall@50 कम है, तो सही chunk candidate भी नहीं है, इसलिए मैं query और index पर काम करता हूँ। Exact identifiers के लिए RRF के साथ hybrid में BM25 चाहिए। Follow-up सवालों के लिए history-aware rewriting चाहिए। जो chunks अपना context खो देते हैं, उनके लिए heading prefixes या contextual retrieval चाहिए। अगर recall@50 ठीक है लेकिन recall@5 कमज़ोर है, तो यह ranking की problem है, और top 50 पर cross-encoder reranker standard fix है।

मैं एक बार में एक चीज़ बदलता हूँ, वही eval दोबारा चलाता हूँ, average के साथ segments भी देखता हूँ, और check करता हूँ कि हर stage कितनी latency और cost जोड़ता है। आख़िर में मैं confirm करता हूँ कि answer quality end to end बेहतर हुई, सिर्फ़ retrieval metrics नहीं।"
:::

::video{id="TRjq7t2Ms5I" title="Building Production-Ready RAG Applications — Jerry Liu, AI Engineer"}

## खुद को जाँचें

:::question[Hybrid search सिर्फ़ vector search से बेहतर क्यों है?]
BM25 और embeddings अलग-अलग तरीके से fail होते हैं। BM25 rule numbers, names और rare jargon जैसे exact terms को सटीक पकड़ता है लेकिन paraphrases miss कर देता है; embeddings मतलब और paraphrase पकड़ते हैं लेकिन exact identifiers को धुंधला कर देते हैं। दोनों चलाकर rankings को fuse करने से दोनों की ताकतें मिलती हैं, और practice में hybrid बहुत कम cost पर आमतौर पर दोनों में से किसी एक से बेहतर होता है।
:::

:::question[Reciprocal rank fusion कैसे काम करता है, और सीधे scores जोड़ क्यों नहीं देते?]
हर document को सभी retrievers पर 1 / (k + rank) का sum मिलता है, जहाँ k लगभग 60 है और ranks 1 से शुरू होते हैं। यह सिर्फ़ ranks use करता है, क्योंकि BM25 scores unbounded हैं और cosine similarities bounded, इसलिए इनके raw scores comparable नहीं हैं और हर query पर बदलते हैं। k constant ऊपर की positions के असर को कम करता है, इसलिए जिस document को दोनों retrievers अच्छा rank देते हैं, वह उस document को हरा देता है जिसे सिर्फ़ एक retriever ने पहला rank दिया।
:::

:::question[Bi-encoder और cross-encoder में क्या फ़र्क है?]
Bi-encoder query और documents को अलग-अलग embed करता है, इसलिए document vectors पहले से compute हो सकते हैं और search तेज़ है, लेकिन query और document कभी interact नहीं करते। Cross-encoder query और document को साथ में पढ़ता है, इसलिए हर token दोनों तरफ़ attend कर सकता है, जो कहीं ज़्यादा accurate है लेकिन पहले से compute नहीं हो सकता। इसलिए हम bi-encoders और BM25 से top 50 retrieve करते हैं, और cross-encoder से top 5 तक rerank करते हैं।
:::

:::question[अगर recall@50 कम है, तो क्या reranker मदद करेगा?]
नहीं। Reranker सिर्फ़ उन्हीं candidates का order बदलता है जो उसे दिए गए हैं; अगर relevant chunk top 50 में नहीं है, तो वह उसे वापस नहीं ला सकता। कम recall@50 एक representation problem है: parsing, chunking, query की wording, या retriever। जब recall@50 पहले से अच्छा हो, तब rerankers precision@k, MRR और nDCG बेहतर करते हैं।
:::

:::question[Conversational RAG में follow-up सवालों को आप कैसे handle करते हैं?]
मैं हाल की history use करके, temperature 0 पर एक छोटे, तेज़ model से latest message को standalone query में rewrite करता हूँ, identifiers को जस का तस रखते हुए और जवाब दिए बिना। Retrieval rewrite से होता है, जबकि जवाब देने वाले model को history और retrieved chunks दोनों मिलते हैं। पहले turn पर मैं इसे skip करता हूँ, intent router के साथ parallel में चलाता हूँ, और raw message और जोड़ी हुई history के मुकाबले recall measure करता हूँ।
:::

:::question[Contextual retrieval क्या है, और यह आपके MeitY वाले काम से कैसे अलग है?]
Contextual retrieval Anthropic की index-time technique है: हर chunk के लिए एक LLM पूरा document पढ़ता है और एक छोटा context लिखता है जो बताता है कि chunk document में कहाँ फ़िट होता है; यह context embedding और BM25 index दोनों बनाने से पहले prepend किया जाता है। यह उन chunks को ठीक करता है जो context से बाहर अपना मतलब खो देते हैं, और prompt caching per-chunk calls को affordable बनाता है। MeitY में मैंने जो बनाया वह conversational memory था: query time पर chat history भेजना। Follow-up को standalone query में rewrite करना history-aware query rewriting होगा, जो एक query-side technique है और अलग चीज़ है।
:::

:::question[HyDE कब use करेंगे, और इसमें risk क्या है?]
जब users के सवाल छोटे हों और उन passages से बहुत अलग शब्दों में हों जो उनका जवाब देते हैं। Hypothetical answer passage का embedding, सवाल के मुकाबले, असली answer passages के ज़्यादा पास आता है। Risk यह है कि generated answer में गढ़ी हुई details हो सकती हैं जो retrieval को गलत documents की तरफ़ ले जाएँ, और latency में एक पूरी generation जुड़ जाती है, इसलिए मैं इसे तभी रखूँगा जब eval में उस cost के लायक recall gain दिखे।
:::

:::question[RAG के जवाब को भरोसेमंद कैसे बनाते हैं?]
हर retrieved chunk को उसके document, section और page के साथ एक ID दीजिए, model को निर्देश दीजिए कि हर claim के बाद IDs cite करे और जब sources से जवाब supported न हो तो कहे कि जवाब नहीं मिला, फिर validate कीजिए कि cited IDs मौजूद हैं और UI में sources दिखाइए। मैं faithfulness को एक judge से measure करता हूँ जो हर claim को उसके cited source से check करता है, और eval set में ऐसे सवाल भी रखता हूँ जिनका जवाब नहीं है, ताकि abstention को reward मिले।
:::

:::question[RAG में permissions कैसे लागू करते हैं?]
Retrieval query में ही एक filter के रूप में, हर chunk पर store किए गए access-control metadata (जैसे tenant या allowed groups) का use करके। Restricted documents को prompt में डालकर model से उन्हें use न करने को कहकर कभी नहीं। मैं approximate-search-plus-filter problem पर भी नज़र रखता हूँ, जहाँ index scan के बाद लगाया गया selective filter बहुत कम results देता है।
:::

## बोलकर बताइए

1. "Retrieval relevant documents miss कर रहा है: आप क्या करेंगे, किस order में, और कैसे पता चलेगा कि मदद मिली?" का जवाब 3 minutes से कम में दीजिए।
2. एक काल्पनिक whiteboard पर worked example के साथ RRF समझाइए: दो छोटी ranked lists, scores, और final order।
3. Contextual retrieval, conversational memory और history-aware query rewriting का फ़र्क 60 seconds में समझाइए।
