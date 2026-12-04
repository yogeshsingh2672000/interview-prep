---
title: "Flagship Build: RAG from Scratch, evaluate करें, फिर LangChain में दोबारा बनाएँ"
summary: Weeks 6–10 का Saturday build। एक retrieval-augmented QA system जो हाथ से लिखा जाए, असली eval harness से measure हो, production जैसा बने, फिर LangChain में दोबारा बनाकर compare किया जाए, और आख़िर में एक public repo बने जिसके numbers आप defend कर सकें।
source_hash: 758d5d282305
---

यह वो project है जो "आपने जो RAG system बनाया उसके बारे में बताइए" का जवाब विशेषणों की जगह numbers से देता है। आप इसे एक-एक Saturday करके बनाते हैं (हर बार 2 घंटे), और हर हफ़्ते का output अगले हफ़्ते के काम आता है। W10 के अंत तक आपके पास होगा:

- एक pinned public repo, जिसमें README, एक architecture diagram और एक results table हो;
- असली, reproducible numbers वाला एक resume bullet;
- पाँच interview stories, हर हफ़्ते की एक;
- यह first-hand समझ कि LangChain आपके लिए क्या करता है, क्योंकि पहले आप यह सब खुद लिख चुके होंगे।

Theory lessons में है: [LLMs कैसे काम करते हैं](lesson:llm-how-models-work), [LLMs in Practice](lesson:llm-in-practice), [RAG I](lesson:rag-chunking-embeddings), [RAG II](lesson:rag-retrieval-quality), [Evals I](lesson:evals-metrics) और [Evals II](lesson:evals-in-practice)। यह guide build के लिए है।

## Rules

1. **Code AI नहीं लिखेगा।** हर line आप लिखेंगे। जब कोई हिस्सा काम करने लगे, या जब आप 30 मिनट से अटके हों, तब Claude से उसे *review* करने या कोई concept समझाने को कह सकते हैं। अपना code paste करें और पूछें "इसमें क्या ग़लत है?", कभी "यह लिख दो" नहीं। पूरा मकसद यही है: इससे "AI ने लिखा और मैं समझा नहीं सकता" वाली समस्या ठीक होती है।
2. **W10 तक LangChain (या LlamaIndex, या Haystack) नहीं।** Plain Python, `numpy`, `psycopg`, आपकी अपनी classes। छोटी single-purpose libraries ठीक हैं: एक PDF parser, एक DOCX parser, local models के लिए `sentence-transformers`, गिनती के लिए `tiktoken`।
3. **हर chat और completion call के लिए अपना W5 वाला `LLMProvider` abstraction इस्तेमाल करें**, ताकि OpenAI, Anthropic और Bedrock को एक line में switch कर सकें और W9 में fallback जोड़ सकें।
4. **README का हर number repo की किसी script से आता है** जिसे कोई भी दोबारा चला सके। हाथ से type किए results नहीं।
5. **हर Saturday commit करें**, भले ही काम अधूरा हो, `JOURNAL.md` में एक छोटे note के साथ: आपने क्या बनाया, क्या टूटा, क्या फ़ैसला लिया और क्यों। यही file आपकी interview prep बन जाती है।
6. **Lesson का code reference है, source नहीं।** पहले अपना version लिखें, फिर compare करें।

## Corpus: क्या index करें

कुछ ऐसा चुनें जिसे आप **publish** कर सकें, जिसमें **असली structure** हो, और जिस पर expert हुए बिना आप **questions लिख सकें**।

**Recommended: PostgreSQL documentation।**

- **Licence:** एक permissive BSD-style licence, जो software के साथ documentation को भी cover करता है।
- **Formats:** HTML में उपलब्ध है (साफ़ headings, जो structure-aware chunking के लिए सही हैं) *और* एक single PDF के रूप में भी (parsing की असली तकलीफ़ें: tables, code blocks, page headers)।
- **Content:** घना है, जिसमें exact identifiers हैं जो BM25 को test करते हैं (`pg_stat_statements`, `work_mem`, `SERIALIZABLE`) और conceptual questions हैं जो embeddings को test करते हैं ("कोई query मेरा index इस्तेमाल क्यों नहीं करेगी?")।
- **Bonus:** यह आपके Phase 1 के SQL और database काम को पक्का करता है, और interviewers domain तुरंत समझ जाते हैं।

**Scope तय करें।** W6 में सारे 3,000 pages index न करें। 300–600 pages से शुरू करें, जैसे queries, data types, indexes, performance tips, concurrency control वाले chapters और `SELECT`/`CREATE INDEX` के reference pages। चाहें तो बाद में बढ़ाएँ।

| Alternative | Licence | इसे क्यों चुन सकते हैं |
|---|---|---|
| FastAPI docs | MIT (repo के साथ) | अच्छी headings वाला Markdown; छोटा |
| Kubernetes docs | CC BY 4.0 | बड़ा, structured, बहुत सारे identifiers |

**Corpus को खुद commit न करें।** `scripts/download_corpus.py` commit करें, जो एक **pinned version** fetch करता है (जैसे PostgreSQL के एक major version के docs), ताकि results reproducible रहें और repo छोटा रहे। इससे derive हुई कोई भी चीज़ publish करने से पहले licence file check करें।

