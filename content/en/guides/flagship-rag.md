---
title: "Flagship Build: RAG from Scratch, Evaluated, then Rebuilt in LangChain"
summary: The Saturday build for weeks 6–10. A retrieval-augmented QA system written by hand, measured with a real eval harness, made production-shaped, then rebuilt in LangChain and compared, ending in a public repo with numbers you can defend.
---

This is the project that answers "tell me about a RAG system you built" with numbers instead of adjectives. You build it one Saturday at a time (2 hours each), and each week's output feeds the next. By the end of W10 you'll have:

- a pinned public repo with a README, an architecture diagram and a results table;
- a resume bullet with real, reproducible numbers;
- five interview stories, one per week;
- first-hand knowledge of what LangChain does for you, because you'll have written all of it yourself first.

The theory lives in the lessons: [How LLMs Work](lesson:llm-how-models-work), [LLMs in Practice](lesson:llm-in-practice), [RAG I](lesson:rag-chunking-embeddings), [RAG II](lesson:rag-retrieval-quality), [Evals I](lesson:evals-metrics) and [Evals II](lesson:evals-in-practice). This guide is the build.

## The rules

1. **No AI writing the code.** You write every line. When a piece works, or when you've been stuck for 30 minutes, you may ask Claude to *review* it or explain a concept. Paste in your code and ask "what's wrong with this?", never "write this". This is the whole point: it fixes "AI wrote it and I can't explain it".
2. **No LangChain (or LlamaIndex, or Haystack) until W10.** Plain Python, `numpy`, `psycopg`, your own classes. Small single-purpose libraries are fine: a PDF parser, a DOCX parser, `sentence-transformers` for local models, `tiktoken` for counting.
3. **Use your W5 `LLMProvider` abstraction** for every chat and completion call, so you can switch OpenAI, Anthropic and Bedrock in one line and add fallback in W9.
4. **Every number in the README comes from a script in the repo** that anyone can re-run. No hand-typed results.
5. **Commit every Saturday**, even if it's unfinished, with a short note in `JOURNAL.md`: what you built, what broke, what you decided and why. That file becomes your interview prep.
6. **The lesson code is a reference, not a source.** Write your version first, then compare.

## The corpus: what to index

Pick something you can **publish**, that has **real structure**, and that you can **write questions about** without being an expert.

**Recommended: the PostgreSQL documentation.**

- **Licence:** a permissive BSD-style licence that covers the documentation as well as the software.
- **Formats:** available as HTML (clean headings, which suit structure-aware chunking) *and* as a single PDF (realistic parsing pain: tables, code blocks, page headers).
- **Content:** dense, with exact identifiers that test BM25 (`pg_stat_statements`, `work_mem`, `SERIALIZABLE`) and conceptual questions that test embeddings ("why would a query not use my index?").
- **Bonus:** it reinforces your Phase 1 SQL and database work, and interviewers instantly understand the domain.

**Scope it.** Don't index all 3,000 pages in W6. Start with 300–600 pages, for example the chapters on queries, data types, indexes, performance tips, concurrency control and the `SELECT`/`CREATE INDEX` reference pages. Grow later if you want.

| Alternative | Licence | Why you might pick it |
|---|---|---|
| FastAPI docs | MIT (with the repo) | Markdown with good headings; smaller |
| Kubernetes docs | CC BY 4.0 | Large, structured, lots of identifiers |

**Don't commit the corpus itself.** Commit `scripts/download_corpus.py`, which fetches a **pinned version** (for example the docs for one major PostgreSQL version), so results are reproducible and the repo stays small. Check the licence file before publishing anything derived from it.

**DOCX:** the plan says PDF/DOCX. Postgres docs have no DOCX, so create 2–3 DOCX test fixtures yourself (export a few pages with a word processor) just to exercise the DOCX loader. **Hindi (optional stretch):** add a small bilingual set only if its licence allows redistribution; otherwise keep it local and out of git.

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

## W6 · Ingestion and three chunkers

