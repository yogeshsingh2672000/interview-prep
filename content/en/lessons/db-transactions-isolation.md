---
title: Transactions, Isolation and Locking
summary: Explain ACID with concrete failures, write correct transactions in Python and TypeScript, walk through each isolation anomaly as a two-session timeline, say what each Postgres isolation level really prevents, and choose between row locks, optimistic locking, retries and idempotency keys.
week: 3
order: 3
minutes: 32
tags: [sql, databases, postgres, transactions, concurrency]
---

Most bugs in this lesson never appear on your laptop. They need **two things happening at once**: two workers processing the same webhook, two recruiters booking the same slot, a crash halfway through a multi-step write. That's why interviewers ask about them: the answers show whether you've thought about production. The goal is to be able to draw a two-session timeline for each anomaly and name the fix.

## What a transaction is

A **transaction** groups several statements into one unit of work: either **all** of them take effect, or **none** do.

```sql
BEGIN;
INSERT INTO interviews (application_id, scheduled_at, duration_min)
VALUES (100, '2026-11-20 10:00+00', 30);
UPDATE applications SET status = 'interviewing' WHERE id = 100;
COMMIT;      -- or ROLLBACK; to undo everything since BEGIN
```

Outside an explicit `BEGIN`, Postgres runs each statement as its own tiny transaction (**autocommit**).

`SAVEPOINT name` / `ROLLBACK TO SAVEPOINT name` let you undo part of a transaction. That's useful when one optional step may fail without abandoning the rest.

## ACID, with a failure for each letter

| Letter | Guarantee | What goes wrong without it (interview platform) | How Postgres provides it |
|---|---|---|---|
| **A**tomicity | all or nothing | The server crashes after inserting the interview but before updating the application, leaving an interview for an application still marked "applied" | Uncommitted changes are never made visible; on crash or ROLLBACK they're simply discarded |
| **C**onsistency | each transaction moves the DB from one valid state to another; constraints always hold | A bug writes `ai_score = 140`, or an interview for application 999 that doesn't exist | Constraints (`CHECK`, `FOREIGN KEY`, `UNIQUE`, `NOT NULL`) reject the statement and the transaction fails |
| **I**solation | concurrent transactions don't see each other's half-finished work (to a configurable degree) | A dashboard reads a score that's later rolled back; two workers both spend the last credit | MVCC snapshots plus row locks; strength depends on the isolation level |
| **D**urability | once COMMIT returns, the change survives a crash | The candidate is told "interview booked", the DB crashes, and the booking is gone | The change is written to the **write-ahead log (WAL)** and flushed to disk *before* COMMIT returns |

Two nuances worth saying in an interview:
- **C is the odd one out.** The database enforces only the rules you declare. "A candidate can't have two open applications for the same job" is consistent only if you add a unique constraint for it. Push invariants into constraints, so that buggy or LLM-generated code can't break them.
- **D has tunable trade-offs.** `synchronous_commit = off` returns before the WAL flush (faster, but a crash can lose the last few hundred milliseconds of commits). Durability against *disk* loss needs replicas or backups.

::video{id="GAe5oB742dw" title="ACID Properties in Databases With Examples — ByteByteGo"}

## Transactions in application code

The most common real bug isn't SQL. It's **running the statements of one transaction on different connections**.

**Python (psycopg 3):**

```python
import psycopg

with psycopg.connect("dbname=interviews") as conn:
    with conn.transaction():
        conn.execute(
            "INSERT INTO interviews (application_id, scheduled_at, duration_min) "
            "VALUES (%s, %s, %s)",
            (100, "2026-11-20 10:00+00", 30),
        )
        conn.execute(
            "UPDATE applications SET status = 'interviewing' WHERE id = %s",
            (100,),
        )
    # Leaving the block normally commits; an exception inside rolls back and re-raises.
```

**TypeScript (node-postgres):**

```ts
import { Pool } from "pg";

const pool = new Pool();

export async function scheduleInterview(applicationId: number, when: Date) {
  const client = await pool.connect();          // ONE connection for the whole transaction
  try {
    await client.query("BEGIN");
    await client.query(
      "INSERT INTO interviews (application_id, scheduled_at, duration_min) VALUES ($1, $2, 30)",
      [applicationId, when],
    );
    await client.query("UPDATE applications SET status = 'interviewing' WHERE id = $1", [applicationId]);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();                             // always return the connection to the pool
  }
}
```

