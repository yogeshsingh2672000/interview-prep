---
title: Indexes and Query Plans
summary: Explain how a B-tree index turns a full scan into a few page reads, design composite, covering, partial and expression indexes, know when an index won't be used, read EXPLAIN ANALYZE output, and answer "this query is slow, what do you do?" step by step, including N+1 and pagination.
week: 3
order: 2
minutes: 35
tags: [sql, databases, postgres, performance, indexes]
---

"This query is slow, what do you do?" is one of the most common backend interview questions, and your resume mentions PostgreSQL optimisation, so you *will* get it. A strong answer is a calm procedure: measure, read the plan, find the expensive step, fix the cause, measure again. This lesson gives you the theory each step depends on.

## What an index is

A table in Postgres is stored as a **heap**: rows sit in 8 KB pages in no particular order. To find `WHERE candidate_id = 4242` without help, Postgres reads **every page** and checks every row. That's a **sequential scan**, and its cost grows linearly with the table, O(n).

An **index** is a separate data structure that keeps a copy of one or more columns **in sorted order**, with a pointer to where each row lives in the heap. It's the index at the back of a book: you jump to "joins, page 212" instead of reading every page.

Postgres's default index is a **B-tree** (balanced tree):

```mermaid
flowchart TD
  R["Root page: keys 400, 800"] --> I1["Internal page: 100, 200, 300"]
  R --> I2["Internal page: 500, 600, 700"]
  R --> I3["Internal page: 900, 1000"]
  I2 --> L1["Leaf: keys 400 to 499"]
  I2 --> L2["Leaf: keys 500 to 599"]
  I2 --> L3["Leaf: keys 600 to 699"]
  L1 --> L2
  L2 --> L3
  L2 --> H["Heap pages: the actual rows"]
```

- Each page holds **hundreds of keys**, so the tree is very wide and very shallow. With about 300 keys per page, 3 levels cover 27 million rows and 4 levels cover 8 billion.
- A lookup walks root → internal → leaf, a handful of page reads, then follows the pointer to the heap row. That's **O(log n)**, and in practice "3–4 pages instead of a million".
- Leaf pages are **linked in order**, so a range like `BETWEEN 500 AND 650` finds the start once and then walks sideways. That's why B-trees serve `=`, `<`, `>`, `BETWEEN`, `IN`, `IS NULL`, prefix `LIKE 'abc%'` and `ORDER BY`.
- The tree stays balanced as rows are inserted and deleted, so every lookup costs about the same.

```sql
CREATE INDEX idx_applications_candidate_id ON applications (candidate_id);
```

:::warning[Postgres does not index foreign keys for you]
`PRIMARY KEY` and `UNIQUE` constraints create indexes automatically. **Foreign key columns don't.** `applications.candidate_id REFERENCES candidates(id)` has no index unless you create one, so joins on it and `ON DELETE CASCADE` from `candidates` both scan `applications`. Indexing FK columns is usually the first fix in a slow schema.
:::

::video{id="-qNSXK7s7_w" title="Database Indexing Explained (with PostgreSQL) — Hussein Nasser"}

## Composite indexes and the leftmost-prefix rule

An index can cover several columns. The entries are sorted by the first column, then by the second within equal firsts, and so on, exactly like a phone book sorted by (last name, first name).

```sql
CREATE INDEX idx_apps_job_status_applied
  ON applications (job_id, status, applied_at);
```

A phone book lets you find every "Sharma" quickly, and every "Sharma, Rahul" quickly. It can't find every "Rahul" quickly, because Rahuls are scattered across all last names. That's the **leftmost-prefix rule**: the index helps queries that constrain a **leading prefix** of its columns.

| Query | Uses the index well? | Why |
|---|---|---|
| `WHERE job_id = 10` | Yes | leftmost column |
| `WHERE job_id = 10 AND status = 'interviewing'` | Yes | prefix of two columns |
| `WHERE job_id = 10 AND status = 'interviewing' ORDER BY applied_at DESC LIMIT 20` | Yes, ideal | equality on the first two, and rows come out already sorted by the third, so there's no sort step |
| `WHERE job_id = 10 AND applied_at > '2026-11-01'` | Partly | seeks on `job_id`, then has to check `applied_at` across all statuses |
| `WHERE status = 'interviewing'` | Usually no | not the leftmost column |
| `WHERE applied_at > now() - interval '7 days'` | No | third column alone |