**Theory first:** [How LLMs Work](lesson:llm-how-models-work) (tokens) and the chunking half of [RAG I](lesson:rag-chunking-embeddings).

### Goals

- Turn HTML, PDF and DOCX into clean `Document` objects that **keep their structure**: section headings, heading path, page numbers.
- Write **three chunkers** behind one interface: fixed-size with overlap, recursive, and semantic. Measure sizes in **tokens**.
- *See* the output: chunk statistics and random samples, before any embedding happens.

### Steps

- [ ] Create the repo, `pyproject.toml`, `.env.example`, `.gitignore` (ignore `data/` and `.env`), and `JOURNAL.md`.
- [ ] Write `download_corpus.py` for a pinned docs version (HTML and the PDF), saving to `data/raw/`.
- [ ] Define the data model in `rag/models.py` (skeleton below).
- [ ] HTML loader: walk the heading tags (`h1`–`h4`), build `Section`s with a heading path; keep code blocks and tables as text.
- [ ] PDF loader: extract text per page with page numbers; strip repeated headers and footers (lines that appear on most pages); fix hyphenation across line breaks.
- [ ] DOCX loader: paragraphs with heading styles become sections; tables become one line per row with headers repeated.
- [ ] Print 10 random parsed sections from each loader and **read them**. Note problems in `JOURNAL.md`.
- [ ] `FixedSizeChunker(size_tokens, overlap_tokens)`.
- [ ] `RecursiveChunker(size_tokens, overlap_tokens, separators)`: your own implementation of the algorithm in RAG I, measuring in tokens.
- [ ] `SemanticChunker(embed_fn, breakpoint_percentile)`: split into sentences, embed them, cut where the similarity between neighbours drops below the percentile threshold, enforce a maximum size.
- [ ] Every chunk carries `doc_id`, `section_path`, `page`, `char_start`, `char_end` and `chunker` metadata. (Character offsets are what make the W8 comparison fair.)
- [ ] `inspect_chunks.py`: for each chunker, print the chunk count, token-length p50/p95/max, the number of tiny chunks (under 50 tokens), and 5 random chunks.
- [ ] Unit tests: every chunk is at most the maximum size; concatenating chunks without overlap reproduces the section text; no empty chunks.

### Skeletons

These give you the shape. The bodies are yours.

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

- `python scripts/build_index.py --chunker recursive-512-64 --dry-run` parses the scoped corpus and prints chunk statistics for all three chunkers.
- You've read at least 30 parsed sections and 30 chunks, and `JOURNAL.md` lists at least three parsing or chunking problems you found and what you did about each.
- Tests pass. Everything is committed.

### The interview story it gives you

"I wrote the ingestion and three chunkers myself. The first thing I learnt was that parsing matters more than chunking. The PDF version of the docs had [problem: e.g. repeated page headers inside chunks and tables flattened into a stream of cells], so I [fix]. I also saw the recursive splitter produce orphan heading chunks, which is why I added structure-aware options." *(Replace with what you actually found.)*

## W7 · Retrieval: embeddings, pgvector, BM25, RRF, reranker, rewriting

**Theory first:** the embeddings and indexes half of [RAG I](lesson:rag-chunking-embeddings), and all of [RAG II](lesson:rag-retrieval-quality).

### Goals

- Embed and store chunks in Postgres with pgvector, with an HNSW index.
- Implement BM25 yourself, fuse it with vector search using RRF, and rerank with a cross-encoder.
- Add history-aware query rewriting through your `LLMProvider`.
- Put every retrieval choice behind a **config object**, so W8 can test combinations without code changes.

### Steps

