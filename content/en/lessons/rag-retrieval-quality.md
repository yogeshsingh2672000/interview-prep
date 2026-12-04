---
title: "RAG II: Retrieval Quality (Hybrid Search, Reranking, Query Rewriting)"
summary: Diagnose why naive RAG misses, fix it with hybrid search, reciprocal rank fusion, rerankers, query transformations and contextual retrieval, and prove each fix helped with numbers.
week: 7
order: 2
minutes: 45
tags: [rag, retrieval, bm25, reranking, query-rewriting]
---

[RAG I](lesson:rag-chunking-embeddings) built the index. This lesson is about the query side. It answers the W7 interview question: **"Retrieval misses relevant documents. What do you try, in what order, and how do you know it helped?"** By the end you'll have a technique for each failure mode, and a playbook for deciding which one to use.

## How naive RAG fails

Naive RAG means: embed the raw user message, take the top 5 by cosine similarity, stuff them into the prompt. It fails in predictable ways:

| Failure | Example | Why vector search misses |
|---|---|---|
| Exact identifiers | "What does Rule 7(2) say?" | Embeddings capture meaning and blur exact tokens like "7(2)", form numbers, acronyms and names |
| Follow-up questions | "And for SC candidates?" | The message alone has no topic; the context is in earlier turns |
| Vocabulary mismatch | User says "retirement age", the document says "age of superannuation" | Sometimes bridged by embeddings, often not, especially for domain jargon |
| Context-free chunks | A chunk says "the limit is relaxable by 5 years" without saying which post | The chunk's embedding doesn't know what "the limit" refers to |
| Right document ranked 8th | Recall@20 is fine, recall@5 is poor | First-stage similarity is a coarse relevance signal |
| Multi-part questions | "Compare the 2019 and 2023 rules for post X" | One query vector can't point at two places |
| Metadata constraints | "Only the latest notification" | Similarity knows nothing about dates or versions |
| Not in the corpus | Out-of-scope question | Top-k always returns *something*, so the model answers from junk |

Each technique below targets specific rows. Using them all at once, without measuring, is how pipelines get slow and nobody knows why.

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

## BM25: keyword search done properly

BM25 is the standard keyword-ranking function, a refined TF-IDF. For a query Q and document D:

`score(D, Q) = Σ over query terms q of IDF(q) × f(q,D) × (k1 + 1) / (f(q,D) + k1 × (1 − b + b × |D| / avgdl))`

- **IDF(q):** rare terms count for more. "superannuation" matters, "the" doesn't. A common form is ln((N − n(q) + 0.5) / (n(q) + 0.5) + 1), where N is the number of documents and n(q) is how many contain q.
- **f(q, D) with k1 (around 1.2–2.0):** term frequency with *saturation*. The tenth occurrence adds much less than the first.
- **b (around 0.75) with |D| / avgdl:** length normalisation, so long documents don't win just by containing more words.

Here's a complete implementation:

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

:::warning[Tokenization is half of BM25]
Python's `\w+` splits "नमस्ते" into fragments, because Devanagari vowel signs aren't "word characters" to the regex engine. That's why the pattern above adds the Devanagari range explicitly. Real systems also need stemming or lemmatisation, stop-word handling, and decisions about identifiers like "7(2)". Also note that Postgres's built-in `ts_rank` is **not** BM25. For true BM25 in Postgres, you need an extension, or you compute it in your app or a search engine.
:::

## Why hybrid search beats either alone

The two retrievers fail differently:

| | BM25 (sparse, lexical) | Embeddings (dense, semantic) |
|---|---|---|
| Strong at | Exact terms, IDs, names, rare jargon, codes | Paraphrases, synonyms, cross-lingual matches, vague questions |
| Weak at | Synonyms, paraphrase, typos, other languages | Exact identifiers, rare terms, numbers, negation |
| Explainable | Yes: these words matched | Hard to say why something scored 0.83 |

Run both and fuse the results, and you get the union of their strengths. In practice, hybrid retrieval commonly beats either alone, and it's one of the cheapest improvements available. Anthropic's contextual retrieval experiments (below) also found that adding BM25 to embeddings improved retrieval.

## Reciprocal rank fusion (RRF)

