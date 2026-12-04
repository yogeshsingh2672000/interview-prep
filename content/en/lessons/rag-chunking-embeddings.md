---
title: "RAG I: Parsing, Chunking, Embeddings and Vector Indexes"
summary: Build the indexing half of a RAG system from first principles, and defend every choice (parser, chunker, chunk size, embedding model, similarity metric, index type, database) with trade-offs and evals.
week: 7
order: 1
minutes: 45
tags: [rag, chunking, embeddings, vector-search, pgvector]
---

Your MeitY assistant has a RAG pipeline, mostly put together with LangChain and Claude's help. This lesson rebuilds what happens inside it, so that when an interviewer asks "why that chunk size?" or "why HNSW?", you have a reason and not a default.

This lesson covers **indexing**: getting documents into a searchable form. [RAG: Retrieval Quality](lesson:rag-retrieval-quality) covers what happens at query time.

## Why RAG, and when not to use it

An LLM knows only what was in its training data, frozen at a cutoff, compressed and with no citations. RAG (retrieval-augmented generation) fetches relevant passages at query time and puts them in the prompt, so the model answers from *your* documents.

::video{id="T-D1OfcDW1M" title="What is Retrieval-Augmented Generation (RAG)? — IBM Technology"}

| Approach | Good for | Weak at |
|---|---|---|
| **RAG** | Private or changing knowledge, citations, per-user access control, large corpora | Retrieval can miss; more moving parts to build and evaluate |
| **Long context** (put everything in the prompt) | Small corpora (tens or hundreds of pages), one-off analysis, prototypes | Cost and latency on every query, lost-in-the-middle effects, no per-document access control. Prompt caching helps with cost |
| **Fine-tuning** | Behaviour, format, style, domain jargon, narrow classification | Unreliable at injecting facts, expensive to update, no citations. See [Fine-tuning](lesson:fine-tuning) |

They combine: a fine-tuned small model can answer over retrieved context, and a long-context model can take 20 retrieved chunks instead of 5.

## The pipeline

```mermaid
flowchart LR
    subgraph Offline["Indexing (offline)"]
        A["Ingest: PDF, DOCX, HTML"] --> B["Parse to clean text + structure"]
        B --> C["Chunk"]
        C --> D["Embed each chunk"]
        D --> E["Index: vector + BM25 + metadata"]
    end
    subgraph Online["Query time"]
        Q["User question"] --> R["Rewrite / route"]
        R --> S["Retrieve top-k"]
        S --> T["Rerank"]
        T --> U["Prompt with context"]
        U --> V["Generate answer with citations"]
    end
    E --> S
```

Every box is a place where quality can be lost, and errors early in the pipeline can't be fixed later. A table that parsing destroyed can't be retrieved, however good your reranker is.

## Parsing: garbage in, garbage out

PDFs are not documents. They're drawing instructions: "put these glyphs at these coordinates". Extracting clean text runs into the same problems again and again:

- **Reading order:** two-column layouts get interleaved line by line, and sidebars land in the middle of paragraphs.
- **Headers, footers and page numbers** repeat on every page and pollute chunks.
- **Hyphenation and line breaks** split words ("recruit-\nment").
- **Tables** lose their structure and become a stream of cells with no rows or headers. A question like "what is the pay level for post X?" then becomes unanswerable.
- **Scanned PDFs** have no text layer at all, so you need OCR. OCR confuses similar digits and characters, struggles with stamps, signatures and handwriting, and its quality on Devanagari varies a lot by engine.

What works in practice:

1. **Look at the parsed output.** Print 20 random parsed pages before chunking anything. Most RAG quality problems are visible right here.
2. **Pick the parser per document type:** text-layer PDFs with a PDF library, scans with OCR or a vision model, DOCX with a DOCX parser (it keeps headings and tables).
3. **Convert tables to text the model can read:** Markdown or HTML tables, or one line per row with headers repeated ("Post: X | Pay level: 7 | Age limit: 30").
4. **Keep structure as metadata:** document title, section heading path, page number. You need these for citations and for filtering.
5. **Measure extraction quality** on a labelled sample (field-level accuracy), not by impression.

:::yourwork[MeitY OCR: turn it into a measured story]
Your OCR extraction work sits exactly here. For interviews, be ready to say which engine you used, how you handled tables and scans, and how you measured quality. The resume review asks you to label 30–50 documents and compute field-level accuracy. That number, plus one concrete failure you fixed (say, merged table cells), is far more convincing than a percentage nobody can trace.
:::