- [ ] `docker-compose.yml` with the `pgvector/pgvector` image; `schema.sql` with a `chunks` table (one row per chunk per chunker config) and an HNSW index.
- [ ] `Embedder` protocol with a batched `embed(texts) -> np.ndarray`, L2-normalised output, and an on-disk cache keyed by `(model, sha256(text))` so re-runs cost nothing.
- [ ] Choose two embedding models to compare later (one API model, one local open model). Record each model's name, dimensions and any query/passage prefixes it requires.
- [ ] `build_index.py` loads chunks plus embeddings for a given chunker config.
- [ ] Vector search: `ORDER BY embedding <=> %s LIMIT k`, with `hnsw.ef_search` configurable.
- [ ] Your own `BM25` class (fit on the same chunks; persist with pickle or rebuild at start-up), with a tokenizer you've tested on identifiers like `pg_stat_statements` and `work_mem`.
- [ ] `rrf(rankings, k=60, weights=None)` plus a unit test using the worked example from RAG II.
- [ ] Cross-encoder reranker over the top N candidates, returning the top M with scores.
- [ ] Query rewriter: `rewrite(question, history, provider) -> str`. Skip it when there's no history. Temperature 0, small model.
- [ ] `retrieve(query, history, config) -> list[RetrievedChunk]`, recording timing for each stage.
- [ ] A CLI, `python -m rag.retrieve.pipeline "why is my index not used?"`, that prints the top 5 with their scores from each stage.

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

Note: filtering by `chunker` after an HNSW scan has the too-few-results problem from RAG I. Since you'll compare chunkers, either use one table per chunker config or run exact search (no index) at this corpus size. Both are fine; write down which one you chose and why.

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

- The CLI returns sensible top-5 results for 10 test questions, including 3 identifier-heavy ones (where BM25 should help) and 2 follow-ups (where rewriting should help).
- You can switch vector-only, BM25-only, hybrid, and with or without reranking, using only `RetrievalConfig`.
- The RRF unit test passes using the worked example.
- `JOURNAL.md` records your embedding model choice, the index parameters and one surprise.

### The interview story it gives you

"Retrieval is hybrid: BM25 and pgvector each return 50 candidates, fused with reciprocal rank fusion, then a cross-encoder reranks to the top 5. I wrote BM25 and RRF myself, so I can explain why rank fusion beats adding scores. Follow-up questions go through history-aware rewriting first, because embedding 'and what about the default?' alone retrieves nothing useful." *(Next week turns this from a description into a measured claim.)*

## W8 · The eval harness and the results table

**Theory first:** [Evals I](lesson:evals-metrics) and [Evals II](lesson:evals-in-practice).

### Goals

- A **golden set** of 60–100 questions written by you, labelled with source spans and short reference answers.
- **Retrieval metrics** for every configuration: recall@5, recall@20, MRR, nDCG@10.
- **Answer metrics:** faithfulness and correctness, from LLM judges **calibrated against your own labels**.
- **The results table:** 3 chunkers × (vector-only vs hybrid vs hybrid + rerank), plus rewriting on and off for the multi-turn subset.

### Building the golden set

Write the questions yourself, by reading the docs. If you use an LLM to propose candidates, mark them `"source": "synthetic"`, review every one, and keep them under a third of the set.

| Slice | Share | Example | What it tests |
|---|---|---|---|
| Single-section factual | about 35% | "What is the default value of `random_page_cost`?" | Basic retrieval |
| Exact identifier | about 15% | "What does `pg_stat_statements.track` control?" | BM25's contribution |
| Conceptual / paraphrased | about 15% | "Why might Postgres ignore my index on a small table?" | Embeddings' contribution |
| Multi-section | about 10% | "Compare `READ COMMITTED` and `REPEATABLE READ` for phantom reads" | Chunking and top-k |
| Follow-up (2–3 turns) | about 15% | Turn 1 about `VACUUM`, turn 2 "and how is it different from the full variant?" | Query rewriting |
| Unanswerable | about 10% | Something the scoped chapters don't cover | Abstention |

Each record:

```json
{"id": "g-017", "slice": "identifier",
 "history": [],
 "question": "What does pg_stat_statements.track control?",
 "relevant_spans": [{"doc_id": "pgstatstatements", "char_start": 10234, "char_end": 10890}],
 "reference_answer": "Which statements are counted: top-level only, all including nested, or none.",
 "source": "handwritten"}
```