You can't just add BM25 scores to cosine similarities. BM25 scores are unbounded (3.2, 17.9), cosine similarities sit between −1 and 1, and their distributions shift with every query. RRF sidesteps this by using **ranks only**:

`RRF(d) = Σ over rankers r of 1 / (k + rank_r(d))`, with ranks starting at 1 and k = 60 (the value from the original 2009 paper by Cormack and colleagues).

A document missing from a ranker's list contributes nothing from that ranker. k damps the advantage of the very top ranks, so a document that's consistently good in *both* lists beats one that's excellent in one and absent from the other.

:::example[RRF by hand]
BM25 returns `[A, D, E]`. Vector search returns `[C, D, A, B]`.

- A: 1/(60+1) + 1/(60+3) = 0.01639 + 0.01587 = **0.03227**
- D: 1/(60+2) + 1/(60+2) = **0.03226**
- C: 1/(60+1) = **0.01639** (only in the vector list)
- E: 1/(60+3) = **0.01587**
- B: 1/(60+4) = **0.01562**

Final order: A, D, C, E, B. C was the *top* vector result, but A and D appear in both lists and beat it.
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

Weights let you favour one retriever (say 1.0 for vector, 0.7 for BM25). Tune them on your eval set. The alternative is a *convex combination* of min-max-normalised scores (α × vector + (1 − α) × BM25), which can do better but needs tuning and is sensitive to score distributions. RRF is the robust default.

## Rerankers: cheap recall, then expensive precision

**Bi-encoders** (your embedding model) encode the query and the document *separately*. Document vectors are computed once at index time, so search is fast, but the query and the document never "see" each other. All the nuance has to survive compression into one vector each.

**Cross-encoders** take the query and a candidate *together* as one input (`[query] [SEP] [document]`) and output a relevance score. Every query token can attend to every document token, so they're much more accurate. But nothing can be precomputed: scoring 50 candidates means 50 transformer passes per query.

So you combine them in two stages: **retrieve the top 50 with fast hybrid search (aiming for high recall), then rerank to the top 5 with a cross-encoder (aiming for high precision).** You get cross-encoder quality at bi-encoder cost.

```python
from sentence_transformers import CrossEncoder

# English model; for Hindi or mixed corpora use a multilingual reranker such as "BAAI/bge-reranker-v2-m3"
reranker = CrossEncoder("cross-encoder/ms-marco-MiniLM-L-6-v2")

def rerank(query: str, candidates: list[dict], top_n: int = 5) -> list[dict]:
    scores = reranker.predict([(query, c["content"]) for c in candidates])
    ranked = sorted(zip(candidates, scores), key=lambda x: x[1], reverse=True)
    return [{**c, "rerank_score": float(s)} for c, s in ranked[:top_n]]
```

Options range from small open-source cross-encoders (tens of milliseconds for 50 pairs on a GPU, slower on CPU), to hosted rerank APIs, to an LLM reranking a list (most flexible, slowest and most expensive). Rerank scores also let you **drop** weak candidates below a threshold instead of always sending exactly five.

::video{id="Uh9bYiVrW_s" title="RAG But Better: Rerankers with Cohere AI — James Briggs"}

:::tip[Which metric moves?]
A reranker can't fix recall@50: if the right chunk isn't among the candidates, reordering won't conjure it. It improves **precision@5, MRR and nDCG**. If recall@50 is low, your problem is upstream (parsing, chunking, the query or the retriever), not ranking.
:::

## Query transformations

### History-aware query rewriting (what multi-turn chat needs)

In a conversation, the latest message is often meaningless on its own:

> User: What is the age limit for the Assistant Section Officer post?
> Assistant: *(answers from the rules)*
> User: **and for SC candidates?**

There are three ways to retrieve for that last message:

1. **Embed "and for SC candidates?" alone.** You retrieve anything about SC candidates, from any rule.
2. **Embed the whole history concatenated.** Better, but old topics dilute the vector, and it gets worse as the chat grows.
3. **Rewrite it into a standalone query** with a small, fast LLM call, then retrieve with the rewrite. The answering model still gets the history *and* the retrieved chunks.

Option 3 is **history-aware query rewriting** (LangChain calls its version `create_history_aware_retriever`). A good rewrite prompt:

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

The expected output is something like: `Age limit relaxation for SC candidates for the Assistant Section Officer post`.