**Column order rule of thumb:** columns compared with `=` first, then the column you range over or sort by. Between equality columns, put the one that's always present in your queries first.

:::note[Skip scan in newer Postgres]
Postgres 18 added B-tree **skip scan**: if the leading column has few distinct values, Postgres can effectively run one small seek per distinct value, so `WHERE status = 'interviewing'` might still use the index above. It's a useful fallback. Design your indexes as if it didn't exist.
:::

## Covering indexes and Index Only Scans

Normally an index lookup is two steps: find the entry in the index, then fetch the row from the heap. If **every column the query needs is in the index**, Postgres can skip the heap entirely. That's an **Index Only Scan**.

```sql
CREATE INDEX idx_interviews_app_incl
  ON interviews (application_id) INCLUDE (ai_score);

SELECT application_id, ai_score
FROM interviews
WHERE application_id = 102;      -- Index Only Scan
```

`INCLUDE` adds columns to the leaf entries **without** making them part of the sort key. They're there to be read, not searched on. One Postgres detail: because of MVCC (see [Transactions and isolation](lesson:db-transactions-isolation)), Postgres must confirm each row is visible to your transaction. It can skip the heap only for pages marked "all visible" in the **visibility map**, which VACUUM maintains. In `EXPLAIN ANALYZE`, `Heap Fetches: 0` means it fully worked.

## Partial and expression indexes

**Partial index**: index only the rows you query.

```sql
-- Recruiters constantly query active pipelines; rejected and hired rows are most of the table
CREATE INDEX idx_apps_interviewing
  ON applications (job_id, applied_at)
  WHERE status = 'interviewing';
```

It's smaller and cheaper to maintain, and it's used when the query's `WHERE` clause implies the index's condition (`WHERE status = 'interviewing' AND job_id = 10`). A **unique** partial index enforces business rules:

```sql
-- At most one open application per candidate per job; closed ones don't count
CREATE UNIQUE INDEX uniq_open_application
  ON applications (candidate_id, job_id)
  WHERE status IN ('applied', 'interviewing');
```

**Expression index**: index the result of an expression.

```sql
CREATE INDEX idx_candidates_email_lower ON candidates (lower(email));

SELECT * FROM candidates WHERE lower(email) = lower('Asha@Mail.com');   -- uses it
SELECT * FROM candidates WHERE email = 'asha@mail.com';                 -- does not
```

The query must use the **same expression** as the index.

## Other index types: GIN and friends

B-trees index one sortable value per row. Some columns hold *many* searchable things per row: a JSON document, the words in a transcript, the elements of an array. **GIN** (Generalized Inverted Index) maps each element to the rows containing it, like a search engine's inverted index.

```sql
-- Suppose interviews had: metadata jsonb, e.g. {"provider": "elevenlabs", "lang": "en"}
CREATE INDEX idx_interviews_metadata ON interviews USING gin (metadata jsonb_path_ops);
SELECT id FROM interviews WHERE metadata @> '{"provider": "elevenlabs"}';

-- Full-text search over a transcript column
CREATE INDEX idx_interviews_fts ON interviews
  USING gin (to_tsvector('english', transcript));
SELECT id FROM interviews
WHERE to_tsvector('english', transcript) @@ websearch_to_tsquery('english', 'kubernetes autoscaling');

-- Substring search (ILIKE '%...%') with trigrams
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX idx_candidates_name_trgm ON candidates USING gin (name gin_trgm_ops);
SELECT * FROM candidates WHERE name ILIKE '%sha%';
```

(`jsonb_path_ops` is smaller and faster but only supports containment `@>` and jsonpath operators. The default `jsonb_ops` also supports key-exists operators like `?`.)

