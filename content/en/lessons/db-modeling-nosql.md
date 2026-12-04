---
title: Data Modeling, SQL vs NoSQL, and pgvector
summary: Normalize a schema to 3NF and know when to denormalize, use keys and constraints to protect invariants, model one-to-many and many-to-many relationships, choose between Postgres and MongoDB (and embed vs reference) with clear reasons, and run filtered vector search with pgvector.
week: 3
order: 4
minutes: 32
tags: [databases, postgres, mongodb, nosql, pgvector, modeling]
---

Data modeling questions come in two forms. In fundamentals rounds: "normalize this", "how would you model many-to-many?", "SQL or NoSQL, and why?". In system design rounds: "what's your data model?" at minute 12. Both test the same thing: whether you choose structures for **reasons** (access patterns, integrity, scale) and can state those reasons in one sentence. This lesson builds the interview platform schema properly, then compares it with a document model and adds vector search.

## Start from the mess: why normalize?

Imagine the platform began as a spreadsheet export, one row per interview:

| interview_id | candidate | candidate_email | job_title | team | team_lead | skills |
|---|---|---|---|---|---|---|
| 1000 | Asha | asha@mail.com | AI Engineer | Platform | Ravi | python:7, sql:4 |
| 1001 | Ben | ben@mail.com | AI Engineer | Platform | Ravi | python:9, sql:8 |
| 1002 | Ben | ben@mail.com | AI Engineer | Platform | Ravi | system_design:9 |

It works until the data changes. Three **anomalies** appear:

- **Update anomaly:** Ben changes his email, which is stored in 2 rows (or 200). Miss one and the data contradicts itself.
- **Insert anomaly:** you can't record the new "ML Researcher" job until someone has interviewed for it.
- **Delete anomaly:** delete Asha's only interview and you lose the fact that Asha exists at all.

**Normalization** removes redundancy so that each fact is stored in exactly one place. The first three normal forms are what interviews ask about.

### 1NF: atomic values, no repeating groups

Each cell holds one value. `"python:7, sql:4"` is a list hidden in a string: you can't index it, constrain it or join on it. Split it into rows:

| interview_id | skill | score | candidate | candidate_email | job_title | team | team_lead |
|---|---|---|---|---|---|---|---|
| 1000 | python | 7 | Asha | asha@mail.com | AI Engineer | Platform | Ravi |
| 1000 | sql | 4 | Asha | asha@mail.com | AI Engineer | Platform | Ravi |
| ... | | | | | | | |

The key is now `(interview_id, skill)`.

### 2NF: no partial dependencies

Every non-key column must depend on the **whole** key. `score` depends on `(interview_id, skill)`, but `candidate`, `job_title` and the rest depend only on `interview_id`, which is *part* of the key. Split them out:

- `skills_scores(interview_id, skill, score)`
- `interviews(interview_id, candidate, candidate_email, job_title, team, team_lead)`

### 3NF: no transitive dependencies

Non-key columns must depend on the key **directly**, not through another non-key column. In `interviews`, `candidate_email` depends on the candidate, not on the interview, and `team_lead` depends on the team, not on the job. Each of those chains becomes its own table:

- `candidates(id, name, email, city)`
- `teams(name, lead)`
- `jobs(id, title, team)`
- `applications(id, candidate_id, job_id, status, applied_at)`: the candidate–job link
- `interviews(id, application_id, scheduled_at, duration_min, ai_score)`
- `skills_scores(interview_id, skill, score)`

That's the schema used in every SQL lesson. The classic one-line summary: every non-key attribute must describe **"the key, the whole key, and nothing but the key."** (BCNF is a slightly stricter version of 3NF; it's rarely asked about beyond its name.)

```mermaid
flowchart LR
  T["teams"] -- "1 to many" --> J["jobs"]
  C["candidates"] -- "1 to many" --> A["applications"]
  J -- "1 to many" --> A
  A -- "1 to many" --> I["interviews"]
  I -- "1 to many" --> S["skills_scores"]
```