**DOCX:** plan में PDF/DOCX लिखा है। Postgres docs का DOCX नहीं है, तो DOCX loader को चलाकर देखने के लिए 2–3 DOCX test fixtures खुद बनाएँ (किसी word processor से कुछ pages export करें)। **Hindi (optional stretch):** एक छोटा bilingual set तभी जोड़ें जब उसका licence redistribution allow करता हो; वरना उसे local रखें और git से बाहर।

## Architecture

```mermaid
flowchart LR
    subgraph Indexing["Indexing (scripts, offline)"]
        L["Loaders: HTML, PDF, DOCX"] --> CH["Chunkers: fixed, recursive, semantic"]
        CH --> EM["Embedder (batched, cached)"]
        EM --> PG[("Postgres + pgvector")]
        CH --> BM["BM25 index"]
    end
    subgraph Serving["Query time (FastAPI)"]
        U["User message + history"] --> RT["Intent router"]
        RT -->|question| RW["Query rewriter"]
        RT -->|"greeting or harmful"| ST["Static reply"]
        RW --> HY["Hybrid retrieve: vector + BM25 + RRF"]
        HY --> RR["Cross-encoder rerank"]
        RR --> GEN["Answer with citations, streamed"]
    end
    PG --> HY
    BM --> HY
    EV["Eval harness"] -.-> HY
    EV -.-> GEN
```

## Repo layout

```text
rag-from-scratch/
  README.md
  JOURNAL.md                 # weekly decisions and surprises (your interview notes)
  pyproject.toml
  .env.example               # API keys and DB URL placeholders, never real keys
  docker-compose.yml         # Postgres + pgvector
  scripts/
    download_corpus.py
    build_index.py           # parse -> chunk -> embed -> load, per chunker config
    inspect_chunks.py        # stats and random samples for a chunker
  rag/
    models.py                # Document, Section, Chunk, RetrievedChunk, Answer
    providers/               # your W5 LLMProvider (vendored or installed)
    ingest/
      loaders.py             # html, pdf, docx -> Document
      clean.py               # header/footer removal, de-hyphenation, whitespace
    chunking/
      base.py                # Chunker protocol
      fixed.py
      recursive.py
      semantic.py
    embed/
      embedder.py            # Embedder protocol, batching, cache by content hash
    store/
      schema.sql
      pg.py                  # insert, vector search
    retrieve/
      bm25.py
      fusion.py              # rrf()
      rerank.py
      rewrite.py
      pipeline.py            # RetrievalConfig + retrieve()
    generate/
      prompts.py
      answer.py              # build prompt, call provider, parse citations
    serve/
      api.py                 # FastAPI, SSE streaming
      router.py              # intent router
    obs/
      tracing.py             # spans, timings, tokens, cost
  evals/
    golden/questions.jsonl   # your hand-written golden set (publishable: you wrote it)
    golden/judge_labels.jsonl
    metrics.py
    run_retrieval_eval.py
    run_answer_eval.py
    run_latency_cost.py
    results/                 # committed CSV + markdown tables, one per run, dated
  tests/
  langchain_version/         # W10 only
```

## W6 · Ingestion और तीन chunkers

**पहले theory:** [LLMs कैसे काम करते हैं](lesson:llm-how-models-work) (tokens) और [RAG I](lesson:rag-chunking-embeddings) का chunking वाला हिस्सा।

### Goals

- HTML, PDF और DOCX को साफ़ `Document` objects में बदलें जो **अपना structure बनाए रखें**: section headings, heading path, page numbers।
- एक interface के पीछे **तीन chunkers** लिखें: overlap के साथ fixed-size, recursive, और semantic। Sizes को **tokens** में measure करें।
- Output को *देखें*: chunk statistics और random samples, किसी भी embedding से पहले।

### Steps

- [ ] Repo, `pyproject.toml`, `.env.example`, `.gitignore` (`data/` और `.env` को ignore करें), और `JOURNAL.md` बनाएँ।
- [ ] एक pinned docs version (HTML और PDF) के लिए `download_corpus.py` लिखें, जो `data/raw/` में save करे।
- [ ] `rag/models.py` में data model define करें (skeleton नीचे है)।
- [ ] HTML loader: heading tags (`h1`–`h4`) पर चलें, heading path के साथ `Section`s बनाएँ; code blocks और tables को text के रूप में रखें।
- [ ] PDF loader: page numbers के साथ हर page का text निकालें; बार-बार आने वाले headers और footers हटाएँ (वो lines जो ज़्यादातर pages पर आती हैं); line breaks पर टूटे hyphenation को ठीक करें।
- [ ] DOCX loader: heading styles वाले paragraphs sections बनते हैं; tables हर row की एक line बनती हैं, headers दोहराकर।
- [ ] हर loader से 10 random parsed sections print करें और **उन्हें पढ़ें**। समस्याएँ `JOURNAL.md` में note करें।
- [ ] `FixedSizeChunker(size_tokens, overlap_tokens)`।
- [ ] `RecursiveChunker(size_tokens, overlap_tokens, separators)`: RAG I वाले algorithm का आपका अपना implementation, tokens में measure करते हुए।
- [ ] `SemanticChunker(embed_fn, breakpoint_percentile)`: sentences में split करें, उन्हें embed करें, जहाँ पड़ोसियों के बीच similarity percentile threshold से नीचे गिरे वहाँ काटें, और maximum size enforce करें।
- [ ] हर chunk के साथ `doc_id`, `section_path`, `page`, `char_start`, `char_end` और `chunker` metadata हो। (Character offsets ही W8 के comparison को fair बनाते हैं।)
- [ ] `inspect_chunks.py`: हर chunker के लिए chunk count, token-length p50/p95/max, छोटे chunks की संख्या (50 tokens से कम), और 5 random chunks print करें।
- [ ] Unit tests: हर chunk maximum size के अंदर हो; overlap के बिना chunks जोड़ने पर section का text वापस बन जाए; कोई खाली chunk न हो।