| Index type | Good for |
|---|---|
| B-tree (default) | equality, ranges, sorting, prefix LIKE: almost everything |
| Hash | equality only; rarely better than B-tree |
| GIN | JSONB containment, full-text search, arrays, trigram substring search |
| GiST | geometric data, ranges, exclusion constraints (no overlapping bookings) |
| BRIN | huge append-only tables where values follow insert order (event logs by time); tiny index |
| HNSW / IVFFlat (pgvector) | approximate nearest-neighbour search on embeddings; see [Data modeling, NoSQL and pgvector](lesson:db-modeling-nosql) |

## When an index is NOT used

Interviewers love this list. For each case, know the fix.

1. **A function or cast on the indexed column.** The index stores `applied_at`, not `applied_at::date`.

   ```sql
   WHERE applied_at::date = '2026-11-04'                              -- can't use index on applied_at
   WHERE applied_at >= '2026-11-04' AND applied_at < '2026-11-05'     -- can ("sargable")
   ```
   The other fix is an expression index on exactly that expression.

2. **Leading wildcard.** `email LIKE '%@gmail.com'` has no known prefix to seek to. Use a trigram GIN index, or store the domain in its own column. (Prefix `LIKE 'asha%'` can use a B-tree when the index uses the C collation or `text_pattern_ops`.)

3. **Low selectivity.** If `status = 'applied'` matches 60% of rows, jumping between index and heap for each row (random I/O) is slower than reading the table sequentially. The planner correctly picks a Seq Scan. Indexes pay off when a query fetches a **small fraction** of rows.

4. **Type mismatch.** Comparing a `bigint` column to a `numeric` value (`WHERE id = 42.0`) makes Postgres cast the *column* to numeric, so the bigint index can't be used. ORMs and drivers that send parameters with the wrong type cause the same thing. In MySQL, the famous version is a string column compared to a number.

5. **OR across different columns.** `WHERE candidate_id = 1 OR job_id = 10` needs an index on *each* column, which Postgres can combine with a **BitmapOr**. Otherwise it falls back to a Seq Scan. Rewriting as a `UNION` of two indexed queries is another option.

6. **Composite index without its leading column** (the leftmost-prefix rule above).

7. **Stale statistics.** The planner estimates row counts from statistics gathered by `ANALYZE` (autovacuum runs it). After a bulk load, the estimates can be wildly wrong and lead to bad choices. Run `ANALYZE table_name`.

8. **Tiny tables.** A 50-row table fits in one page, and a Seq Scan is the fastest plan. Seeing Seq Scan in a dev database with 10 rows tells you nothing.

9. **Negation.** `<>` and `NOT IN` usually match most of the table, so there's no point using an index.

:::warning[Why not index every column?]
Every index is an extra structure that must be updated on **every INSERT, every DELETE, and every UPDATE that touches an indexed column**. It uses disk and memory (cache) too. In Postgres, updating any indexed column also prevents "HOT" updates, an optimization that avoids touching the indexes at all. Write-heavy tables like event logs and webhook inbox tables should carry only the indexes their queries actually need. Find unused ones with `SELECT relname, indexrelname, idx_scan FROM pg_stat_user_indexes ORDER BY idx_scan;`, and build new ones on live tables with `CREATE INDEX CONCURRENTLY` so writes aren't blocked during the build.
:::

## Reading EXPLAIN and EXPLAIN ANALYZE

- `EXPLAIN query` shows the plan the optimizer **chose**, with estimates. It doesn't run the query.
- `EXPLAIN ANALYZE query` **runs** it and adds actual times and row counts.
- `EXPLAIN (ANALYZE, BUFFERS) query` also shows pages read from cache (`shared hit`) versus from disk (`read`).

:::warning[EXPLAIN ANALYZE executes the statement]
`EXPLAIN ANALYZE DELETE FROM ...` really deletes. For writes, wrap it in a transaction and roll back: `BEGIN; EXPLAIN ANALYZE UPDATE ...; ROLLBACK;`
:::

Before and after an index on a 100k-row `applications` table (the numbers are illustrative):