::video{id="GFQaEYEc8_8" title="Learn Database Normalization - 1NF, 2NF, 3NF, 4NF, 5NF — Decomplexify"}

## Keys and constraints: make bad data impossible

```sql
CREATE TABLE candidates (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        text        NOT NULL,
  email       text        UNIQUE,
  city        text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE jobs (
  id     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title  text NOT NULL,
  team   text NOT NULL
);

CREATE TABLE applications (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  candidate_id  bigint NOT NULL REFERENCES candidates (id) ON DELETE CASCADE,
  job_id        bigint NOT NULL REFERENCES jobs (id) ON DELETE RESTRICT,
  status        text   NOT NULL DEFAULT 'applied'
                CHECK (status IN ('applied', 'interviewing', 'rejected', 'hired')),
  applied_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (candidate_id, job_id)
);
CREATE INDEX ON applications (job_id);    -- the UNIQUE above already covers candidate_id lookups

CREATE TABLE interviews (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  application_id  bigint      NOT NULL REFERENCES applications (id) ON DELETE CASCADE,
  scheduled_at    timestamptz NOT NULL,
  duration_min    integer     NOT NULL CHECK (duration_min > 0),
  ai_score        integer     CHECK (ai_score BETWEEN 0 AND 100)    -- NULL until scored
);
CREATE INDEX ON interviews (application_id);

CREATE TABLE skills_scores (
  interview_id  bigint   NOT NULL REFERENCES interviews (id) ON DELETE CASCADE,
  skill         text     NOT NULL,
  score         smallint NOT NULL CHECK (score BETWEEN 0 AND 10),
  PRIMARY KEY (interview_id, skill)
);
```

Decisions you should be able to defend:

- **Surrogate vs natural keys.** A *natural* key is a real-world value (an email address). A *surrogate* key is a meaningless generated id. Emails change and can be missing, so they're a bad primary key. Use a surrogate `id` and enforce natural uniqueness separately with `UNIQUE`.
- **bigint identity vs UUID.** `bigint` is small (8 bytes) and its sequential inserts keep the B-tree compact. Random **UUIDv4** keys (16 bytes) scatter inserts across the index, which hurts cache locality at scale, but you can generate them anywhere and they don't reveal row counts. **UUIDv7** is time-ordered, which gets you most of both, and Postgres 18 has a built-in `uuidv7()`.
- **Composite primary key** on `skills_scores`: a skill score *is* identified by (interview, skill), and the key enforces "one score per skill per interview" for free.
- **ON DELETE behaviour** is a product decision. Deleting a candidate cascades to their applications (GDPR erasure), while deleting a job that has applications is blocked (`RESTRICT`).
- **Foreign key columns need their own indexes.** Postgres doesn't create them (see [Indexes and query plans](lesson:db-indexes-query-plans)).
- **`UNIQUE` allows multiple NULLs** by default, so several candidates without an email are fine. (Postgres 15 added `UNIQUE NULLS NOT DISTINCT` if you need the opposite.)

Constraints are the "C" in ACID ([Transactions and isolation](lesson:db-transactions-isolation)). Every rule enforced by the database is a rule that no buggy endpoint, migration script or LLM-generated query can break.

## Relationships

| Relationship | Example | How to model it |
|---|---|---|
| One-to-one | candidate and their private profile (salary expectations) | Second table whose primary key is also a foreign key: `candidate_profiles(candidate_id PRIMARY KEY REFERENCES candidates)`. Often you just add columns instead |
| One-to-many | application has many interviews | Foreign key on the "many" side: `interviews.application_id` |
| Many-to-many | candidates and jobs | A **junction table** with two foreign keys: `applications(candidate_id, job_id)` |

Notice that `applications` is a junction table that carries **its own attributes** (status, applied_at). That's typical: the relationship itself is a business entity. Another example is `job_skills(job_id, skill, weight)`, where each job requires many skills, each skill appears in many jobs, and the weight belongs to the pair.

## When to denormalize

Normalization optimizes for **correct writes**. Denormalization deliberately duplicates data to make **specific reads** cheaper. Do it for a measured reason, not by default.