Practical details:

- **Skip the rewrite on the first turn** (nothing to resolve), or when a cheap check says the message is already standalone.
- **Use a small model at temperature 0.** It's a short, well-specified task, and it adds a few hundred milliseconds, so watch TTFT.
- **Run it in parallel** with independent steps, such as your intent router, instead of one after the other.
- **Measure it:** build 30–50 multi-turn conversations with labelled relevant documents for the final turn, and compare recall@5 for (a) the raw message, (b) concatenated history and (c) the rewrite.

:::yourwork[MeitY: name it correctly]
What you built at MeitY passes the chat history along with the new question. That's **conversational memory**, not "context-aware retrieval", and certainly not *contextual retrieval* (below). If your pipeline rewrites the follow-up into a standalone query before searching, that's **history-aware query rewriting**. If it doesn't, that's your natural next improvement, and you can measure it with the three-way comparison above. Check your code before the interview and use whichever term is true.
:::

### Multi-query

Ask an LLM for 3–5 differently worded versions of the query, retrieve for each, and fuse the lists with RRF. This helps with vocabulary mismatch and ambiguous queries. It costs one LLM call plus N retrievals.

### HyDE (hypothetical document embeddings)

Ask an LLM to *write a plausible answer passage*, then embed **that** instead of the question. It works because an answer-shaped passage sits closer in embedding space to real answer passages than a short question does. The risks: the hypothetical answer can contain invented specifics that steer retrieval wrong, and it adds a full generation to the latency. It's less useful with embedding models that were trained on question-to-passage pairs.

### Decomposition

Split multi-part or multi-hop questions into sub-questions ("2019 rules for post X: age limit" and "2023 rules for post X: age limit"), retrieve for each, then answer with all the evidence. Iterative, agent-style retrieval generalises this: retrieve, read, decide what's missing, retrieve again. See [Agents and MCP](lesson:agents-mcp).

| Technique | Fixes | Cost | Risk |
|---|---|---|---|
| History-aware rewrite | Follow-ups in chat | 1 small LLM call | A bad rewrite drops the user's intent |
| Multi-query + RRF | Vocabulary mismatch, ambiguity | 1 LLM call + N searches | Latency; drift towards off-topic variants |
| HyDE | Short questions vs long passages | 1 generation | Hallucinated details bias retrieval |
| Decomposition | Comparisons, multi-hop questions | 1 LLM call + N searches | More complex orchestration |

## Contextual retrieval (Anthropic's technique)

**The problem:** chunks lose their context. A chunk saying *"The upper age limit is relaxable by 5 years for candidates of this category"* doesn't say which post, which rules or which category. Its embedding is vague, and BM25 can't match the post name because it isn't in the chunk.

**The technique**, from Anthropic's 2024 post *Introducing Contextual Retrieval*:

1. For each chunk, at index time, call an LLM with the **whole document** and the **chunk**, asking for a short context (around 50–100 tokens) that situates the chunk within the document.
2. **Prepend** that context to the chunk text.
3. Build **both** the embedding index ("contextual embeddings") and the BM25 index ("contextual BM25") from the contextualised text.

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

Example output, prepended before embedding: *"From the Recruitment Rules 2019 for the post of Assistant Section Officer, Schedule column 5 (age limit), describing relaxation for reserved categories."*

Anthropic reported that contextual embeddings cut the top-20 retrieval failure rate by about 35%, adding contextual BM25 brought that to about 49%, and adding reranking to about 67%, on their benchmarks. Treat those as their numbers, not guarantees for your corpus.

**The cost** is one LLM call per chunk, paid **once at index time**, not per query. Prompt caching makes it affordable: the whole document is the same, cached prefix for every chunk from that document, and only the chunk part changes.

**A cheaper variant you should try first:** prepend the document title and heading path ("Recruitment Rules 2019 > Schedule > Age limit") without any LLM call. With structure-aware chunking, that captures much of the benefit for free.