## Chunking

Why chunk at all?

- Embedding models have input limits, and **one vector can only represent so much**. A vector averaged over ten topics matches none of them well.
- Retrieval works at chunk granularity: you can only return what you indexed.
- The context budget is finite, so you want the *relevant* paragraph, not the whole 40-page document.

::video{id="8OJC21T2SL4" title="The 5 Levels Of Text Splitting For Retrieval — Greg Kamradt"}

### 1. Fixed-size with overlap

Cut every N tokens (or characters), with consecutive chunks overlapping by M. Overlap (typically 10–20%) means a sentence crossing a boundary appears whole in at least one chunk.

- **Pros:** trivial, fast, predictable chunk sizes.
- **Cons:** ignores structure, cutting mid-sentence and mid-table.

### 2. Recursive character splitting (what LangChain's `RecursiveCharacterTextSplitter` does)

This is the default most people use without knowing what it does. Exactly:

1. It has an ordered list of separators, by default `["\n\n", "\n", " ", ""]`: paragraphs, then lines, then words, then characters.
2. It picks the **first separator that occurs in the text** and splits the whole text on it.
3. It walks through the pieces. Pieces shorter than `chunk_size` are collected. When it meets a piece that is too long, it first **merges** the collected small pieces into chunks, then **recursively splits** the long piece using the *remaining*, finer separators.
4. **Merging** packs consecutive small pieces into a chunk until adding the next one would exceed `chunk_size`. Then it emits the chunk and drops pieces from the front until what remains is no longer than `chunk_overlap`. Those remaining pieces start the next chunk, and they're the overlap.

Details that interviewers (and debugging sessions) catch:

- **Lengths are in characters by default** (`length_function=len`), not tokens. Use the token-based constructor if you want token sizes.
- **Overlap is made of whole pieces.** If your pieces are long paragraphs, the real overlap can be zero even though you set `chunk_overlap=200`.
- The defaults on the base class are `chunk_size=4000` and `chunk_overlap=200`, which is large for most retrieval.
- Separators are kept attached to the following piece by default, and chunks are stripped of surrounding whitespace.

Here's a from-scratch version that follows the same logic. Write your own in the flagship; this is the reference to check it against.

```python
SEPARATORS = ("\n\n", "\n", ". ", " ", "")

def merge_pieces(pieces: list[str], sep: str, chunk_size: int, overlap: int) -> list[str]:
    """Greedily pack small pieces into chunks; carry whole trailing pieces forward as overlap."""
    chunks, window = [], []
    for piece in pieces:
        if window and len(sep.join(window + [piece])) > chunk_size:
            chunks.append(sep.join(window))
            # drop pieces from the front until the rest fits as overlap and leaves room for `piece`
            while window and (
                len(sep.join(window)) > overlap
                or len(sep.join(window + [piece])) > chunk_size
            ):
                window.pop(0)
        window.append(piece)
    if window:
        chunks.append(sep.join(window))
    return chunks

def recursive_split(text: str, chunk_size: int = 800, overlap: int = 100,
                    separators: tuple[str, ...] = SEPARATORS) -> list[str]:
    # 1. the coarsest separator that actually occurs in this text
    sep, finer = separators[-1], ()
    for i, s in enumerate(separators):
        if s == "" or s in text:
            sep, finer = s, separators[i + 1:]
            break
    pieces = list(text) if sep == "" else [p for p in text.split(sep) if p.strip()]
    # 2. collect small pieces; recurse into pieces that are too long
    chunks, small = [], []
    for piece in pieces:
        if len(piece) <= chunk_size:
            small.append(piece)
            continue
        chunks += merge_pieces(small, sep, chunk_size, overlap)
        small = []
        chunks += recursive_split(piece, chunk_size, overlap, finer) if finer else [piece]
    chunks += merge_pieces(small, sep, chunk_size, overlap)
    return [c.strip() for c in chunks if c.strip()]

doc = (
    "Refunds\n\n"
    "Refunds are issued to the original payment method. Most refunds arrive within "
    "5 business days. Bank transfers can take up to 10 business days.\n\n"
    "Exchanges\n\n"
    "You can exchange an item once. The replacement ships after we receive the original. "
    "Exchanges are free for members and cost a flat fee for everyone else."
)
for chunk in recursive_split(doc, chunk_size=120, overlap=60):
    print(len(chunk), repr(chunk))
```