| Technique | Example | You pay with |
|---|---|---|
| Cached aggregate | `jobs.applications_count` for a job board listing | keeping it in sync (trigger or app code) and write contention on hot rows |
| Copied attribute | `candidate_name` stored on each interview for a dashboard | updates in many places; drift if one is missed |
| Materialized view | `job_funnel` refreshed every 5 minutes | staleness; refresh cost |
| Read-optimized document | a JSON blob per interview for the UI | two sources of truth |
| Analytics star schema | a fact table of interview events plus dimension tables | ETL pipeline; it lives in a warehouse |

```sql
CREATE MATERIALIZED VIEW job_funnel AS
SELECT j.id AS job_id, j.title,
       COUNT(a.id) AS apps,
       COUNT(a.id) FILTER (WHERE a.status = 'hired') AS hires
FROM jobs j
LEFT JOIN applications a ON a.job_id = j.id
GROUP BY j.id, j.title;

CREATE UNIQUE INDEX ON job_funnel (job_id);            -- required for CONCURRENTLY
REFRESH MATERIALIZED VIEW CONCURRENTLY job_funnel;      -- readers aren't blocked during refresh
```

:::tip[History is not denormalization]
Storing `job_title_at_application` or `prompt_version` used for scoring **on purpose**, because you need the value *as it was then*, isn't duplication. It's a different fact. Eval and audit data in particular should record the model, prompt version and rubric used, even though "the current prompt" lives elsewhere.
:::

## SQL vs NoSQL

"NoSQL" covers several different families:

| Family | Examples | Model | Sweet spot |
|---|---|---|---|
| Document | MongoDB, Firestore | JSON-like documents with nesting | per-entity aggregates read together, variable shape |
| Key-value | Redis, DynamoDB | value looked up by key | caching, sessions, rate limits, extreme scale on simple access |
| Wide-column | Cassandra, ScyllaDB | partitioned rows, wide sparse columns | huge write volumes, time series |
| Graph | Neo4j | nodes and edges | many-hop relationship queries |
| Search | Elasticsearch, OpenSearch | inverted index | full-text and faceted search |
| Vector | Pinecone, Qdrant, Weaviate (or pgvector) | embeddings plus ANN index | semantic retrieval for RAG |

Relational vs document, the comparison that's asked most:

| Dimension | Relational (Postgres) | Document (MongoDB) |
|---|---|---|
| Schema | enforced on write; changes via migrations | flexible per document; optional `$jsonSchema` validation |
| Relationships | joins are general and cheap with indexes | prefer embedding; `$lookup` exists but is used sparingly |
| Transactions | multi-row, multi-table ACID by default | single-document operations are atomic; multi-document transactions exist (since 4.0) but cost more |
| Queries | ad hoc queries across any columns; strong for reporting | best when access patterns are known up front; aggregation pipeline |
| Scaling writes | vertical first, then read replicas; sharding via extensions (Citus) or the app | built-in horizontal sharding |
| Integrity | foreign keys, CHECK, UNIQUE, exclusion constraints | unique indexes and validation; referential integrity is your job |

The honest modern view: **the gap is smaller than the old debates suggest.** Postgres has `jsonb` with GIN indexes for flexible fields, and MongoDB has transactions and joins. The real difference is **what's cheap by default**. Postgres makes relationships, integrity and ad hoc queries cheap. MongoDB makes "read or write one self-contained aggregate" and horizontal scaling cheap. CAP-theorem trade-offs for distributed stores are covered in [System design building blocks](lesson:sd-building-blocks).

::video{id="W2Z7fbCLSTw" title="7 Database Paradigms — Fireship"}

:::interview[SQL or NoSQL: how do you choose?]
"I start from the data's shape and the access patterns, not the brand. If the data is relational, with entities referencing each other, I need multi-row transactions, or I'll need ad hoc queries and reporting, I default to Postgres. That covers most product backends, like candidates, jobs, applications and interviews, where integrity matters and analysts will ask new questions. I'd pick a document store like MongoDB when each record is a self-contained aggregate that's read and written as a whole, its shape varies or evolves quickly, and I know the access patterns, like per-user conversation history or raw LLM outputs with provider-specific metadata, especially if I expect to shard. Postgres's jsonb also covers a lot of the 'flexible fields' case, so 'schema flexibility' alone isn't a reason to switch. And it's not either/or: many systems keep the core entities in Postgres and use Redis for caching or a vector index for retrieval."
:::