### Skeletons

ये आपको shape देते हैं। Bodies आपकी हैं।

```python
# rag/models.py
from dataclasses import dataclass, field

@dataclass
class Section:
    doc_id: str
    heading_path: list[str]        # ["Indexes", "Index Types", "B-Tree"]
    text: str
    page: int | None = None
    char_start: int = 0            # offsets into the document's full text

@dataclass
class Document:
    doc_id: str
    title: str
    source_path: str
    sections: list[Section] = field(default_factory=list)

@dataclass
class Chunk:
    chunk_id: str                  # e.g. f"{chunker}:{doc_id}:{index}"
    doc_id: str
    text: str
    section_path: str              # "Indexes > Index Types > B-Tree"
    page: int | None
    char_start: int
    char_end: int
    chunker: str                   # "fixed-512-64", "recursive-512-64", "semantic-p90"
    n_tokens: int
```

```python
# rag/chunking/base.py
from typing import Protocol
from rag.models import Document, Chunk

class Chunker(Protocol):
    name: str
    def chunk(self, doc: Document) -> list[Chunk]: ...

def count_tokens(text: str) -> int:
    """One tokenizer for the whole project, so 'size 512' always means the same thing."""
    ...  # TODO: tiktoken encoding, created once

# rag/chunking/recursive.py
class RecursiveChunker:
    def __init__(self, size_tokens: int = 512, overlap_tokens: int = 64,
                 separators: tuple[str, ...] = ("\n\n", "\n", ". ", " ", "")):
        self.name = f"recursive-{size_tokens}-{overlap_tokens}"
        ...

    def chunk(self, doc: Document) -> list[Chunk]:
        # TODO: chunk each Section separately (never across sections),
        #       track char offsets, prefix nothing yet (heading prefixes are a W8 experiment)
        ...
```

### Definition of done

- `python scripts/build_index.py --chunker recursive-512-64 --dry-run` scoped corpus को parse करता है और तीनों chunkers के chunk statistics print करता है।
- आपने कम से कम 30 parsed sections और 30 chunks पढ़े हैं, और `JOURNAL.md` में कम से कम तीन parsing या chunking समस्याएँ लिखी हैं जो आपको मिलीं, और हर एक के बारे में आपने क्या किया।
- Tests pass होते हैं। सब कुछ commit है।

### इससे मिलने वाली interview story

"Ingestion और तीन chunkers मैंने खुद लिखे। पहली चीज़ जो मैंने सीखी वो यह कि chunking से ज़्यादा parsing मायने रखती है। Docs के PDF version में [समस्या: जैसे chunks के अंदर बार-बार आने वाले page headers और tables का cells की एक धारा में flatten हो जाना] था, तो मैंने [fix] किया। मैंने यह भी देखा कि recursive splitter अकेले heading वाले chunks बना रहा था, इसीलिए मैंने structure-aware options जोड़े।" *(इसे उससे बदलें जो आपको सच में मिला।)*

## W7 · Retrieval: embeddings, pgvector, BM25, RRF, reranker, rewriting

**पहले theory:** [RAG I](lesson:rag-chunking-embeddings) का embeddings और indexes वाला हिस्सा, और पूरा [RAG II](lesson:rag-retrieval-quality)।

### Goals

- Chunks को embed करके pgvector के साथ Postgres में store करें, HNSW index के साथ।
- BM25 खुद implement करें, उसे RRF से vector search के साथ fuse करें, और cross-encoder से rerank करें।
- अपने `LLMProvider` के ज़रिए history-aware query rewriting जोड़ें।
- हर retrieval choice को एक **config object** के पीछे रखें, ताकि W8 बिना code बदले combinations test कर सके।

### Steps

- [ ] `pgvector/pgvector` image के साथ `docker-compose.yml`; `schema.sql` में एक `chunks` table (हर chunker config के हर chunk की एक row) और एक HNSW index।
- [ ] `Embedder` protocol, जिसमें batched `embed(texts) -> np.ndarray` हो, L2-normalised output, और `(model, sha256(text))` key वाला on-disk cache ताकि दोबारा चलाने पर कोई cost न लगे।
- [ ] बाद में compare करने के लिए दो embedding models चुनें (एक API model, एक local open model)। हर model का नाम, dimensions और जो भी query/passage prefixes उसे चाहिए, वो record करें।
- [ ] `build_index.py` किसी दिए गए chunker config के लिए chunks और embeddings load करता है।
- [ ] Vector search: `ORDER BY embedding <=> %s LIMIT k`, जिसमें `hnsw.ef_search` configurable हो।
- [ ] आपकी अपनी `BM25` class (उन्हीं chunks पर fit करें; pickle से persist करें या start-up पर rebuild करें), एक ऐसे tokenizer के साथ जिसे आपने `pg_stat_statements` और `work_mem` जैसे identifiers पर test किया हो।
- [ ] `rrf(rankings, k=60, weights=None)` और RAG II के worked example वाला एक unit test।
- [ ] Top N candidates पर cross-encoder reranker, जो scores के साथ top M लौटाए।
- [ ] Query rewriter: `rewrite(question, history, provider) -> str`। जब history न हो तो इसे skip करें। Temperature 0, छोटा model।
- [ ] `retrieve(query, history, config) -> list[RetrievedChunk]`, हर stage का timing record करते हुए।
- [ ] एक CLI, `python -m rag.retrieve.pipeline "why is my index not used?"`, जो हर stage के scores के साथ top 5 print करे।