Run it and look at the output. The headings "Refunds" and "Exchanges" come out as **tiny orphan chunks**, because each following paragraph was too long to merge with them and got split separately. The sentence "Most refunds arrive within 5 business days" appears in two chunks, which is the overlap working. (Unlike LangChain, this version drops the separator at chunk edges, so a chunk can lose its final full stop.) The orphaned heading is the motivation for the next strategy.

### 3. Structure-aware chunking

Split on the document's own structure: Markdown or HTML headings, numbered rules and clauses, code blocks, table boundaries. Then **attach the heading path to every chunk**, as metadata and often as a prefix in the text itself:

```text
[Recruitment Rules 2019 > Schedule > Column 5: Age limit]
Not exceeding 30 years. Relaxable for Government servants up to 5 years ...
```

For documentation sets and government rules, which are highly structured, this is usually the biggest single win over recursive splitting. It also gives you clean citations.

### 4. Sentence-based and semantic chunking

- **Sentence-based:** split into sentences with a proper sentence splitter (handle "Rs. 500" and "No. 7"), then pack whole sentences up to the size limit.
- **Semantic chunking:** embed each sentence, compute the cosine similarity between neighbours, and cut where similarity drops sharply (for example, below a percentile threshold). Chunks then follow topic shifts instead of character counts.

Semantic chunking costs an embedding call per sentence at index time, and published comparisons have found it **doesn't consistently beat simpler splitting**. Treat it as a hypothesis to test against your evals, not an upgrade.

### 5. Parent-child (small-to-big)

Index **small** chunks (a sentence or a paragraph) because they embed precisely, but **return the parent** (the whole section) to the LLM because it needs context to answer. Store a `parent_id` on each child. At query time, retrieve children, map them to their parents, de-duplicate, and send the parents. A variant, sentence-window retrieval, returns the matched sentence plus a few sentences either side.

| Strategy | Index-time cost | Strength | Weakness |
|---|---|---|---|
| Fixed-size + overlap | Lowest | Simple, predictable | Cuts through sentences and tables |
| Recursive | Low | Respects paragraphs and lines | Orphan headings; character-based by default |
| Structure-aware | Low (needs a good parser) | Coherent sections, heading context, citations | Sections vary wildly in size |
| Semantic | High (embeds every sentence) | Follows topic shifts | Gains inconsistent; harder to debug |
| Parent-child | Medium (two levels) | Precise matching *and* enough context | More storage and plumbing |

## Choosing a chunk size, and deciding with evals

The trade-off:

- **Smaller chunks** match precisely, but answers get fragmented across chunks, you need a larger top-k, and there are more vectors to store.
- **Larger chunks** carry more context, but their embeddings get diluted (one vector, many ideas), and fewer of them fit in the prompt.

A sensible starting range is **256–1,024 tokens with 10–20% overlap**. But the honest answer is: *I measured it*.

1. Build a golden set: 50–100 realistic questions, each labelled with the passage that answers it.
2. **Label relevance on source spans** (document + section, or character offsets), **not on chunk IDs**. Chunk IDs change every time you change the chunker, so chunk-level labels make it impossible to compare chunkers. A retrieved chunk counts as relevant if it overlaps the gold span.
3. For each configuration (chunker × size × overlap), measure **recall@k** and **MRR** (see [Evals: Metrics](lesson:evals-metrics)), plus answer quality on a sample, plus index size and cost.
4. Pick the simplest configuration within noise of the best.

:::interview[How did you choose your chunking strategy?]
"I didn't trust a default. I built a golden set of about [N] questions, each labelled with the source section that answers it. I labelled sections rather than chunk IDs so I could compare chunkers fairly. Then I compared fixed-size, recursive and structure-aware chunking at a few sizes on recall@5 and MRR. Structure-aware chunking with the heading path prefixed to each chunk won, because our documents are organised into numbered sections and the headings carry meaning. Semantic chunking cost more at index time and didn't beat it on our data. I re-run the comparison when the corpus changes."
*(Fill in your real numbers from the flagship's W8 results table. Don't use this answer until they exist.)*
:::

## Embeddings

An **embedding model** maps a piece of text to a fixed-length vector, so that texts with similar meaning land close together. Retrieval embedding models are usually transformer encoders trained **contrastively** on (query, relevant passage) pairs: the training pulls matching pairs together and pushes other passages in the batch away.