A chunk counts as relevant if its `[char_start, char_end)` overlaps a gold span in the same document. That's why you kept offsets in W6: the **same labels work for every chunker**.

### Steps

- [ ] Write 60–100 golden questions following the slice table, with spans and reference answers. (Spread this across the week, 15 a day.)
- [ ] `evals/metrics.py`: recall@k, precision@k, MRR, nDCG@k (written by you; check them against the worked examples in Evals I).
- [ ] `run_retrieval_eval.py --configs all`: for each `RetrievalConfig` in the grid and each question, retrieve the top 20, mark relevance by span overlap, and compute the metrics. Write `results/retrieval_<date>.csv` and a markdown table.
- [ ] Report **per slice** as well as overall. Compute a paired bootstrap interval for the headline comparison (hybrid vs vector-only).
- [ ] `generate/answer.py`: the citation prompt from RAG II; parse cited source IDs; validate that they exist.
- [ ] Two judges: **faithfulness** (binary, with the rubric from Evals II) and **correctness against the reference** (binary: has the key facts, contradicts none).
- [ ] **Calibrate the judges:** hand-label 40 answers yourself *before* looking at the judge's verdicts; compute TPR, TNR and kappa; adjust the judge prompt on 20 of them and report on the other 20.
- [ ] `run_answer_eval.py` on the best 2–3 retrieval configs: faithfulness, correctness, abstention accuracy on the unanswerable slice.
- [ ] Fill in the results table and write three conclusions in `JOURNAL.md`, each tied to a number.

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

### The results table (template)

| Chunker | Retrieval | Recall@5 | Recall@20 | MRR | nDCG@10 | Identifier slice R@5 | Follow-up slice R@5 | p50 retrieval ms |
|---|---|---|---|---|---|---|---|---|
| fixed-512-64 | vector | | | | | | | |
| fixed-512-64 | hybrid | | | | | | | |
| fixed-512-64 | hybrid + rerank | | | | | | | |
| recursive-512-64 | vector | | | | | | | |
| … | … | | | | | | | |

| Best configs | Faithfulness | Correctness | Abstention accuracy | Judge TNR (vs your labels) |
|---|---|---|---|---|
| | | | | |

### Definition of done

- The golden set is committed (60+ questions, every slice represented).
- Both tables are generated by scripts and committed under `evals/results/`.
- Judge calibration numbers (TPR, TNR, kappa on the held-out labels) are recorded.
- `JOURNAL.md` has three data-backed conclusions, such as "hybrid beat vector-only on the identifier slice by X points of R@5, with a paired interval of [a, b]". Use whatever your data actually shows, including "no difference".

### The interview story it gives you

This is the week that makes the project credible. "I built a golden set of [N] questions across six slices, labelled with character spans so I could compare chunkers fairly. Hybrid retrieval improved recall@5 from [a] to [b], almost all of it on identifier questions, which is exactly what BM25 should do. Reranking moved MRR from [c] to [d]. My faithfulness judge agreed with my own labels with kappa [k], and its TNR was [t] after I tightened the rubric." Plus the honest surprises: "semantic chunking didn't beat recursive on my data."

## W9 · Production concerns: streaming, caching, router, fallback, tracing

**Theory first:** the streaming and caching sections of [LLMs in Practice](lesson:llm-in-practice), then [LLMs in Production](lesson:llm-production) and [LLM Safety and Observability](lesson:llm-safety-observability).

### Goals

- **Measure first:** p50/p95 TTFT, total latency and cost per query for the W8 best config. This is your "before".
- Add streaming, prompt caching, an intent router, provider fallback and tracing, **one at a time**, measuring after each.
- Finish with a before/after table, and confirm that answer quality didn't drop (re-run the W8 answer eval).

### Steps