If you called `pool.query("BEGIN")` and then `pool.query(...)`, each call could use a **different pooled connection**. Your `BEGIN` would apply to one connection and your `UPDATE` would autocommit on another. It looks like a transaction and isn't one.

**Prisma** wraps all of this for you:

```ts
await prisma.$transaction(async (tx) => {
  const company = await tx.company.update({
    where: { id: 7 },
    data: { interviewCredits: { decrement: 1 } },
  });
  if (company.interviewCredits < 0) throw new Error("No credits left");   // throwing rolls back
  await tx.interview.create({
    data: { applicationId: 100, scheduledAt: new Date(), durationMin: 30 },
  });
});
```

:::warning[Never call an LLM inside a database transaction]
An OpenAI or ElevenLabs call can take seconds. Inside a transaction, it holds a pooled connection, any row locks you've taken, and an old MVCC snapshot that stops VACUUM from cleaning up dead rows. Under load, this is how a pool of 20 connections gets exhausted. Do slow external work **before** or **after** the transaction, and keep transactions to milliseconds.
:::

## Isolation anomalies: five timelines

Each timeline below shows two sessions, A and B, running at the same time. Read top to bottom.

### 1. Dirty read: seeing uncommitted data

| Step | Session A | Session B |
|---|---|---|
| 1 | `BEGIN; UPDATE interviews SET ai_score = 95 WHERE id = 1000;` | |
| 2 | | `SELECT ai_score FROM interviews WHERE id = 1000;` would see **95** if dirty reads were allowed |
| 3 | `ROLLBACK;` | |
| 4 | | B has already emailed the candidate "you scored 95", a score that never existed |

**Postgres never allows dirty reads**, at any level. B sees 72 at step 2.

### 2. Non-repeatable read: the same row changes under you

| Step | Session A (building a report) | Session B |
|---|---|---|
| 1 | `BEGIN; SELECT ai_score FROM interviews WHERE id = 1000;` gives **72** | |
| 2 | | `UPDATE interviews SET ai_score = 80 WHERE id = 1000;` (autocommit) |
| 3 | `SELECT ai_score FROM interviews WHERE id = 1000;` gives **80** | |
| 4 | `COMMIT;` | |

The report's summary says 72 and its detail section says 80. This is allowed under **Read Committed**, Postgres's default, because each *statement* sees the latest committed data.

### 3. Phantom read: new rows appear in a repeated query

| Step | Session A | Session B |
|---|---|---|
| 1 | `BEGIN; SELECT COUNT(*) FROM interviews WHERE application_id = 102;` gives **2** | |
| 2 | | `INSERT INTO interviews (application_id, scheduled_at, duration_min) VALUES (102, '2026-11-20 10:00+00', 30);` (autocommit) |
| 3 | same `SELECT COUNT(*)` gives **3** | |

A non-repeatable read is an *existing* row changing. A phantom is the *set* of rows matching a condition changing. Under Postgres's **Repeatable Read**, step 3 still returns 2.

### 4. Lost update: two read-modify-write cycles overwrite each other

Client companies buy interview credits: `companies(id, interview_credits)`. Company 7 has 10 credits, and two interviews start at the same moment. The code reads the value, subtracts 1 in the application, and writes it back:

| Step | Session A | Session B |
|---|---|---|
| 1 | `BEGIN; SELECT interview_credits FROM companies WHERE id = 7;` gives 10 | |
| 2 | | `BEGIN; SELECT interview_credits FROM companies WHERE id = 7;` gives 10 |
| 3 | `UPDATE companies SET interview_credits = 9 WHERE id = 7; COMMIT;` | |
| 4 | | `UPDATE companies SET interview_credits = 9 WHERE id = 7; COMMIT;` |

Final value 9, but two interviews ran, so it should be 8. One update was **lost**. Under Read Committed this succeeds silently. Fixes, from simplest:

1. **Do the arithmetic in the database, atomically:**
   ```sql
   UPDATE companies
   SET interview_credits = interview_credits - 1
   WHERE id = 7 AND interview_credits > 0
   RETURNING interview_credits;      -- no row returned = no credits left
   ```
   The second session's `UPDATE` waits for the first one's row lock, then re-reads the *new* value. That's correct even under Read Committed.