### Skeletons

```sql
-- rag/store/schema.sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS chunks (
    chunk_id        text PRIMARY KEY,
    chunker         text NOT NULL,
    doc_id          text NOT NULL,
    section_path    text,
    page            int,
    char_start      int NOT NULL,
    char_end        int NOT NULL,
    content         text NOT NULL,
    n_tokens        int NOT NULL,
    embedding_model text NOT NULL,
    embedding       vector(1024) NOT NULL   -- match your model's dimension
);

CREATE INDEX IF NOT EXISTS chunks_embedding_hnsw
    ON chunks USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64);
CREATE INDEX IF NOT EXISTS chunks_chunker_idx ON chunks (chunker, embedding_model);
```

Note: HNSW scan के बाद `chunker` से filter करने पर RAG I वाली too-few-results समस्या आती है। चूँकि आप chunkers compare करेंगे, या तो हर chunker config के लिए एक अलग table इस्तेमाल करें या इस corpus size पर exact search (बिना index) चलाएँ। दोनों ठीक हैं; जो चुना और क्यों चुना, वो लिख लें।

```python
# rag/retrieve/pipeline.py
from dataclasses import dataclass

@dataclass(frozen=True)
class RetrievalConfig:
    chunker: str = "recursive-512-64"
    embedding_model: str = "your-model-name"
    use_vector: bool = True
    use_bm25: bool = True
    rrf_k: int = 60
    bm25_weight: float = 1.0
    candidates: int = 50            # per retriever, before fusion
    rerank: bool = True
    rerank_top_n: int = 5
    rewrite: bool = True

@dataclass
class RetrievedChunk:
    chunk_id: str
    doc_id: str
    section_path: str
    content: str
    char_start: int
    char_end: int
    scores: dict[str, float]        # {"vector": .., "bm25": .., "rrf": .., "rerank": ..}

def retrieve(query: str, history: list[dict], config: RetrievalConfig, deps) -> list[RetrievedChunk]:
    """deps bundles the provider, embedder, db connection, bm25 index, reranker and tracer."""
    # 1. rewrite (if config.rewrite and history)
    # 2. vector top-N and/or BM25 top-N
    # 3. fuse with rrf() (or pass through if only one retriever is on)
    # 4. rerank to top-M (if config.rerank), else take the top-M fused results
    # 5. record timings per stage on the trace
    ...
```

```python
# rag/retrieve/rewrite.py
REWRITE_PROMPT = """Rewrite the user's latest message as a standalone search query.
- Resolve references using the conversation.
- Keep exact identifiers verbatim (function names, settings, error codes, SQL keywords).
- If it is already standalone, return it unchanged.
- Do not answer. Output only the query on one line.

<conversation>
{history}
</conversation>
<latest_message>{message}</latest_message>"""

def rewrite(message: str, history: list[dict], provider) -> str:
    if not history:
        return message
    ...  # TODO: format the last few turns, call provider (temperature 0), strip, fall back to message on error
```

### Definition of done

- CLI 10 test questions के लिए sensible top-5 results देता है, जिनमें 3 identifier-heavy हों (जहाँ BM25 को मदद करनी चाहिए) और 2 follow-ups हों (जहाँ rewriting को मदद करनी चाहिए)।
- आप सिर्फ़ `RetrievalConfig` से vector-only, BM25-only, hybrid, और reranking के साथ या बिना, switch कर सकते हैं।
- Worked example वाला RRF unit test pass होता है।
- `JOURNAL.md` में आपकी embedding model choice, index parameters और एक surprise record है।

### इससे मिलने वाली interview story

"Retrieval hybrid है: BM25 और pgvector दोनों 50-50 candidates लौटाते हैं, जिन्हें reciprocal rank fusion से fuse किया जाता है, फिर एक cross-encoder top 5 तक rerank करता है। BM25 और RRF मैंने खुद लिखे, इसलिए मैं समझा सकता हूँ कि rank fusion scores जोड़ने से बेहतर क्यों है। Follow-up questions पहले history-aware rewriting से गुज़रते हैं, क्योंकि अकेले 'and what about the default?' को embed करने से कुछ काम का retrieve नहीं होता।" *(अगला हफ़्ता इस description को एक measured claim में बदल देता है।)*

## W8 · Eval harness और results table

**पहले theory:** [Evals I](lesson:evals-metrics) और [Evals II](lesson:evals-in-practice)।

### Goals