- [ ] `obs/tracing.py`: a `span()` context manager recording stage name, duration, tokens in/out, cached tokens and cost. Write each trace as one JSON line. (Optionally send them to Langfuse later; your own JSONL is enough.)
- [ ] `run_latency_cost.py`: replay the golden questions 3 times, compute p50/p95 TTFT and total time per stage, and cost per query from the token counts. **Record the baseline.**
- [ ] **Streaming:** a FastAPI `/ask` endpoint using server-sent events; measure TTFT at the client.
- [ ] **Prompt caching:** reorder the answer prompt so the static part (system instructions, citation rules, examples) comes first, byte-identical across requests, with retrieved sources and the question last. Confirm cache hits in the provider's usage fields. Measure TTFT and cost again.
- [ ] **Intent router:** a small-model classifier (greeting / out-of-scope / harmful / question). Hand-label 100 realistic messages, including tricky mixed ones; report the per-class confusion matrix, precision and recall. Compute the share short-circuited × cost per full pipeline run − the router's own cost per message.
- [ ] **Provider fallback:** per-call timeouts, retries with exponential backoff and jitter on retryable errors only (429, 5xx, timeouts), then fall back to a second provider through `LLMProvider`. Test it by injecting failures with a fake provider.
- [ ] **Parallelism:** run the router and the query rewrite concurrently (`asyncio.gather`). Measure the saving.
- [ ] Re-run the W8 answer eval on the final configuration to prove quality held.
- [ ] Fill in the before/after table.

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

### The before/after table (template)

| Version | p50 TTFT | p95 TTFT | p50 total | p95 total | Cost / query | Faithfulness | Notes |
|---|---|---|---|---|---|---|---|
| Baseline (W8 best, no streaming) | | | | | | | |
| + streaming | | | | | | | TTFT only; total unchanged |
| + prompt caching | | | | | | | cache hit rate: |
| + router (on realistic traffic mix) | | | | | | | % short-circuited: |
| + parallel router and rewrite | | | | | | | |

### Definition of done

- Both tables are filled by scripts, with raw traces kept locally.
- The router has a labelled test set and a per-class confusion matrix, and you can state the cost maths.
- Fallback is demonstrated by a test with a failing fake provider.
- Faithfulness on the final configuration is within noise of the W8 number.

### The interview story it gives you

This is the "your RAG takes 8 seconds and costs too much" answer, with your own numbers: "I measured per-stage latency with tracing. Streaming cut perceived latency to the TTFT of [x] s. Restructuring the prompt so the static part comes first gave a [y]% cache hit rate, cutting TTFT by [z] and input cost by [w]. The router short-circuits [s]% of realistic traffic, saving [c] per 1,000 messages after its own cost, with recall on real questions of [r]. Fallback retries with backoff, then switches provider through the same interface." It also gives you the MeitY intent-router idea, now measured, which you can describe as "I later built and measured this properly".

## W10 · Rebuild in LangChain / LangGraph, compare, write the README

**Theory first:** [Agents and MCP](lesson:agents-mcp) for LangGraph's graph model.

### Goals

- Rebuild the same pipeline with LangChain components (and LangGraph for the routing and rewrite flow), using the **same corpus, chunk sizes, models and eval harness**.
- Compare honestly: lines of code, eval scores, latency, and how easy it is to debug.
- Write the README that makes the repo interview-ready.

### Steps