2. **Lock the row when reading** with `SELECT ... FOR UPDATE` (pessimistic locking, below).
3. **Repeatable Read**: B's update at step 4 fails with `could not serialize access due to concurrent update`, and the app retries.
4. **Optimistic locking** with a version column (below).

### 5. Write skew: two valid decisions that are invalid together

Rule: an interviewer can't be double-booked. The booking code checks first, then inserts:

| Step | Session A (books application 100) | Session B (books application 104) |
|---|---|---|
| 1 | `BEGIN ISOLATION LEVEL REPEATABLE READ;` | `BEGIN ISOLATION LEVEL REPEATABLE READ;` |
| 2 | `SELECT COUNT(*) FROM bookings WHERE interviewer_id = 3 AND slot_start = '2026-11-20 10:00+00';` gives 0 | same query gives 0 |
| 3 | `INSERT INTO bookings (interviewer_id, slot_start, application_id) VALUES (3, '2026-11-20 10:00+00', 100);` | `INSERT ... VALUES (3, '2026-11-20 10:00+00', 104);` |
| 4 | `COMMIT;` succeeds | `COMMIT;` succeeds |

The interviewer now has two candidates at 10:00. Each transaction read a consistent snapshot and made a decision that was valid *on its snapshot*, but they wrote **different rows**, so nothing conflicted. (The textbook version is two on-call doctors who each see "the other one is on call" and both go off call.) **Repeatable Read does not prevent write skew.** Fixes:

- **A constraint**, the best option when the rule can be expressed as one:
  ```sql
  ALTER TABLE bookings ADD CONSTRAINT one_booking_per_slot UNIQUE (interviewer_id, slot_start);

  -- For overlapping time ranges rather than exact slots: an exclusion constraint
  CREATE EXTENSION IF NOT EXISTS btree_gist;
  ALTER TABLE bookings ADD CONSTRAINT no_overlap
    EXCLUDE USING gist (interviewer_id WITH =, during WITH &&);   -- during is a tstzrange
  ```
- **Serializable** isolation: Postgres detects the dangerous pattern and aborts one transaction with a serialization failure, and you retry.
- **Lock a common row** first (for example `SELECT ... FROM interviewers WHERE id = 3 FOR UPDATE`), so the two bookings take turns.

## Isolation levels: the standard vs what Postgres does

The SQL standard defines four levels by which anomalies they must prevent. Postgres implements them with MVCC snapshots, and it's **stronger** than the standard requires in places:

| Level (Postgres behaviour) | Dirty read | Non-repeatable read | Phantom | Lost update | Write skew |
|---|---|---|---|---|---|
| Read Uncommitted (behaves as Read Committed) | no | possible | possible | possible | possible |
| **Read Committed** (default) | no | possible | possible | possible with app-side read-modify-write | possible |
| **Repeatable Read** (snapshot isolation) | no | no | **no** (the standard allows it) | no: raises an error, so retry | possible |
| **Serializable** (SSI) | no | no | no | no | no: raises an error, so retry |

- **Read Committed**: every **statement** gets a fresh snapshot of committed data.
- **Repeatable Read**: the whole **transaction** uses one snapshot, taken at its first statement. If you try to update a row someone else changed since your snapshot, you get SQLSTATE `40001` (serialization failure).
- **Serializable**: Postgres's *Serializable Snapshot Isolation* tracks read/write dependencies between concurrent transactions and aborts one if the outcome couldn't have happened in any serial order. It doesn't block more, it **aborts more**, so the application **must retry** on `40001`.

```sql
BEGIN ISOLATION LEVEL SERIALIZABLE;
-- ...
COMMIT;
```

For comparison: MySQL InnoDB defaults to Repeatable Read (using locks on index ranges, called gap locks), while Postgres, Oracle and SQL Server default to Read Committed. "What's your database's default isolation level?" is a common screening question.

## MVCC: how readers and writers don't block each other

Postgres uses **Multi-Version Concurrency Control**. An `UPDATE` doesn't overwrite a row in place. It writes a **new version** and marks the old one as expired. Each version records which transaction created it (`xmin`) and which expired it (`xmax`).

After transaction 502 runs `UPDATE interviews SET ai_score = 80 WHERE id = 1000`:

| Version | ai_score | xmin (created by) | xmax (expired by) |
|---|---|---|---|
| old | 72 | 480 | 502 |
| new | 80 | 502 | none |

A **snapshot** records which transactions had committed at the moment it was taken. A transaction whose snapshot predates 502's commit sees 72. Later snapshots see 80. Consequences:

- **Readers never block writers, and writers never block readers.** Each reader just picks the version its snapshot allows.
- **Writers block writers on the same row.** The second `UPDATE` waits for the first to commit or roll back.
- Old versions become garbage ("dead tuples"). **VACUUM** (usually autovacuum) reclaims them once no snapshot can see them. A long-running or idle-in-transaction session keeps an old snapshot alive and blocks cleanup, so tables **bloat**. That's one more reason not to hold transactions open around LLM calls.

::video{id="pomxJOFVcQs" title="Relational Database ACID Transactions (Explained by Example) — Hussein Nasser"}

## Locking: pessimistic and optimistic

### Pessimistic: lock the row when you read it

```sql
BEGIN;
SELECT interview_credits FROM companies WHERE id = 7 FOR UPDATE;   -- B blocks here until A finishes
-- application checks the value is > 0
UPDATE companies SET interview_credits = interview_credits - 1 WHERE id = 7;
COMMIT;                                                            -- lock released
```

Row locks are held **until the transaction ends**. Variants:
- `FOR UPDATE NOWAIT`: fail immediately instead of waiting.
- `FOR UPDATE SKIP LOCKED`: skip rows someone else has locked. This is the standard way to build a **job queue in Postgres**, where several workers each grab a different job and never wait on each other:

```sql
UPDATE resume_jobs
SET status = 'processing', started_at = now()
WHERE id = (
  SELECT id FROM resume_jobs
  WHERE status = 'pending'
  ORDER BY created_at
  LIMIT 1
  FOR UPDATE SKIP LOCKED
)
RETURNING id;
```

- `FOR SHARE`: others can read-lock too, but nobody can update.
- DDL like `ALTER TABLE` takes table-level locks that can block all traffic. Schema migrations on busy tables need care (`CREATE INDEX CONCURRENTLY`, short `lock_timeout`).

### Optimistic: detect conflicts at write time

Add a `version` column and only update if nobody changed the row since you read it:

```sql
-- Read: SELECT id, notes, version FROM candidates WHERE id = 1;   gives version = 4
UPDATE candidates
SET notes = $1, version = version + 1
WHERE id = $2 AND version = $3;      -- $3 = 4, the version we read
-- 1 row updated: success. 0 rows: someone saved first, so reload, merge, or return HTTP 409
```

| | Pessimistic (`FOR UPDATE`) | Optimistic (version column) |
|---|---|---|
| Assumes | conflicts are likely | conflicts are rare |
| Cost | waiting; risk of deadlocks; holds locks | wasted work and retries on conflict |
| Works across HTTP requests / user think time | no: you can't hold a lock while a user edits a form | yes |
| Good for | short critical sections with contention: credits, inventory, job queues | user edits like recruiter notes and candidate profiles; APIs (ETag / If-Match) |

## Deadlocks

Two transactions each hold a lock the other needs:

```mermaid
sequenceDiagram
  participant A as Session A
  participant DB as Postgres
  participant B as Session B
  A->>DB: UPDATE interviews WHERE id = 1000
  DB-->>A: row 1000 locked by A
  B->>DB: UPDATE interviews WHERE id = 1001
  DB-->>B: row 1001 locked by B
  A->>DB: UPDATE interviews WHERE id = 1001
  Note over A,DB: A waits for B
  B->>DB: UPDATE interviews WHERE id = 1000
  Note over DB: B waits for A, a cycle
  DB-->>B: ERROR deadlock detected, B is rolled back
  DB-->>A: lock granted, A continues
```

Postgres checks for cycles after `deadlock_timeout` (1 second by default), aborts one transaction with SQLSTATE `40P01`, and lets the other continue. A realistic cause: a batch re-scoring job updates interviews in one order while an API request updates the same rows in another order. Prevention:

- **Lock in a consistent order**, for example always update rows sorted by id (`... WHERE id = ANY($1) ORDER BY id FOR UPDATE`).
- Keep transactions **short**, and take the locks you need up front.
- **Retry** the aborted transaction. Deadlocks can be made rare, not impossible.