```text
-- Before: no index on candidate_id
Seq Scan on applications  (cost=0.00..1887.00 rows=2 width=45) (actual time=0.015..8.912 rows=2 loops=1)
  Filter: (candidate_id = 4242)
  Rows Removed by Filter: 99998
Planning Time: 0.071 ms
Execution Time: 8.934 ms

-- After: CREATE INDEX idx_applications_candidate_id ON applications (candidate_id);
Index Scan using idx_applications_candidate_id on applications  (cost=0.29..8.33 rows=2 width=45) (actual time=0.019..0.021 rows=2 loops=1)
  Index Cond: (candidate_id = 4242)
Planning Time: 0.102 ms
Execution Time: 0.038 ms
```

How to read one line:
- `cost=0.00..1887.00`: the planner's estimate in arbitrary units, as **startup cost..total cost**. It's only useful for comparing plans.
- `rows=2`: the **estimated** rows. `actual ... rows=2`: what really happened. **Compare these two first.**
- `actual time=0.015..8.912`: milliseconds to the first row..to the last row, **per loop**.
- `loops=1`: how many times this node ran. Inside a nested loop, the inner node may run thousands of times, so multiply time by loops.
- `Rows Removed by Filter: 99998`: the smoking gun. You read 100k rows to keep 2.

A join plan reads as a tree. **Indented children run first**, and their output feeds the parent:

```text
Hash Join  (cost=27.50..2263.13 rows=20000 width=17) (actual time=0.310..15.540 rows=20112 loops=1)
  Hash Cond: (a.candidate_id = c.id)
  ->  Seq Scan on applications a  (cost=0.00..1637.00 rows=100000 width=13) (actual time=0.006..6.112 rows=100000 loops=1)
  ->  Hash  (cost=22.50..22.50 rows=400 width=12) (actual time=0.290..0.291 rows=402 loops=1)
        Buckets: 1024  Batches: 1  Memory Usage: 26kB
        ->  Seq Scan on candidates c  (cost=0.00..22.50 rows=400 width=12) (actual time=0.004..0.240 rows=402 loops=1)
              Filter: (city = 'Pune'::text)
              Rows Removed by Filter: 1598
```

Read it bottom-up: scan `candidates`, keep the 402 in Pune, build a hash table on them, then stream all of `applications` and probe the hash table. Estimates (400, 20000) are close to actuals (402, 20112), so statistics are healthy. `Batches: 1` means the hash fit in memory. More than one batch means it spilled to disk, and raising `work_mem` would help.

### Plan nodes you should recognize

| Node | What it means | Typical cause |
|---|---|---|
| Seq Scan | read the whole table | no usable index, low selectivity, tiny table |
| Index Scan | walk the index, fetch each matching row from the heap | selective filter on an indexed column |
| Index Only Scan | answer from the index alone (watch `Heap Fetches`) | covering index plus a well-vacuumed table |
| Bitmap Index Scan + Bitmap Heap Scan | collect matching row locations from one or more indexes, then read heap pages in physical order | medium selectivity, or combining indexes (BitmapAnd/BitmapOr) |
| Nested Loop | for each outer row, look up the inner side | small outer input, indexed inner side |
| Hash Join | hash the smaller input, probe with the larger one | large equality joins |
| Merge Join | walk two sorted inputs | inputs already sorted on the key |
| Sort | sort rows; `external merge Disk` means it spilled to disk | ORDER BY, merge joins, window functions without a matching index |
| HashAggregate / GroupAggregate | GROUP BY | aggregation |

### When estimates and actuals disagree

```text
Nested Loop  (cost=0.71..16.76 rows=1 width=24) (actual time=0.051..412.330 rows=48211 loops=1)
```

The planner expected **1 row** and got **48,211**. It chose a nested loop because that's ideal for one row, and then ran it 48k times. Bad estimates are the root cause of most bad plans. Fixes: `ANALYZE` the tables, raise the statistics target on a skewed column, add **extended statistics** (`CREATE STATISTICS`) when columns are correlated (like `city` and `country`), or rewrite predicates the planner can't estimate (functions on columns).

::video{id="P7EUFtjeAmI" title="Postgres Explain Explained — Hussein Nasser"}