### Similarity: cosine, dot product, L2

- **Cosine similarity** = a·b / (|a| |b|): the angle only, ignoring length. The range is −1 to 1.
- **Dot product** = a·b: angle *and* magnitude.
- **Euclidean (L2) distance** = |a − b|.

**If the vectors are normalised to unit length, all three give the same ranking**: the dot product equals the cosine, and |a − b|² = 2 − 2·cos(a, b). So the standard move is to normalise once at index time and use the fastest operation, the inner product. Use the metric the model was trained with; many models output normalised vectors already.

### Dimensions

Typical sizes are 384, 768, 1,024, 1,536 and 3,072. More dimensions can hold more nuance, but cost more storage, memory and search time. Some models are trained so you can **truncate** vectors to fewer dimensions with little loss (Matryoshka representation learning); some APIs expose this as a `dimensions` parameter. At 1 million chunks × 1,536 float32 dimensions you're storing about 6 GB of vectors before any index overhead.

### Choosing an embedding model

1. **Use a public benchmark (MTEB, retrieval tasks) to shortlist**, not to decide. Benchmark data isn't your data.
2. **Evaluate two or three candidates on your golden set** with recall@k.
3. **Check practical constraints:** languages, maximum input length (chunks longer than it get silently truncated), dimensions, price, latency, and whether you can self-host (government data may have to stay in-country).
4. **Read the model card for prefixes.** Some models expect `"query: "` and `"passage: "` prefixes, or an instruction on the query side. Forgetting them quietly costs recall.
5. **Store the model name and version with every vector.** Vectors from different models live in different spaces and can't be compared. Switching models means re-embedding the whole corpus.

### Multilingual and Hindi documents

- Use a **multilingual** embedding model, and test **cross-lingual** retrieval (a Hindi question against an English rule, and the reverse).
- Test **romanised Hindi and Hinglish** queries ("aayu seema kya hai"), which real users type.
- **OCR noise** hurts embeddings in Hindi more than in English. Clean up before embedding.
- Report recall **separately per language**. An average can hide a broken Hindi path.

### Top-k by cosine similarity, from scratch

```python
import numpy as np

def normalize(m: np.ndarray) -> np.ndarray:
    norms = np.linalg.norm(m, axis=-1, keepdims=True)
    return m / np.clip(norms, 1e-12, None)          # avoid dividing by zero

def top_k_cosine(query_vec, doc_matrix, k: int = 5) -> list[tuple[int, float]]:
    q = normalize(np.asarray(query_vec, dtype=np.float32))
    D = normalize(np.asarray(doc_matrix, dtype=np.float32))   # do this once at index time
    scores = D @ q                                   # cosine similarity for every chunk
    k = min(k, len(scores))
    idx = np.argpartition(-scores, k - 1)[:k]        # O(n): the k best, unordered
    idx = idx[np.argsort(-scores[idx])]              # sort only those k
    return [(int(i), float(scores[i])) for i in idx]

docs = np.array([[1, 0, 0], [0.9, 0.1, 0], [0, 1, 0], [10, 10, 0], [-1, 0, 0]])
print(top_k_cosine([1, 0.05, 0], docs, k=3))
# [(0, 0.9988), (1, 0.9982), (3, 0.7415)]: the long vector [10, 10, 0] doesn't win just by being long
```

This exact, brute-force search is called a **flat** index. For tens of thousands of chunks, it's often all you need.

## Vector indexes: trading recall for speed

Brute force compares the query with every vector: O(N × d) per query and perfect recall. Approximate nearest-neighbour (ANN) indexes give up a little recall for a lot of speed.

::video{id="QvKMwLjdK-s" title="HNSW for Vector Search Explained and Implemented with Faiss — James Briggs"}

**IVF (inverted file index).** At build time, k-means clusters the vectors into `lists` (nlist) clusters. At query time, the query is compared with the cluster centroids and only the `probes` (nprobe) nearest clusters are searched. More probes give higher recall and slower queries. It needs representative data *before* you build it (the clustering is trained on it), and it degrades if the data distribution drifts. pgvector's guidance is to start with lists ≈ rows / 1,000 (up to 1M rows) and probes ≈ √lists.