## MongoDB modeling: embed or reference?

MongoDB's guiding rule: **data that is accessed together should be stored together.** Instead of normalizing first, you design around your queries.

**Embed** when the child data is:
- owned by the parent and rarely queried on its own
- **bounded** in size (documents have a 16 MB limit, and big documents are slow to rewrite)
- read together with the parent almost every time

**Reference** (store an id) when the child data:
- grows without bound (messages in a conversation, events)
- is shared by many parents (a candidate referenced by many interviews), or the relationship is many-to-many
- is queried or updated independently and often

An interview document: skill scores are embedded (bounded, always read together). The candidate and job are **referenced**, with a copy of the few fields the UI shows (the *extended reference* pattern, a deliberate small denormalization):

```json
{
  "_id": "int_1000",
  "applicationId": "app_100",
  "candidate": { "id": "cand_1", "name": "Asha" },
  "job": { "id": "job_10", "title": "AI Engineer" },
  "scheduledAt": "2026-11-08T10:00:00Z",
  "durationMin": 30,
  "aiScore": 72,
  "skills": [
    { "skill": "python", "score": 7 },
    { "skill": "sql", "score": 4 }
  ]
}
```

A conversational assistant (like the multi-turn RAG assistant you built at MeitY) is the opposite case. Messages grow without bound, so each one is its own document **referencing** the conversation:

```js
// conversations
{ _id: ObjectId("..."), userId: "u_42", title: "Leave rules", createdAt: ISODate("2026-11-02T10:00:00Z") }

// messages: one document per turn
{ _id: ObjectId("..."), conversationId: ObjectId("..."), role: "user",
  content: "How many casual leaves can I carry forward?", intent: "question",
  createdAt: ISODate("2026-11-02T10:00:05Z") }

db.messages.createIndex({ conversationId: 1, createdAt: 1 })
db.messages.find({ conversationId: convId }).sort({ createdAt: -1 }).limit(10)   // last 10 turns
```

### Querying arrays: the $elemMatch trap

```js
// WRONG: matches if SOME element has skill "sql" and SOME (possibly different) element has score < 5
db.interviews.find({ "skills.skill": "sql", "skills.score": { $lt: 5 } })

// RIGHT: one element must satisfy both conditions
db.interviews.find({ skills: { $elemMatch: { skill: "sql", score: { $lt: 5 } } } })
```

An interview with `python: 3` and `sql: 9` matches the first query, which is wrong. This is the document-model version of a join-condition bug.

### GROUP BY in MongoDB

The aggregation pipeline maps cleanly onto SQL's logical order:

```js
db.interviews.aggregate([
  { $match: { "job.title": "AI Engineer" } },                       // WHERE
  { $unwind: "$skills" },                                          // one document per skill (like joining to skills_scores)
  { $group: { _id: "$skills.skill",                                // GROUP BY skill
              avgScore: { $avg: "$skills.score" },
              n: { $sum: 1 } } },
  { $match: { n: { $gte: 2 } } },                                  // HAVING
  { $sort: { avgScore: -1 } }                                      // ORDER BY
])
// With interviews 1000, 1001 and 1002:
// { _id: "python", avgScore: 8, n: 2 }
// { _id: "sql",    avgScore: 6, n: 2 }      (system_design has n = 1, so it's filtered out)
```

::video{id="TKlSyI_diZI" title="MongoDB Data Modeling: Embedding vs. Referencing Explained — MongoDB for Developers"}