- आपके लिखे 60–100 questions का एक **golden set**, source spans और छोटे reference answers के साथ labelled।
- हर configuration के लिए **retrieval metrics**: recall@5, recall@20, MRR, nDCG@10।
- **Answer metrics:** faithfulness और correctness, ऐसे LLM judges से जो **आपके अपने labels से calibrated** हों।
- **Results table:** 3 chunkers × (vector-only vs hybrid vs hybrid + rerank), और multi-turn subset के लिए rewriting on और off।

### Golden set बनाना

Questions खुद लिखें, docs पढ़कर। अगर candidates suggest करने के लिए LLM इस्तेमाल करते हैं, तो उन्हें `"source": "synthetic"` mark करें, हर एक review करें, और उन्हें set के एक-तिहाई से कम रखें।

| Slice | हिस्सा | Example | यह क्या test करता है |
|---|---|---|---|
| Single-section factual | लगभग 35% | "What is the default value of `random_page_cost`?" | Basic retrieval |
| Exact identifier | लगभग 15% | "What does `pg_stat_statements.track` control?" | BM25 का योगदान |
| Conceptual / paraphrased | लगभग 15% | "Why might Postgres ignore my index on a small table?" | Embeddings का योगदान |
| Multi-section | लगभग 10% | "Compare `READ COMMITTED` and `REPEATABLE READ` for phantom reads" | Chunking और top-k |
| Follow-up (2–3 turns) | लगभग 15% | Turn 1 `VACUUM` के बारे में, turn 2 "and how is it different from the full variant?" | Query rewriting |
| Unanswerable | लगभग 10% | कुछ ऐसा जो scoped chapters में cover नहीं है | Abstention |

हर record:

```json
{"id": "g-017", "slice": "identifier",
 "history": [],
 "question": "What does pg_stat_statements.track control?",
 "relevant_spans": [{"doc_id": "pgstatstatements", "char_start": 10234, "char_end": 10890}],
 "reference_answer": "Which statements are counted: top-level only, all including nested, or none.",
 "source": "handwritten"}
```

एक chunk relevant माना जाता है अगर उसका `[char_start, char_end)` उसी document के किसी gold span से overlap करे। इसीलिए आपने W6 में offsets रखे थे: **एक ही labels हर chunker के लिए काम करते हैं**।

### Steps

- [ ] Slice table के हिसाब से 60–100 golden questions लिखें, spans और reference answers के साथ। (इसे पूरे हफ़्ते में बाँट लें, रोज़ 15।)
- [ ] `evals/metrics.py`: recall@k, precision@k, MRR, nDCG@k (आपके लिखे हुए; Evals I के worked examples से check करें)।
- [ ] `run_retrieval_eval.py --configs all`: grid के हर `RetrievalConfig` और हर question के लिए top 20 retrieve करें, span overlap से relevance mark करें, और metrics निकालें। `results/retrieval_<date>.csv` और एक markdown table लिखें।
- [ ] Overall के साथ-साथ **per slice** भी report करें। Headline comparison (hybrid vs vector-only) के लिए एक paired bootstrap interval निकालें।
- [ ] `generate/answer.py`: RAG II वाला citation prompt; cited source IDs parse करें; validate करें कि वो exist करते हैं।
- [ ] दो judges: **faithfulness** (binary, Evals II वाले rubric के साथ) और **reference के मुकाबले correctness** (binary: key facts हैं, और कोई contradict नहीं करता)।
- [ ] **Judges को calibrate करें:** judge के verdicts देखने से *पहले* 40 answers खुद हाथ से label करें; TPR, TNR और kappa निकालें; उनमें से 20 पर judge prompt adjust करें और बाकी 20 पर report करें।
- [ ] सबसे अच्छे 2–3 retrieval configs पर `run_answer_eval.py`: faithfulness, correctness, और unanswerable slice पर abstention accuracy।
- [ ] Results table भरें और `JOURNAL.md` में तीन conclusions लिखें, हर एक किसी number से जुड़ा हुआ।

### Skeletons

```python
# evals/run_retrieval_eval.py
import itertools, json
from pathlib import Path

from evals.metrics import recall_at_k, reciprocal_rank, ndcg_at_k
from rag.retrieve.pipeline import RetrievalConfig, retrieve

def is_relevant(chunk, spans) -> bool:
    return any(chunk.doc_id == s["doc_id"] and chunk.char_start < s["char_end"] and s["char_start"] < chunk.char_end
               for s in spans)

def config_grid() -> list[RetrievalConfig]:
    chunkers = ["fixed-512-64", "recursive-512-64", "semantic-p90"]
    modes = [dict(use_bm25=False, rerank=False),     # vector only
             dict(use_bm25=True, rerank=False),      # hybrid
             dict(use_bm25=True, rerank=True)]       # hybrid + rerank
    return [RetrievalConfig(chunker=c, **m) for c, m in itertools.product(chunkers, modes)]

def evaluate(config: RetrievalConfig, questions: list[dict], deps) -> dict:
    rows = []
    for q in questions:
        results = retrieve(q["question"], q["history"], config, deps)
        flags = [is_relevant(r, q["relevant_spans"]) for r in results]
        ...  # TODO: per-question metrics; note that recall needs the number of relevant spans, not chunks
    ...  # TODO: aggregate overall and per slice; return a dict for the CSV row
```

### Results table (template)