## The playbook: "this query is slow, what do you do?"

```mermaid
flowchart TD
  A["1. Find and measure: pg_stat_statements, slow log, traces"] --> B["2. Reproduce with real parameters and realistic data"]
  B --> C["3. EXPLAIN ANALYZE with BUFFERS"]
  C --> D{"4. Where is the time going?"}
  D -- "Seq Scan, many rows removed" --> E["Index or sargable rewrite"]
  D -- "Estimates far from actuals" --> F["ANALYZE, extended statistics"]
  D -- "Sort or hash spilling to disk" --> G["Matching index or more work_mem"]
  D -- "Fast query, called 500 times" --> H["Fix N+1 in the application"]
  E --> I["5. Re-measure and compare before and after"]
  F --> I
  G --> I
  H --> I
  I --> J["6. Still slow: cache, denormalize, materialized view, partition"]
```

1. **Find it and measure it.** Don't guess. `pg_stat_statements` ranks queries by total time:

   ```sql
   SELECT query, calls,
          round(mean_exec_time::numeric, 2)  AS mean_ms,
          round(total_exec_time::numeric)    AS total_ms
   FROM pg_stat_statements
   ORDER BY total_exec_time DESC
   LIMIT 10;
   ```
   A 5 ms query called 2 million times a day can matter more than one 3-second report. Also check the slow query log (`log_min_duration_statement`) and APM traces. Record the baseline: p50 and p95 latency.
2. **Reproduce** with the real parameters, on realistic data volume. Plans on a 100-row dev database are meaningless.
3. **`EXPLAIN (ANALYZE, BUFFERS)`** and find the node where the time goes.
4. **Diagnose**: rows removed by filter, estimate vs actual mismatch, disk sorts, high loop counts, many heap fetches.
5. **Fix the cause**: add or reshape an index (match WHERE, then JOIN, then ORDER BY; mind column order; partial or covering if useful), make predicates sargable, select fewer columns, fix N+1 in the app, ANALYZE.
6. **Re-measure** and keep the numbers: "p95 went from 1.8 s to 40 ms after a composite index on (job_id, status, applied_at)." That sentence is what interviewers remember.
7. If it's still not enough: cache the result, precompute it (materialized view or summary table), add a read replica for reporting, or partition a huge table by time.

:::interview[This query is slow. What do you do?]
"First I measure instead of guessing: I find the query in pg_stat_statements or our traces and note its p95 and how often it runs. Then I reproduce it with real parameters on production-sized data and run EXPLAIN ANALYZE with BUFFERS. I look for the node where the time goes: a sequential scan removing most rows, estimated rows wildly different from actual, a sort spilling to disk, or a nested loop with huge loop counts. The fix follows from that. Usually it's an index that matches the WHERE, join and ORDER BY columns in the right order, or rewriting a predicate so it can use the index, like turning a cast on a timestamp into a range. Sometimes it's stale statistics, and sometimes the real problem is an N+1 pattern in the application. Then I re-measure and record before and after numbers. Only if that isn't enough do I reach for caching, a materialized view or partitioning."
:::

## The N+1 query problem

The most common performance bug in ORM code isn't a slow query. It's **many fast queries**: 1 query to load a list, then 1 more query **per item** to load something related.

**Prisma (TypeScript):**

```ts
// N+1: 1 query for applications + 1 query per application
const apps = await prisma.application.findMany({ where: { jobId: 10 } });
for (const app of apps) {
  const candidate = await prisma.candidate.findUnique({ where: { id: app.candidateId } });
  console.log(candidate?.name, app.status);
}

// Fixed: load the relation in bulk
const appsWithCandidates = await prisma.application.findMany({
  where: { jobId: 10 },
  include: { candidate: true },
});
for (const app of appsWithCandidates) {
  console.log(app.candidate.name, app.status);
}
```

With `include`, Prisma loads the related candidates in one batched query (`WHERE id IN (...)`) or, with its `join` relation-load strategy, in a single SQL query. Either way it's 1–2 queries instead of 501.

**SQLAlchemy (Python):**