:::warning[Don't mix up the three "context" terms]
- **Contextual retrieval:** *document-side*, *index-time* enrichment of chunks.
- **Conversational memory:** passing chat history to the model at query time.
- **History-aware query rewriting:** *query-side*, *query-time* rewriting of follow-ups.

Using one name for another in an interview signals that you learnt the words from library docs. Getting them right signals depth.
:::

::video{id="tmiBae2goJM" title="The Best RAG Technique Yet? Anthropic's Contextual Retrieval Explained! — Prompt Engineering"}

## Metadata filtering

Some constraints aren't semantic: "the latest notification", "Ministry X only", "documents in Hindi", "what this user is allowed to see".

- **Get filters** from UI controls, user permissions (always), or an LLM that extracts them from the question with structured output, like `{"year": 2023, "doc_type": "notification"}`. That last pattern is sometimes called self-querying.
- **Apply them in the database query** (`WHERE`), not by asking the LLM to ignore documents.
- **Watch the ANN interaction:** filtering after an approximate index scan can return too few results. See [RAG I](lesson:rag-chunking-embeddings).
- **Validate extracted filters.** A wrongly extracted year silently returns nothing, so fall back to an unfiltered search when a filter returns no results.

## Parent-document retrieval at query time

If you indexed small child chunks with `parent_id` (see RAG I), at query time you retrieve children, map them to their parent sections, **de-duplicate** (three children of the same section should become one parent), and send parents until you reach your token budget. You get precise matching and enough context.

## Ordering context, and "lost in the middle"

Models use the beginning and end of a long context best. So:

- **Send fewer, better chunks:** rerank and apply a score threshold rather than always sending 10.
- **Put the most relevant chunk first.** Some teams put the second-best last, to use both "hot" ends.
- **Group chunks from the same document** in their original order, so the model reads coherent text.
- **Remove near-duplicates** (the same rule in two versions of a document), and prefer the latest version via metadata.

## Citations and grounding

Give every chunk an ID in the prompt, and require the model to cite them:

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

Then, in code:

- **Validate the citations:** every cited ID must exist, and an answer with no citations is suspect.
- **Show sources in the UI** with document, section and page, so users can verify.
- **Check faithfulness:** an LLM judge or an entailment model checks that each sentence is supported by its cited source. See [Evals: Metrics](lesson:evals-metrics).
- **Treat abstention as a feature.** "Not found" for an out-of-scope question is a *correct* answer, and your eval set should include such questions.

## The debugging playbook

**"Retrieval misses relevant documents. What do you try, in what order, and how do you know it helped?"**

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

1. **Measure first.** Build or extend a golden set of 50–100 queries with labelled relevant sources. Compute recall@5, recall@50 and MRR. Then **read 20 failures** and sort them into categories: identifier queries, follow-ups, jargon, multi-part questions, filters.
2. **Check the text exists.** Search the parsed text for the answer. If it's missing or mangled, fix parsing or OCR. Nothing downstream can fix this.
3. **Split representation from ranking.** If recall@50 is low, the right chunk isn't even a candidate. Fix the query, the chunks or the retriever. If recall@50 is high but recall@5 is low, it's a ranking problem, and a reranker is the answer.
4. **Match the fix to the failure category:** identifiers → BM25 hybrid; follow-ups → history-aware rewriting; jargon → hybrid, multi-query, or a better or fine-tuned embedding model; context-free chunks → heading prefixes or contextual retrieval; split answers → structure-aware or parent-child chunking; wrong versions → metadata filters.
5. **Change one thing at a time** and re-run the same eval set. Report per segment (Hindi vs English, follow-up vs first turn) so an average doesn't hide a regression.
6. **Check the cost side:** latency (p50 and p95) and cost per query for each added stage. A reranker that adds 400 ms for +2 points of recall may or may not be worth it.
7. **Confirm end to end.** Better retrieval should show up as better answer correctness and faithfulness, and eventually as online signals such as fewer thumbs-down and fewer rephrased questions.

:::interview[Retrieval misses relevant documents. What do you do?]
"First I make it measurable: a golden set of real queries labelled with the sources that answer them, and recall@5, recall@50 and MRR as a baseline. Then I read the failures and categorise them, because the fix depends on the cause.

I check that the answer exists in the parsed text, since parsing and OCR problems are common and nothing downstream can fix them. Then I separate representation from ranking. If recall@50 is low, the right chunk isn't even a candidate, so I work on the query and the index. Exact identifiers need BM25 in a hybrid with RRF. Follow-up questions need history-aware rewriting. Chunks that lose their context need heading prefixes or contextual retrieval. If recall@50 is fine but recall@5 is poor, it's ranking, and a cross-encoder reranker over the top 50 is the standard fix.

I change one thing at a time, re-run the same eval, look at segments as well as the average, and check the latency and cost each stage adds. Finally I confirm that answer quality improved end to end, not just the retrieval metrics."
:::

::video{id="TRjq7t2Ms5I" title="Building Production-Ready RAG Applications — Jerry Liu, AI Engineer"}

## Check yourself

:::question[Why does hybrid search beat pure vector search?]
BM25 and embeddings fail differently. BM25 nails exact terms like rule numbers, names and rare jargon but misses paraphrases; embeddings capture meaning and paraphrase but blur exact identifiers. Running both and fusing the rankings gives the union of their strengths, and in practice hybrid usually beats either alone for very little cost.
:::

:::question[How does reciprocal rank fusion work, and why not just add the scores?]
Each document gets the sum over retrievers of 1 / (k + rank), with k around 60 and ranks from 1. It uses ranks only, because BM25 scores are unbounded and cosine similarities are bounded, so their raw scores aren't comparable and shift per query. The k constant damps the top positions, so a document ranked well by both retrievers beats one ranked first by only one of them.
:::

:::question[What's the difference between a bi-encoder and a cross-encoder?]
A bi-encoder embeds the query and documents separately, so document vectors can be precomputed and search is fast, but the query and document never interact. A cross-encoder reads the query and a document together, so every token can attend across both, which is much more accurate but can't be precomputed. So we retrieve the top 50 with bi-encoders plus BM25, and rerank to the top 5 with a cross-encoder.
:::

:::question[If recall@50 is low, will a reranker help?]
No. A reranker only reorders the candidates it's given; if the relevant chunk isn't in the top 50, it can't bring it back. Low recall@50 is a representation problem: parsing, chunking, the query wording, or the retriever. Rerankers improve precision@k, MRR and nDCG when recall@50 is already good.
:::

:::question[How do you handle follow-up questions in a conversational RAG?]
I rewrite the latest message into a standalone query with a small, fast model at temperature 0, using the recent history, keeping identifiers verbatim and not answering. Retrieval uses the rewrite, while the answering model gets both the history and the retrieved chunks. I skip it on first turns, run it in parallel with the intent router, and measure recall against the raw message and the concatenated history.
:::

:::question[What is contextual retrieval, and how is it different from what you built at MeitY?]
Contextual retrieval is Anthropic's index-time technique: for each chunk, an LLM reads the whole document and writes a short context situating the chunk, which is prepended before building both the embedding and the BM25 index. It fixes chunks that lose their meaning out of context, and prompt caching makes the per-chunk calls affordable. What I built at MeitY was conversational memory: passing chat history at query time. Rewriting the follow-up into a standalone query would be history-aware query rewriting, which is a query-side technique and a different thing.
:::

:::question[When would you use HyDE, and what's the risk?]
When user questions are short and phrased very differently from the passages that answer them. Embedding a hypothetical answer passage lands closer to real answer passages than the question does. The risk is that the generated answer contains invented specifics that steer retrieval towards the wrong documents, and it adds a full generation to latency, so I'd only keep it if the eval showed a recall gain worth that cost.
:::

:::question[How do you make a RAG answer trustworthy?]
Give each retrieved chunk an ID with its document, section and page, instruct the model to cite IDs after each claim and to say it can't find the answer when the sources don't support one, then validate that cited IDs exist and show the sources in the UI. I measure faithfulness with a judge that checks each claim against its cited source, and I include unanswerable questions in the eval set so abstention is rewarded.
:::

:::question[How do you apply permissions in RAG?]
As a filter in the retrieval query itself, using access-control metadata stored on each chunk, such as tenant or allowed groups. Never by putting restricted documents in the prompt and asking the model not to use them. I also watch for the approximate-search-plus-filter problem, where a selective filter applied after the index scan returns too few results.
:::

## Say it out loud

1. Answer "retrieval misses relevant documents: what do you do, in what order, and how do you know it helped?" in under 3 minutes.
2. Explain RRF with a worked example on an imaginary whiteboard: two short ranked lists, the scores, the final order.
3. Explain the difference between contextual retrieval, conversational memory and history-aware query rewriting in 60 seconds.