| Chunker | Retrieval | Recall@5 | Recall@20 | MRR | nDCG@10 | Identifier slice R@5 | Follow-up slice R@5 | p50 retrieval ms |
|---|---|---|---|---|---|---|---|---|
| fixed-512-64 | vector | | | | | | | |
| fixed-512-64 | hybrid | | | | | | | |
| fixed-512-64 | hybrid + rerank | | | | | | | |
| recursive-512-64 | vector | | | | | | | |
| … | … | | | | | | | |

| सबसे अच्छे configs | Faithfulness | Correctness | Abstention accuracy | Judge TNR (आपके labels के मुकाबले) |
|---|---|---|---|---|
| | | | | |

### Definition of done

- Golden set commit है (60+ questions, हर slice मौजूद)।
- दोनों tables scripts से generate होती हैं और `evals/results/` में commit हैं।
- Judge calibration numbers (held-out labels पर TPR, TNR, kappa) record हैं।
- `JOURNAL.md` में तीन data-backed conclusions हैं, जैसे "identifier slice पर hybrid ने vector-only को R@5 में X points से हराया, paired interval [a, b] के साथ"। आपका data जो सच में दिखाए वही लिखें, "कोई फ़र्क नहीं" भी।

### इससे मिलने वाली interview story

यही वो हफ़्ता है जो project को credible बनाता है। "मैंने छह slices में [N] questions का golden set बनाया, character spans से labelled ताकि chunkers को fairly compare कर सकूँ। Hybrid retrieval ने recall@5 को [a] से [b] तक बढ़ाया, और लगभग सारा फ़ायदा identifier questions पर था, जो ठीक वही है जो BM25 को करना चाहिए। Reranking ने MRR को [c] से [d] तक पहुँचाया। मेरे faithfulness judge का मेरे अपने labels से agreement kappa [k] था, और rubric tight करने के बाद उसका TNR [t] था।" साथ में ईमानदार surprises: "मेरे data पर semantic chunking, recursive से बेहतर नहीं निकली।"

## W9 · Production concerns: streaming, caching, router, fallback, tracing

**पहले theory:** [LLMs in Practice](lesson:llm-in-practice) के streaming और caching sections, फिर [LLMs in Production](lesson:llm-production) और [LLM Safety और Observability](lesson:llm-safety-observability)।

### Goals

- **पहले measure करें:** W8 के सबसे अच्छे config के लिए p50/p95 TTFT, total latency और per query cost। यही आपका "before" है।
- Streaming, prompt caching, एक intent router, provider fallback और tracing जोड़ें, **एक-एक करके**, और हर एक के बाद measure करें।
- आख़िर में एक before/after table बनाएँ, और confirm करें कि answer quality नहीं गिरी (W8 का answer eval दोबारा चलाएँ)।

### Steps

- [ ] `obs/tracing.py`: एक `span()` context manager जो stage का नाम, duration, tokens in/out, cached tokens और cost record करे। हर trace को एक JSON line के रूप में लिखें। (चाहें तो बाद में इन्हें Langfuse पर भेजें; आपकी अपनी JSONL काफ़ी है।)
- [ ] `run_latency_cost.py`: golden questions को 3 बार replay करें, हर stage के लिए p50/p95 TTFT और total time निकालें, और token counts से per query cost। **Baseline record करें।**
- [ ] **Streaming:** server-sent events इस्तेमाल करने वाला एक FastAPI `/ask` endpoint; client पर TTFT measure करें।
- [ ] **Prompt caching:** answer prompt का order बदलें ताकि static हिस्सा (system instructions, citation rules, examples) पहले आए, हर request में byte-identical, और retrieved sources और question आख़िर में। Provider के usage fields में cache hits confirm करें। TTFT और cost फिर से measure करें।
- [ ] **Intent router:** एक small-model classifier (greeting / out-of-scope / harmful / question)। 100 realistic messages हाथ से label करें, जिनमें tricky mixed वाले भी हों; per-class confusion matrix, precision और recall report करें। निकालें: short-circuit हुआ हिस्सा × per full pipeline run cost − router की अपनी per message cost।
- [ ] **Provider fallback:** per-call timeouts, सिर्फ़ retryable errors (429, 5xx, timeouts) पर exponential backoff और jitter के साथ retries, फिर `LLMProvider` के ज़रिए दूसरे provider पर fallback। एक fake provider से failures inject करके इसे test करें।
- [ ] **Parallelism:** router और query rewrite को एक साथ चलाएँ (`asyncio.gather`)। बचत measure करें।
- [ ] Final configuration पर W8 का answer eval दोबारा चलाएँ ताकि साबित हो कि quality बनी रही।
- [ ] Before/after table भरें।

### Skeletons

```python
# rag/obs/tracing.py
import json, time, uuid
from contextlib import contextmanager
from pathlib import Path

class Trace:
    def __init__(self, question: str):
        self.id, self.question, self.spans = str(uuid.uuid4()), question, []

    @contextmanager
    def span(self, name: str, **attrs):
        record, start = {"name": name, **attrs}, time.perf_counter()
        try:
            yield record                      # callers add tokens_in, tokens_out, cost_usd, n_results...
        finally:
            record["ms"] = round((time.perf_counter() - start) * 1000, 1)
            self.spans.append(record)

    def save(self, path: Path = Path("traces.jsonl")) -> None:
        with path.open("a", encoding="utf-8") as f:
            f.write(json.dumps({"id": self.id, "question": self.question, "spans": self.spans}) + "\n")
```