:::yourwork[Defending your MongoDB choice]
You currently use MongoDB, so expect "why MongoDB and not Postgres?" Have a true answer ready, built from this lesson's vocabulary: what the main documents are, which data is embedded vs referenced and why, which compound indexes exist, and whether anything needed multi-document transactions. "The team already used it" is an honest and acceptable answer, *if* you follow it with what you'd watch out for, like unbounded arrays, the `$elemMatch` trap, and integrity that the database doesn't enforce. For your NL-to-SQL work at Conciselabs, connect it the other way: a normalized schema with clear foreign-key names is much easier for an LLM to join correctly than a wide, denormalized one, because the schema in the prompt *explains* the relationships.
:::

## pgvector: vector search inside Postgres

RAG systems store **embeddings**: vectors of, say, 1536 numbers, where similar meanings sit close together ([Chunking and embeddings](lesson:rag-chunking-embeddings) covers how they're made). **pgvector** is a Postgres extension that adds a `vector` column type, distance operators, and approximate nearest-neighbour (ANN) indexes. Your Friday project uses it for memory.

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE resume_chunks (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  candidate_id  bigint NOT NULL REFERENCES candidates (id) ON DELETE CASCADE,
  chunk         text   NOT NULL,
  embedding     vector(1536) NOT NULL           -- dimension must match your embedding model
);
```

### Distance operators

| Operator | Distance | Smaller means | Index operator class |
|---|---|---|---|
| `<->` | Euclidean (L2) | closer | `vector_l2_ops` |
| `<=>` | cosine distance = 1 − cosine similarity | more similar direction | `vector_cosine_ops` |
| `<#>` | **negative** inner product | larger dot product | `vector_ip_ops` |

`<#>` returns the *negative* inner product so that "smaller is better" holds for every operator and `ORDER BY ... ASC` works with indexes. For normalized embeddings (OpenAI's are normalized), cosine, L2 and inner product all give the same ranking. Cosine is the usual default.

### Seeing it work

A toy version with 3-dimensional vectors, so you can check the numbers:

| id | candidate | chunk | embedding |
|---|---|---|---|
| 1 | Asha (Pune) | Built RAG pipelines with LangChain | [0.9, 0.1, 0.0] |
| 2 | Ben (Berlin) | Kubernetes autoscaling on AWS | [0.1, 0.9, 0.1] |
| 3 | Chen (Pune) | SQL dashboards in Metabase | [0.2, 0.1, 0.9] |
| 4 | Ben (Berlin) | Vector search with pgvector | [0.8, 0.3, 0.1] |

The query "retrieval-augmented generation experience" embeds to `[1, 0, 0]`:

```sql
SELECT id, chunk, ROUND((embedding <=> '[1,0,0]')::numeric, 4) AS distance
FROM resume_chunks
ORDER BY embedding <=> '[1,0,0]'
LIMIT 3;
```

| id | chunk | distance |
|---|---|---|
| 1 | Built RAG pipelines with LangChain | 0.0061 |
| 4 | Vector search with pgvector | 0.0700 |
| 3 | SQL dashboards in Metabase | 0.7843 |

### Combining vector search with SQL filters

This is pgvector's biggest advantage over a separate vector database: similarity search and relational filters in **one query, one transaction**.

```sql
SELECT c.name, rc.chunk, ROUND((rc.embedding <=> '[1,0,0]')::numeric, 4) AS distance
FROM resume_chunks rc
JOIN candidates c ON c.id = rc.candidate_id
WHERE c.city = 'Pune'
ORDER BY rc.embedding <=> '[1,0,0]'
LIMIT 2;
```

| name | chunk | distance |
|---|---|---|
| Asha | Built RAG pipelines with LangChain | 0.0061 |
| Chen | SQL dashboards in Metabase | 0.7843 |

Ben's pgvector chunk was the second-best overall match, but he's in Berlin, so the filter removed it.

From Python, with the `pgvector` package:

```python
import numpy as np
import psycopg
from pgvector.psycopg import register_vector

conn = psycopg.connect("dbname=interviews", autocommit=True)
register_vector(conn)                      # teaches psycopg to send and receive vector values

query_vec = np.array(embed("retrieval-augmented generation experience"))   # your embedding call
rows = conn.execute(
    """
    SELECT c.name, rc.chunk, rc.embedding <=> %(q)s AS distance
    FROM resume_chunks rc
    JOIN candidates c ON c.id = rc.candidate_id
    WHERE c.city = %(city)s
    ORDER BY rc.embedding <=> %(q)s
    LIMIT 5
    """,
    {"q": query_vec, "city": "Pune"},
).fetchall()
```

### Indexes: HNSW and IVFFlat

Without an index, `ORDER BY embedding <=> ...` computes the distance to **every row**. That's exact, but O(n). ANN indexes trade a little **recall** (they may miss some true nearest neighbours) for a large speedup.

```sql
-- HNSW: a layered proximity graph. Best speed/recall trade-off; no training step;
-- slower to build and uses more memory.
CREATE INDEX ON resume_chunks USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);
SET hnsw.ef_search = 100;          -- candidates explored per query (default 40): higher = better recall, slower

-- IVFFlat: clusters vectors into lists and searches only the nearest lists.
-- Faster to build, less memory; build it AFTER loading data, since it clusters existing rows.
CREATE INDEX ON resume_chunks USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);              -- rule of thumb: rows / 1000 (up to 1M rows)
SET ivfflat.probes = 10;           -- lists searched per query (default 1): higher = better recall, slower
```

| | HNSW | IVFFlat |
|---|---|---|
| Structure | multi-layer graph | k-means clusters ("lists") |
| Query speed at a given recall | better | good |
| Build time and memory | slower, more | faster, less |
| Needs data before building | no | yes (clusters existing rows) |
| Main tuning knob | `hnsw.ef_search` | `ivfflat.probes` |

**The index's operator class must match the query's operator.** An index built with `vector_cosine_ops` won't be used by a query that orders by `<->`.

:::warning[Filters plus ANN indexes can return too few rows]
With an HNSW index, Postgres first gets roughly `ef_search` nearest candidates from the index and **then** applies `WHERE c.city = 'Pune'`. If only 3 of the 40 candidates are in Pune, you get 3 rows even though you asked for 5. Fixes: pgvector 0.8+ **iterative index scans** (`SET hnsw.iterative_scan = relaxed_order;`) keep searching until enough rows pass the filter; raise `ef_search`; use a **partial index** or **partitioning** for a common filter (one per tenant or language); or, when the filter is very selective, let Postgres use a B-tree on the filter column and compute exact distances over the small subset.
:::

### pgvector or a dedicated vector database?

| pgvector | Dedicated vector DB (Pinecone, Qdrant, Weaviate...) |
|---|---|
| One system: transactions, backups, joins, access control | Another service to run, sync and secure |
| Filters are plain SQL over your real tables | Filters on metadata you copied into the vector store |
| Comfortable up to millions of vectors on one node | Built for very large scale, sharding, and features like hybrid search out of the box |
| Embeddings and source rows can't drift apart | Needs a sync pipeline, so they can drift |

A good default for a product team: **start with pgvector** and move only when measured scale or features demand it. Retrieval quality (hybrid search, reranking, recall@k) is covered in [Retrieval quality](lesson:rag-retrieval-quality), and the at-scale version in [RAG at scale](lesson:sd-llm-rag-at-scale).

:::interview[Why did you use pgvector?]
"For my Friday assistant's memory I used pgvector because the memories live next to the rest of the data in Postgres: one database, transactional writes, and I can filter by user or time with plain SQL in the same query as the similarity search. At that scale, thousands to low millions of vectors, an HNSW index with cosine distance gives millisecond queries with high recall. I'd consider a dedicated vector database if we reached hundreds of millions of vectors or needed features like built-in hybrid search across many tenants. Even then I'd measure recall and latency on our own queries before switching."
:::

(Check Friday's actual code for the operator, index type and dimension before you say this. The structure of the answer is what matters.)

## Check yourself

:::question[Explain 1NF, 2NF and 3NF in one line each.]
1NF: every cell holds one atomic value, with no lists or repeating groups, so "python:7, sql:4" becomes rows. 2NF: every non-key column depends on the whole primary key, not part of it, so interview details move out of a table keyed by (interview_id, skill). 3NF: non-key columns depend only on the key, not on other non-key columns, so team_lead moves to a teams table because it depends on the team, not the job.
:::

:::question[When would you denormalize, and what does it cost?]
When a specific, measured read path is too slow or too complex, like a job board listing that needs an application count, a dashboard that would join five tables, or analytics. Options include cached counters, copied attributes, materialized views and read-optimized documents. The cost is keeping the copies in sync (triggers, app code, refresh jobs), extra write work, and the risk that the copies drift apart.
:::

:::question[How do you model a many-to-many relationship?]
With a junction table holding two foreign keys, one to each side, usually with a unique constraint or composite primary key on the pair. In the interview platform, applications is the junction between candidates and jobs, and it carries its own attributes like status and applied_at, which is common: the relationship is a business entity itself.
:::

:::question[Surrogate or natural primary key? bigint or UUID?]
I use a surrogate key because natural values like emails change, can be missing, or get reused. I enforce the natural uniqueness separately with a UNIQUE constraint. bigint identity is compact and inserts sequentially into the B-tree. Random UUIDv4 spreads inserts across the index but can be generated anywhere and doesn't leak counts. UUIDv7 is time-ordered and gets most of both; Postgres 18 has uuidv7() built in.
:::

:::question[What are the main trade-offs between Postgres and MongoDB?]
Postgres enforces schema and integrity, makes joins and ad hoc queries cheap, and gives multi-row ACID transactions by default; it scales writes vertically first. MongoDB stores self-contained documents with a flexible schema, makes single-aggregate reads and writes cheap, and shards horizontally out of the box, but relationships, integrity and cross-document transactions are more work. I choose based on data shape and access patterns, and note that Postgres jsonb covers many "flexible schema" needs.
:::

:::question[In MongoDB, when do you embed and when do you reference?]
Embed data that's owned by the parent, bounded in size and read together with it, like skill scores inside an interview. Reference data that grows without bound, is shared by many parents, is many-to-many, or is queried on its own, like messages in a conversation or the candidate behind many interviews. Often you reference and also copy a few display fields (the extended reference pattern). The rule is that data accessed together is stored together.
:::

:::question[Why do you need $elemMatch when querying arrays in MongoDB?]
Without it, each condition on array fields can be satisfied by a different element, so `{"skills.skill": "sql", "skills.score": {$lt: 5}}` matches an interview with a low python score and a high sql score. `$elemMatch` requires a single array element to satisfy all the conditions together.
:::

:::question[What do pgvector's three distance operators mean?]
`<->` is Euclidean (L2) distance, `<=>` is cosine distance (1 minus cosine similarity), and `<#>` is the negative inner product, negated so that smaller always means more similar and ascending ORDER BY works with indexes. For normalized embeddings they all rank results the same way. The index's operator class must match the operator used in the query.
:::

:::question[HNSW vs IVFFlat?]
Both are approximate nearest-neighbour indexes that trade some recall for speed. HNSW builds a layered proximity graph and generally gives better speed at a given recall, needs no training data, but builds slower and uses more memory; tune it with ef_search. IVFFlat clusters vectors into lists and searches the closest ones. It builds faster and uses less memory, but must be built after data is loaded, and you tune it with probes.
:::

:::question[What goes wrong when you combine a WHERE filter with vector search, and how do you fix it?]
With an ANN index, Postgres takes a limited number of nearest candidates from the index (about ef_search for HNSW) and filters afterwards, so a selective filter can leave fewer rows than the LIMIT. Fixes: iterative index scans in pgvector 0.8+, a higher ef_search, partial indexes or partitions per common filter value, or, for very selective filters, a B-tree on the filter column with exact distance over the small subset.
:::

## Say it out loud

1. Normalize the spreadsheet example to 3NF out loud, naming the anomaly each step removes.
2. Answer "SQL or NoSQL for an AI interview platform?" in 90 seconds, including what you'd put in each and why.
3. Explain how you'd run "find Pune candidates whose resumes mention RAG" with pgvector, including the index and the filter problem.