## Retries and idempotency

Several things in this lesson end with "retry": serialization failures (`40001`), deadlocks (`40P01`), and network errors where you don't know whether the COMMIT happened. Retrying a **whole transaction** is safe, because the failed attempt rolled back completely:

```python
import time
import psycopg
from psycopg import errors

RETRYABLE = (errors.SerializationFailure, errors.DeadlockDetected)

def consume_credit(conn: psycopg.Connection, company_id: int) -> int:
    for attempt in range(5):
        try:
            with conn.transaction():
                conn.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ")
                (credits,) = conn.execute(
                    "SELECT interview_credits FROM companies WHERE id = %s", (company_id,)
                ).fetchone()
                if credits <= 0:
                    raise ValueError("no credits left")
                conn.execute(
                    "UPDATE companies SET interview_credits = %s WHERE id = %s",
                    (credits - 1, company_id),
                )
                return credits - 1
        except RETRYABLE:
            time.sleep(0.05 * 2 ** attempt)    # back off, then rerun the whole transaction
    raise RuntimeError("gave up after 5 attempts")
```

(The atomic `UPDATE ... SET interview_credits = interview_credits - 1` from earlier is simpler. This version shows the retry pattern you need whenever logic must read, decide, then write.)

Retries create a new problem: **anything outside the database can't be rolled back.** If the transaction succeeded but the response was lost, a retry could book a second interview, send a second email, or start a second ElevenLabs session. The fix is **idempotency**: performing an operation twice has the same effect as performing it once.

- **Idempotency keys.** The client sends a unique key per logical operation, and the server records it in the same transaction as the work:
  ```sql
  CREATE TABLE idempotency_keys (
    key         text PRIMARY KEY,
    response    jsonb,
    created_at  timestamptz NOT NULL DEFAULT now()
  );
  -- In the request's transaction:
  INSERT INTO idempotency_keys (key) VALUES ($1)
  ON CONFLICT (key) DO NOTHING
  RETURNING key;   -- no row returned: duplicate request, so return the stored response
  ```
- **Natural unique constraints.** `UNIQUE (interviewer_id, slot_start)` makes double-booking impossible, however many retries happen.
- **Deduplicating at-least-once events.** Webhooks get redelivered, so store the provider's event id with a unique constraint and `ON CONFLICT (event_id) DO NOTHING`.
- **The outbox pattern** for side effects: in the same transaction as the business change, insert a row into an `outbox` table ("send booking email to candidate 1"). A separate worker sends it and marks it done. The email can still go out twice in rare cases, so include an idempotency key in the downstream call too.

:::interview[How do you make an operation safe to retry?]
"I separate the two problems. Inside the database, I make the transaction itself retryable: keep it short, catch serialization failures and deadlocks, and rerun the whole transaction with backoff, since a failed attempt rolls back completely. Across the network, I make the operation idempotent: the client sends an idempotency key, I insert it under a unique constraint in the same transaction as the work, and a duplicate request gets the stored result instead of doing the work again. Where the business rule allows, I also use natural unique constraints, like one booking per interviewer per slot, and for side effects like emails or third-party API calls I use an outbox table so they're only triggered by committed data."
:::

:::yourwork[Mapping this to the interview platform you built]
At Tern, a real-time voice interview platform has every ingredient in this lesson: webhooks from providers like LiveKit that can be delivered more than once, scheduling that can double-book, usage or credits that must not be lost, and a resume-processing workflow where several workers may pick up the same job. Before an interview, check what your code actually did. Was there a unique constraint on event ids? Did workers claim jobs with something like `SKIP LOCKED`, or a queue service such as SQS (which is also at-least-once)? If it handled these, describe it confidently. If it didn't, say what you'd add now and why. That's a strong answer too.

Since you use MongoDB: single-document updates are atomic (`$inc` on a credits field is the equivalent of `SET x = x - 1`), multi-document transactions exist (since 4.0) but cost more, and the same idempotency patterns (a unique index on an event id) apply directly.
:::

## Check yourself

:::question[Explain ACID with an example of each property failing.]
Atomicity: a crash between inserting an interview and updating the application's status would leave half a change, and transactions roll it back. Consistency: constraints like CHECK (ai_score BETWEEN 0 AND 100) or foreign keys reject invalid states. Isolation: concurrent transactions don't see each other's uncommitted work, so a dashboard never shows a score that gets rolled back. Durability: once COMMIT returns, the change is in the write-ahead log on disk and survives a crash.
:::