```python
from sqlalchemy import select
from sqlalchemy.orm import selectinload

# N+1: lazy loading fires one SELECT per application when .candidate is accessed
apps = session.scalars(select(Application).where(Application.job_id == 10)).all()
for app in apps:
    print(app.candidate.name, app.status)

# Fixed: 2 queries total (applications, then candidates WHERE id IN (...))
stmt = (
    select(Application)
    .where(Application.job_id == 10)
    .options(selectinload(Application.candidate))
)
for app in session.scalars(stmt).all():
    print(app.candidate.name, app.status)
```

- `joinedload` fetches the relation with a JOIN in the same query. It's good for many-to-one (each application has one candidate).
- `selectinload` runs a second `IN (...)` query. Prefer it for **one-to-many collections**, because a JOIN would repeat the parent row per child (the fan-out from [SQL joins](lesson:sql-joins)).
- `raiseload('*')` makes any accidental lazy load raise an error, which is great in tests.

**How to detect N+1:** turn on SQL logging (`echo=True` in SQLAlchemy, `log: ['query']` in Prisma) and watch for the same query repeated with different ids. Count queries per request in tests, or look for "500 identical spans" in traces. In GraphQL, the standard fix is a DataLoader that batches lookups per request.

## Pagination: OFFSET vs keyset

```sql
-- OFFSET pagination: page 501 of 20 rows
SELECT id, candidate_id, applied_at
FROM applications
ORDER BY applied_at DESC, id DESC
LIMIT 20 OFFSET 10000;
```

The database must produce and **throw away 10,000 rows** to return 20, so every page is slower than the one before. Rows inserted while a user pages through also shift everything, so they see duplicates or miss rows.

```sql
-- Keyset (seek / cursor) pagination: continue after the last row the client saw
SELECT id, candidate_id, applied_at
FROM applications
WHERE (applied_at, id) < ($1, $2)          -- applied_at and id of the previous page's last row
ORDER BY applied_at DESC, id DESC
LIMIT 20;

CREATE INDEX idx_apps_applied_at_id ON applications (applied_at, id);
```

The index seeks straight to the position and reads 20 entries, so page 1 and page 50,000 cost the same.

| | OFFSET / LIMIT | Keyset (cursor) |
|---|---|---|
| Cost of deep pages | grows with the offset | constant |
| Consistency during inserts | rows shift: duplicates or skips | stable |
| Jump to page 37 | easy | not possible (only next and previous) |
| Requirements | none | a unique, indexed sort key (add `id` as a tiebreaker) |
| Fits | admin tables, small datasets | infinite scroll, APIs, large tables |

In an API, return the last row's `(applied_at, id)` as an opaque `next_cursor` string (for example base64-encoded JSON).

::video{id="WDJRRNCGIRs" title="dont use offset in your SQL — Hussein Nasser"}

:::yourwork[Your "PostgreSQL optimisation" bullet]
Your project-defense notes ask, for the Conciselabs PostgreSQL optimisation bullet: which query was slow, how you found it, what you changed, and the before and after numbers. This lesson's playbook is the structure for that answer. If you can recall the query, rebuild the story as measure, then plan, then cause, then fix, then numbers. If you can't, the honest move is to reword or remove the bullet, and instead tell the Week 3 Saturday build story: "I seeded 100k rows, captured EXPLAIN ANALYZE before and after, and the composite index took p95 from X to Y." A story you can defend through three follow-up questions beats a vague claim.