**HNSW (hierarchical navigable small world).** A multi-layer graph in which each vector is linked to its near neighbours. Upper layers are sparse, with long-range links, like motorways. The bottom layer contains every vector. A search starts at the top, greedily moves towards the query, drops a layer, and repeats, finishing with a wider beam search at the bottom.

- **`M`**: the maximum links per node. Higher means better recall and more memory (pgvector default: 16).
- **`ef_construction`**: the candidate list size while building. Higher means a better graph and slower builds (default: 64).
- **`ef_search`**: the candidate list size while querying. Higher means better recall and slower queries (pgvector `hnsw.ef_search`, default: 40). This is the knob you tune at query time.

| Index | Build | Query speed | Recall | Memory | Notes |
|---|---|---|---|---|---|
| Flat | None | Slow at scale (linear) | 100% | Vectors only | Best up to tens or hundreds of thousands of vectors |
| IVF | Needs training data; fast | Fast | Tunable via probes | Low | Rebuild when data drifts |
| HNSW | Slow, memory-hungry | Very fast | High; tunable via ef_search | High | The usual default; handles inserts well |

**Product quantisation (PQ)** and other compression schemes store compressed vectors to save memory, at some cost in recall. They show up in dedicated vector databases at large scale.

:::warning[ANN plus filters can return too few results]
With an HNSW index and a `WHERE` clause, pgvector first collects `ef_search` candidates from the index and *then* applies the filter. If only 10% of rows match the filter, you might get 4 results instead of 10, or none at all. Fixes: raise `ef_search`, use pgvector's iterative index scans (added in version 0.8), partition or partially index by the filter column, or fall back to exact search for very selective filters. Interviewers love this one.
:::

## pgvector vs a dedicated vector database

| | pgvector (PostgreSQL) | Dedicated (Pinecone, Qdrant, Weaviate, Milvus and others) |
|---|---|---|
| Operations | You already run Postgres: backups, auth and monitoring exist | Another system to run or pay for, and to keep in sync |
| Data model | Vectors next to relational data: joins, transactions, SQL filters, row-level security | Vectors plus a metadata payload; joins happen in your app |
| Scale | Comfortable into millions of vectors on one machine; HNSW indexes want to fit in RAM | Designed for horizontal scale, billions of vectors, multi-tenancy |
| Features | Exact and ANN search; keyword search via Postgres full-text search or extensions | Often built-in hybrid (sparse + dense) search, quantisation, namespaces |
| Consistency | Transactional: a deleted row is gone from search immediately | Usually eventually consistent |

**Default answer:** start with pgvector if you already run Postgres and you're under tens of millions of vectors. Move to a dedicated database when scale, multi-tenancy or built-in hybrid search justify the extra system. Elasticsearch and OpenSearch are a third option when strong keyword search matters as much as vectors.

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE chunks (
    id              bigserial PRIMARY KEY,
    doc_id          text NOT NULL,
    parent_id       bigint,
    section_path    text,             -- "Rules 2019 > Schedule > Age limit"
    page            int,
    lang            text,
    content         text NOT NULL,
    embedding       vector(1024) NOT NULL,
    embedding_model text NOT NULL     -- vectors from different models are not comparable
);

CREATE INDEX ON chunks USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64);
CREATE INDEX ON chunks (lang);