:::question[What's the difference between a dirty read, a non-repeatable read and a phantom read?]
A dirty read sees another transaction's uncommitted change, which may be rolled back. Postgres never allows it. A non-repeatable read is when re-reading the same row in one transaction returns a different committed value. A phantom is when re-running a query with a condition returns a different set of rows because another transaction inserted or deleted matching rows. Read Committed allows the last two; Repeatable Read in Postgres prevents both.
:::

:::question[What is a lost update, and how do you prevent it?]
Two transactions read the same value, both compute a new value in application code, and both write it, so one change overwrites the other. For example, two interviews both read 10 credits and both write 9. Fixes: do the arithmetic atomically in SQL (SET credits = credits - 1), lock the row with SELECT ... FOR UPDATE, use Repeatable Read and retry on serialization errors, or use optimistic locking with a version column.
:::

:::question[What is write skew, and why doesn't Repeatable Read stop it?]
Two transactions read overlapping data, each makes a decision that's valid on its own snapshot, and each writes a different row, so together they break a rule. An example is two bookings for the same interviewer slot after both saw it free. Snapshot isolation only detects conflicts on the same rows, so it doesn't notice. Prevent it with a constraint (unique or exclusion), Serializable isolation with retries, or by locking a shared row first.
:::

:::question[What isolation level does Postgres use by default, and what does Repeatable Read mean in Postgres?]
Read Committed: each statement sees a fresh snapshot of committed data. Repeatable Read in Postgres is snapshot isolation: the whole transaction sees one snapshot, so it prevents non-repeatable reads and also phantoms, which the SQL standard would allow. If you update a row someone else changed since your snapshot, you get a serialization error and must retry. Write skew is still possible; only Serializable prevents it.
:::

:::question[How does MVCC let readers and writers avoid blocking each other?]
An update writes a new row version instead of overwriting, and each version records the transactions that created and expired it. Each transaction reads through a snapshot that decides which version it sees, so readers never wait for writers and writers never wait for readers. Only two writers on the same row block each other. Old versions are cleaned up by VACUUM, and long-open transactions delay that cleanup and cause bloat.
:::

:::question[Optimistic vs pessimistic locking: when do you use each?]
Pessimistic locking (SELECT ... FOR UPDATE) locks the row when you read it, so others wait. It suits short, high-contention critical sections like credits or job queues. Optimistic locking reads freely and only writes if a version column is unchanged; zero rows updated means a conflict, so you reload or retry. It suits low-contention cases and anything spanning user think time or multiple HTTP requests, where you can't hold a lock.
:::

:::question[What causes a deadlock, and how do you handle it?]
Two transactions each hold a lock the other needs, for example A locked row 1000 and wants 1001 while B holds 1001 and wants 1000. Postgres detects the cycle after deadlock_timeout and aborts one with error 40P01. I prevent most of them by acquiring locks in a consistent order (sorted ids) and keeping transactions short, and I still retry the aborted transaction, because deadlocks can't be ruled out completely.
:::

:::question[How do you make retries safe?]
Retry whole transactions, never single statements, on serialization failures and deadlocks, with backoff. A failed attempt rolls back completely, so it's safe. For effects visible outside the database, make the operation idempotent: an idempotency key stored under a unique constraint in the same transaction, natural unique constraints, deduplicating webhook event ids with ON CONFLICT DO NOTHING, and an outbox table for emails and third-party calls.
:::

:::question[Why shouldn't you call an LLM API inside a database transaction?]
The call can take seconds. Meanwhile the transaction holds a pooled connection, any row locks, and an old MVCC snapshot that blocks VACUUM. Under load that exhausts the connection pool, makes other requests wait on locks, and bloats tables. Do the external call before or after the transaction, or record the intent in an outbox and let a worker do it.
:::

## Say it out loud

1. Draw the lost-update timeline for the interview credits, then give three different fixes and when you'd pick each.
2. Explain write skew using the double-booked interviewer, and why a unique constraint is the best fix.
3. Explain what Postgres's default isolation level guarantees and what it doesn't, in under 60 seconds.