The same ideas apply to your MongoDB work. A compound index follows the same prefix rule (MongoDB's guideline is **ESR**: Equality fields, then Sort, then Range), and `explain("executionStats")` is MongoDB's `EXPLAIN ANALYZE`, where `COLLSCAN` means Seq Scan and `IXSCAN` means Index Scan.
:::

## Check yourself

:::question[What is an index, and why does it make lookups faster?]
It's a separate structure, usually a B-tree, that keeps column values sorted with pointers to the rows. Instead of scanning every page (O(n)), the database walks a shallow tree in a few page reads (O(log n)). Because each page holds hundreds of keys, even 100 million rows is only 3–4 levels deep. Linked leaves also make range scans and ORDER BY cheap.
:::

:::question[Explain the leftmost-prefix rule with an example.]
A composite index on (job_id, status, applied_at) is sorted by job_id first, then status, then applied_at, like a phone book sorted by last name then first name. It helps queries that filter on job_id, or job_id and status, or all three, and it can return rows already sorted by applied_at within those. A query on status alone usually can't use it, just as a phone book can't find everyone named Rahul quickly. I put equality columns first and the range or sort column last.
:::

:::question[Name five reasons an index might not be used.]
A function or cast on the column (`applied_at::date = ...`), a leading wildcard LIKE, low selectivity (the query returns a large share of the table, so a sequential scan is cheaper), a type mismatch that casts the column, OR across different columns without an index on each, a composite index whose leading column isn't constrained, stale statistics, or a tiny table.
:::

:::question[Index Scan vs Index Only Scan vs Bitmap Heap Scan?]
An Index Scan walks the index and fetches each matching row from the heap. An Index Only Scan answers entirely from the index because all needed columns are in it (a covering index, perhaps with INCLUDE), as long as the visibility map shows the pages are all-visible. A Bitmap Index Scan collects matching row locations first, then a Bitmap Heap Scan reads those pages in physical order. It's used for medium selectivity or when combining several indexes.
:::

:::question[What's the difference between EXPLAIN and EXPLAIN ANALYZE, and what's the danger?]
EXPLAIN shows the chosen plan with the planner's estimates and doesn't run the query. EXPLAIN ANALYZE actually executes it and adds real timings, row counts and loops, so you can compare estimated and actual rows. The danger is that it really executes writes, so I wrap UPDATE or DELETE in BEGIN ... ROLLBACK.
:::

:::question[The plan estimates 1 row but the actual is 48,000. What does that tell you?]
The planner's statistics are wrong or it can't estimate the predicate, so it probably chose the wrong plan, typically a nested loop that's great for 1 row and terrible for 48,000. I'd run ANALYZE, check for correlated columns that need extended statistics, increase the statistics target on skewed columns, or rewrite predicates that wrap columns in functions.
:::

:::question[What is the N+1 problem and how do you fix it?]
Loading a list with one query and then running one more query per item to fetch a relation: 1 + N queries, each fast, but together slow because of round trips. It usually comes from ORM lazy loading. The fix is eager loading: Prisma `include`, SQLAlchemy `selectinload` (best for collections) or `joinedload` (good for many-to-one), or a hand-written JOIN or IN query. I detect it with SQL logging and query counts per request.
:::

:::question[OFFSET vs keyset pagination?]
OFFSET makes the database generate and discard all skipped rows, so deep pages get slower, and concurrent inserts cause duplicates or skipped rows. Keyset pagination filters on the last seen sort key, like `WHERE (applied_at, id) < (last_applied_at, last_id)`, with an index on those columns, so every page costs the same and results stay stable. The trade-off is no random page jumps and the need for a unique sort key.
:::

:::question[Why not index every column? Does Postgres index foreign keys automatically?]
Every index slows every insert and delete, and every update that touches its columns. It also uses disk and cache, and in Postgres it can prevent HOT updates. So I index for actual query patterns and drop unused indexes found via pg_stat_user_indexes. Postgres automatically indexes primary keys and unique constraints, but not foreign key columns, so I usually add those myself because joins and cascading deletes need them.
:::

:::question[What's your step-by-step approach to a slow query?]
Measure first: find it in pg_stat_statements or traces and record p50/p95 and call count. Reproduce with real parameters and data volume. Run EXPLAIN (ANALYZE, BUFFERS) and find the expensive node. Fix the cause: index or sargable rewrite, statistics, N+1 in the app. Then re-measure and report the before and after. Caching, materialized views or partitioning come only after that.
:::

## Say it out loud

1. Draw a B-tree and explain, in 60 seconds, why a lookup on 100 million rows takes about 4 page reads.
2. Answer "this query is slow, what do you do?" using the playbook, ending with a before and after number.
3. Explain N+1 with the Prisma example, and why `selectinload` beats `joinedload` for one-to-many collections.