SET hnsw.ef_search = 100;           -- recall/latency knob, per session or transaction
SELECT id, doc_id, section_path, 1 - (embedding <=> $1) AS cosine_similarity
FROM chunks
WHERE lang = 'hi'
ORDER BY embedding <=> $1           -- <=> is cosine distance; <-> is L2; <#> is negative inner product
LIMIT 5;
```

Note that the `ORDER BY` uses the distance operator directly, so the index can be used. `ORDER BY cosine_similarity DESC` on the computed expression would not use it. Also, pgvector's HNSW and IVFFlat indexes support up to 2,000 dimensions for the `vector` type, so 3,072-dimension embeddings need `halfvec` or truncation.

:::yourwork[Friday and MeitY]
Friday stores long-term memory in pgvector. Check, in your own code: which embedding model, how many dimensions, which distance operator, and whether there's an HNSW index or just a sequential scan. For the MeitY RAG, find out the same facts, plus chunk size and overlap and how they were chosen. If the honest answer is "LangChain defaults", say so, then explain what you'd measure to choose properly. That answer beats inventing a rationale.
:::

## Metadata: the unglamorous superpower

Store these with every chunk:

- **Identity:** `doc_id`, title, `section_path`, page, `parent_id`.
- **Filtering:** language, department, document type, year or effective date, version, status (draft or notified).
- **Access control:** tenant, or the user groups allowed to see it. **Enforce this in the retrieval query**, never by asking the LLM to ignore documents.
- **Operations:** embedding model, chunker version, ingestion time, and a content hash for de-duplication and re-indexing.

Metadata powers filters ("only 2023 notifications"), citations ("Rules 2019, page 4, Schedule"), freshness (prefer the latest version), and debugging ("which chunker produced this bad chunk?").

## Check yourself

:::question[When would you use RAG instead of fine-tuning or a long context?]
RAG fits private or frequently changing knowledge, where I need citations and per-user access control, and the corpus is too big to put in every prompt. Long context is simpler for small corpora or one-off analysis but costs more per query and suffers from lost-in-the-middle effects. Fine-tuning changes behaviour, format and style; it's unreliable for injecting facts and has no citations. They combine well.
:::

:::question[What exactly does RecursiveCharacterTextSplitter do?]
It takes an ordered list of separators (by default paragraph, line, space, then character), splits the text on the first separator present, and merges small pieces into chunks up to chunk_size, carrying trailing pieces forward as overlap. Any piece that's still too long is recursively split with the finer separators. Two gotchas: sizes are in characters by default, not tokens, and overlap is made of whole pieces, so the real overlap can be smaller than configured, even zero.
:::

:::question[How do you choose chunk size?]
Start in the 256–1,024 token range with 10–20% overlap, then decide with evals. I label a golden set of questions against source spans rather than chunk IDs, so different chunkers can be compared, and measure recall@k and MRR for each configuration, plus answer quality on a sample. Smaller chunks match precisely but fragment context; larger chunks carry context but dilute the embedding. I pick the simplest configuration within noise of the best.
:::

:::question[What is parent-child (small-to-big) retrieval and why does it help?]
I index small chunks, such as sentences or paragraphs, because their embeddings are precise, but each child keeps a pointer to its parent section. At query time I retrieve children, map them to their parents, de-duplicate, and send the parents to the LLM. That way matching is precise and the model still gets enough surrounding context to answer.
:::

:::question[Cosine similarity, dot product or L2: which should you use?]
Whatever the embedding model was trained for, but if vectors are normalised to unit length, all three rank results identically: the dot product equals the cosine, and squared L2 distance is 2 minus 2 times the cosine. So I normalise at index time and use inner product, which is the cheapest. Without normalisation, the dot product favours long vectors, which is usually not what you want.
:::

:::question[Explain HNSW and its main parameters.]
HNSW is a layered proximity graph. Upper layers are sparse with long-range links, and the bottom layer has every vector. A search descends greedily from the top layer and then does a beam search at the bottom. M is the number of links per node, which trades memory for recall. ef_construction is the candidate list size during build, which trades build time for graph quality. ef_search is the candidate list size at query time, the knob I tune for recall against latency.
:::

:::question[pgvector or a dedicated vector database?]
If we already run Postgres and have up to tens of millions of vectors, pgvector: one system, transactions, SQL joins and filters, and row-level security. I'd move to a dedicated database when we need horizontal scale, heavy multi-tenancy, or built-in hybrid search and quantisation, accepting another system to operate and keep in sync. I'd watch for HNSW memory use and the filtered-search problem in pgvector.
:::

:::question[How would you handle Hindi and English documents in one RAG system?]
Use a multilingual embedding model and test cross-lingual retrieval, Hindi questions against English documents and the reverse, including romanised Hindi queries. Size chunks in tokens, because Hindi uses more tokens per character. Clean up OCR noise, store the language as metadata for filtering, and report recall separately per language so a weak Hindi path can't hide in the average.
:::

:::question[What metadata do you store with each chunk and why?]
Document ID, title, section path, page and parent ID for citations and parent retrieval; language, date, version and document type for filtering; access-control fields so permissions are enforced in the query itself; and the embedding model, chunker version and a content hash for re-indexing and debugging. Metadata is what makes filtering, citations and safe multi-tenant retrieval possible.
:::

## Say it out loud

1. Explain what `RecursiveCharacterTextSplitter` does, step by step, in 90 seconds, including the two gotchas.
2. "Our RAG uses LangChain defaults. Should we change the chunking?" Explain how you'd decide.
3. Explain HNSW to a backend engineer who knows B-trees but not vector search.