```python
# rag/serve/api.py (shape only)
import json
from fastapi import FastAPI
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

app = FastAPI()

class AskRequest(BaseModel):
    question: str
    history: list[dict] = []

@app.post("/ask")
async def ask(req: AskRequest):
    async def events():
        # TODO: route -> (static reply) or (rewrite -> retrieve -> rerank -> stream answer)
        async for delta in answer_stream(req.question, req.history):   # your generator
            yield f"data: {json.dumps({'delta': delta})}\n\n"
        yield f"data: {json.dumps({'done': True, 'sources': []})}\n\n"
    return StreamingResponse(events(), media_type="text/event-stream")
```

```python
# rag/providers/fallback.py
import random, time

class RetryableError(Exception): ...      # map 429, 5xx and timeouts from each SDK to this
class AllProvidersFailed(Exception): ...

def complete_with_fallback(providers, request, retries: int = 2, base_delay: float = 0.5):
    errors = []
    for provider in providers:                       # e.g. [primary, secondary]
        for attempt in range(retries + 1):
            try:
                return provider.complete(request)    # provider enforces its own timeout
            except RetryableError as exc:
                errors.append((provider.name, attempt, repr(exc)))
                time.sleep(base_delay * 2 ** attempt + random.uniform(0, base_delay))
            # anything else (bad request, validation) propagates: retrying won't fix it
    raise AllProvidersFailed(errors)
```

```python
# evals/run_latency_cost.py (helper)
import math

def percentile(values: list[float], p: float) -> float:
    s = sorted(values)
    idx = (len(s) - 1) * p / 100
    lo, hi = math.floor(idx), math.ceil(idx)
    return s[lo] + (s[hi] - s[lo]) * (idx - lo)
```

### Before/after table (template)

| Version | p50 TTFT | p95 TTFT | p50 total | p95 total | Cost / query | Faithfulness | Notes |
|---|---|---|---|---|---|---|---|
| Baseline (W8 best, no streaming) | | | | | | | |
| + streaming | | | | | | | सिर्फ़ TTFT; total वही |
| + prompt caching | | | | | | | cache hit rate: |
| + router (realistic traffic mix पर) | | | | | | | % short-circuited: |
| + parallel router और rewrite | | | | | | | |

### Definition of done

- दोनों tables scripts से भरी जाती हैं, और raw traces local रखे जाते हैं।
- Router के पास एक labelled test set और per-class confusion matrix है, और आप cost का हिसाब बता सकते हैं।
- Fallback एक failing fake provider वाले test से demonstrate होता है।
- Final configuration पर faithfulness, W8 के number से noise की सीमा के अंदर है।

### इससे मिलने वाली interview story

यह "आपका RAG 8 seconds लेता है और बहुत महँगा है" वाला जवाब है, आपके अपने numbers के साथ: "मैंने tracing से per-stage latency measure की। Streaming से perceived latency घटकर [x] s के TTFT पर आ गई। Prompt को ऐसे restructure करने से कि static हिस्सा पहले आए, [y]% cache hit rate मिला, जिससे TTFT [z] और input cost [w] कम हुई। Router realistic traffic का [s]% short-circuit करता है, अपनी cost के बाद हर 1,000 messages पर [c] बचाता है, और असली questions पर उसका recall [r] है। Fallback backoff के साथ retry करता है, फिर उसी interface से provider बदल देता है।" इससे आपको MeitY वाला intent-router idea भी मिलता है, अब measured, जिसे आप ऐसे describe कर सकते हैं: "बाद में मैंने इसे ठीक से बनाया और measure किया"।

## W10 · LangChain / LangGraph में दोबारा बनाएँ, compare करें, README लिखें

**पहले theory:** LangGraph के graph model के लिए [Agents और MCP](lesson:agents-mcp)।

### Goals

- वही pipeline LangChain components से दोबारा बनाएँ (और routing और rewrite flow के लिए LangGraph), **वही corpus, chunk sizes, models और eval harness** इस्तेमाल करते हुए।
- ईमानदारी से compare करें: lines of code, eval scores, latency, और debug करना कितना आसान है।
- वो README लिखें जो repo को interview-ready बनाता है।

### Steps

- [ ] एक interface define करें जिसे दोनों versions implement करें, `answer(question, history) -> Answer(text, sources, trace)`, और W8 और W9 scripts को `--impl scratch|langchain` flag के साथ उस पर point करें।
- [ ] LangChain के document loaders और `RecursiveCharacterTextSplitter` से loaders और splitting। **इसे tokens measure करने के लिए configure करें** (tiktoken-based constructor), वरना आपका comparison fair नहीं है। यह default README में note करें।
- [ ] LangChain के Postgres/pgvector integration से vector store, उसी embedding model के साथ।
- [ ] Hybrid: `BM25Retriever` और vector retriever एक `EnsembleRetriever` में (जो weighted reciprocal rank fusion इस्तेमाल करता है)। इसके constant और weights को अपने वालों से check करें।
- [ ] Cross-encoder reranker को wrap करने वाले contextual-compression retriever से reranking।
- [ ] Routing और history-aware rewriting एक छोटे LangGraph graph के रूप में: `route → (static | rewrite → retrieve → generate)`।
- [ ] इस पर W8 के retrieval और answer evals और W9 की latency script चलाएँ।
- [ ] किसी line-counting tool से हर implementation की lines of code गिनें (tests और evals को छोड़कर)।
- [ ] हर एक के लिए लिखें कि "question g-017 के लिए model को ठीक-ठीक कौन सा prompt गया?" का जवाब ढूँढने में कितना समय लगा।
- [ ] हर वो default note करें जिसे आपको खोजना या override करना पड़ा, और ऐसे import paths जो tutorials से अलग हों (ये LangChain versions के बीच बदलते रहते हैं; जो version आपने pin किया उसके docs check करें)।
- [ ] README लिखें (structure नीचे है)। एक architecture diagram और दोनों results tables जोड़ें।
- [ ] Claude से README को सिर्फ़ clarity के लिए review करवाएँ, फिर हर वो sentence दोबारा लिखें जो आपकी आवाज़ में न लगे।
- [ ] GitHub पर repo pin करें। Resume bullet जोड़ें।