- [ ] Define one interface both versions implement, `answer(question, history) -> Answer(text, sources, trace)`, and point the W8 and W9 scripts at it with a `--impl scratch|langchain` flag.
- [ ] Loaders and splitting with LangChain's document loaders and `RecursiveCharacterTextSplitter`. **Configure it to measure tokens** (the tiktoken-based constructor), or your comparison isn't fair. Note this default in the README.
- [ ] Vector store through LangChain's Postgres/pgvector integration, with the same embedding model.
- [ ] Hybrid: `BM25Retriever` plus the vector retriever in an `EnsembleRetriever` (which uses weighted reciprocal rank fusion). Check its constant and weights against yours.
- [ ] Reranking with a contextual-compression retriever wrapping a cross-encoder reranker.
- [ ] Routing and history-aware rewriting as a small LangGraph graph: `route → (static | rewrite → retrieve → generate)`.
- [ ] Run the W8 retrieval and answer evals and the W9 latency script against it.
- [ ] Count lines of code for each implementation (excluding tests and evals) with a line-counting tool.
- [ ] Write down, for each, how long it took to answer "what exact prompt went to the model for question g-017?"
- [ ] Note every default you had to discover or override, and any import paths that differ from tutorials (they move between LangChain versions; check the docs for the version you pinned).
- [ ] Write the README (structure below). Add an architecture diagram and both results tables.
- [ ] Ask Claude to review the README for clarity only, then rewrite any sentence that doesn't sound like you.
- [ ] Pin the repo on GitHub. Add the resume bullet.

### The comparison table (template)

| | From scratch | LangChain / LangGraph |
|---|---|---|
| Lines of code (excluding tests and evals) | | |
| Recall@5 / MRR (same golden set) | | |
| Faithfulness / correctness | | |
| p50 / p95 total latency | | |
| Time to find the exact prompt sent | | |
| Defaults I had to override | — | |
| What I'd use in production, and why | | |

### README structure

1. **What it is:** two sentences, and the headline numbers.
2. **Architecture:** the diagram and a paragraph per stage.
3. **Results:** the W8 retrieval table, the answer-quality table, and the W9 before/after table, with sample sizes and how to reproduce each.
4. **Design decisions and trade-offs:** chunker choice, hybrid and RRF, reranker, rewriting, router, caching, fallback. Each one: what, why, and the number that justified it.
5. **Eval methodology:** golden-set composition, span labelling, judges and their calibration, limitations (single annotator, corpus scope).
6. **From scratch vs LangChain:** the comparison table and what you learnt.
7. **How to run it:** docker-compose, `.env`, build the index, run evals, start the API.
8. **What I'd do next:** contextual retrieval, an embedding fine-tune, Hindi documents, online feedback.

Write it yourself. No emoji bullet lists, and no "why developers love this". Interviewers will read it and ask about every claim in it.

### Definition of done

- The repo is public and pinned, the README is complete, and every number is reproducible from a script.
- Both implementations pass the same eval run, and the comparison table is filled in.
- You can whiteboard the architecture and walk through any file without notes.

### The interview story it gives you

"I built RAG from scratch first, then rebuilt it in LangChain and LangGraph and compared them on the same eval set. The framework version was [x]% less code and [similar or different] in quality once I matched the defaults. For example, its recursive splitter measures characters unless you configure tokens. But debugging was [slower or faster], because [reason]. In production I'd [choice], and I know exactly what the framework is doing underneath because I've written each piece myself." This is the definitive answer to "do you actually understand what LangChain does?"

## After W10: the resume bullet

Only once the numbers exist, in this shape:

> **RAG from scratch (Python, PostgreSQL/pgvector, FastAPI):** hybrid BM25 + vector retrieval with reciprocal rank fusion and cross-encoder reranking, evaluated on a [N]-question golden set (recall@5 [a] → [b] vs vector-only); streaming, prompt caching and an intent router cut p95 latency [x] → [y] s and cost per query by [z]%. Rebuilt in LangChain/LangGraph for comparison.

Every bracket gets a real number from `evals/results/`, or the clause goes.

## If you fall behind

- **Lost a Saturday?** Push the schedule back a week, as the plan says. Don't skip W8: the evals are the point.
- **Short on time within a week?** Cut scope, not rigour: two chunkers instead of three, 60 golden questions instead of 100, one embedding model. A smaller table with honest numbers beats a big one with guesses.
- **Stuck on a bug for over 30 minutes?** Write down what you expected and what happened, then ask Claude to explain, not to fix. Put the bug and the fix in `JOURNAL.md`. It's an interview story ("the hardest bug I hit").