### Comparison table (template)

| | From scratch | LangChain / LangGraph |
|---|---|---|
| Lines of code (tests और evals को छोड़कर) | | |
| Recall@5 / MRR (वही golden set) | | |
| Faithfulness / correctness | | |
| p50 / p95 total latency | | |
| भेजा गया exact prompt ढूँढने में लगा समय | | |
| Defaults जिन्हें मुझे override करना पड़ा | — | |
| Production में मैं क्या इस्तेमाल करूँगा, और क्यों | | |

### README structure

1. **यह क्या है:** दो sentences, और headline numbers।
2. **Architecture:** diagram और हर stage पर एक paragraph।
3. **Results:** W8 की retrieval table, answer-quality table, और W9 की before/after table, sample sizes के साथ और हर एक को reproduce करने का तरीका।
4. **Design decisions और trade-offs:** chunker choice, hybrid और RRF, reranker, rewriting, router, caching, fallback। हर एक के लिए: क्या, क्यों, और वो number जिसने इसे justify किया।
5. **Eval methodology:** golden-set की बनावट, span labelling, judges और उनका calibration, limitations (एक ही annotator, corpus का scope)।
6. **From scratch vs LangChain:** comparison table और आपने क्या सीखा।
7. **इसे कैसे चलाएँ:** docker-compose, `.env`, index build करें, evals चलाएँ, API start करें।
8. **आगे मैं क्या करूँगा:** contextual retrieval, एक embedding fine-tune, Hindi documents, online feedback।

इसे खुद लिखें। कोई emoji bullet lists नहीं, और कोई "why developers love this" नहीं। Interviewers इसे पढ़ेंगे और इसके हर claim के बारे में पूछेंगे।

### Definition of done

- Repo public और pinned है, README पूरा है, और हर number एक script से reproducible है।
- दोनों implementations एक ही eval run pass करते हैं, और comparison table भरी हुई है।
- आप बिना notes के architecture whiteboard पर बना सकते हैं और किसी भी file को walk through कर सकते हैं।

### इससे मिलने वाली interview story

"मैंने पहले RAG from scratch बनाया, फिर उसे LangChain और LangGraph में दोबारा बनाया और एक ही eval set पर दोनों को compare किया। Defaults match करने के बाद framework version में [x]% कम code था और quality [similar या अलग] थी। जैसे, उसका recursive splitter characters measure करता है, जब तक आप tokens configure न करें। लेकिन debugging [धीमी या तेज़] थी, क्योंकि [कारण]। Production में मैं [choice] करूँगा, और मुझे ठीक-ठीक पता है कि framework अंदर क्या कर रहा है क्योंकि हर हिस्सा मैं खुद लिख चुका हूँ।" यही "क्या आप सच में समझते हैं कि LangChain क्या करता है?" का पक्का जवाब है।

## W10 के बाद: resume bullet

सिर्फ़ तब, जब numbers मौजूद हों, इस shape में:

> **RAG from scratch (Python, PostgreSQL/pgvector, FastAPI):** hybrid BM25 + vector retrieval with reciprocal rank fusion and cross-encoder reranking, evaluated on a [N]-question golden set (recall@5 [a] → [b] vs vector-only); streaming, prompt caching and an intent router cut p95 latency [x] → [y] s and cost per query by [z]%. Rebuilt in LangChain/LangGraph for comparison.

हर bracket में `evals/results/` से एक असली number जाता है, वरना वो clause हट जाता है।

## अगर आप पीछे रह जाएँ

- **एक Saturday छूट गया?** Plan के मुताबिक schedule एक हफ़्ता आगे खिसका दें। W8 skip न करें: evals ही असली मकसद हैं।
- **किसी हफ़्ते में समय कम है?** Scope कम करें, rigour नहीं: तीन की जगह दो chunkers, 100 की जगह 60 golden questions, एक embedding model। ईमानदार numbers वाली छोटी table, अंदाज़ों वाली बड़ी table से बेहतर है।
- **किसी bug पर 30 मिनट से ज़्यादा अटके हैं?** लिखें कि आपको क्या expect था और क्या हुआ, फिर Claude से समझाने को कहें, fix करने को नहीं। Bug और fix को `JOURNAL.md` में डालें। यह एक interview story है ("सबसे मुश्किल bug जो मुझे मिला")।
