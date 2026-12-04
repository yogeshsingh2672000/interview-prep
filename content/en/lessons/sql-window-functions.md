---
title: Window Functions
summary: Compute rankings, running totals, moving averages, previous/next values and top-N per group without collapsing rows, using OVER, PARTITION BY, ORDER BY and frames, and know exactly how ROW_NUMBER, RANK and DENSE_RANK differ.
week: 3
order: 1
minutes: 30
tags: [sql, databases, postgres, window-functions]
---

Window functions are the most common "medium/hard" SQL interview topic, and in real analytics work they replace pages of self joins. The idea is simple: **compute something across a set of related rows, but keep every row.** `GROUP BY` collapses each group into one row. A window function attaches the group-level answer to each row instead.

## The data for this lesson

After another week of interviews, the platform has a flattened view, `interview_results`, joining candidates, applications, jobs and interviews. Farah, Gita and Hugo are new candidates, and Dara's interview has now been scored.

**interview_results**

| candidate | job | day | ai_score |
|---|---|---|---|
| Asha | AI Engineer | 2026-11-08 | 72 |
| Ben | AI Engineer | 2026-11-09 | 91 |
| Dara | AI Engineer | 2026-11-15 | 85 |
| Farah | AI Engineer | 2026-11-16 | 91 |
| Chen | Data Analyst | 2026-11-07 | 64 |
| Gita | Data Analyst | 2026-11-10 | 78 |
| Hugo | Data Analyst | 2026-11-12 | 78 |

Notice the deliberate ties: two 91s in AI Engineer and two 78s in Data Analyst. Ties are where ranking functions differ.

::video{id="Ww71knvhQ-s" title="SQL Window Function: RANK, DENSE RANK, LEAD/LAG — techTFQ"}

## Window vs GROUP BY

Average score per job with `GROUP BY` gives two rows:

```sql
SELECT job, ROUND(AVG(ai_score), 2) AS job_avg
FROM interview_results
GROUP BY job;
```

| job | job_avg |
|---|---|
| AI Engineer | 84.75 |
| Data Analyst | 73.33 |

The same average as a window function keeps all seven rows, so you can compare each candidate to their job's average:

```sql
SELECT candidate, job, ai_score,
       ROUND(AVG(ai_score) OVER (PARTITION BY job), 2)            AS job_avg,
       ROUND(ai_score - AVG(ai_score) OVER (PARTITION BY job), 2) AS vs_avg
FROM interview_results
ORDER BY job, candidate;
```

| candidate | job | ai_score | job_avg | vs_avg |
|---|---|---|---|---|
| Asha | AI Engineer | 72 | 84.75 | -12.75 |
| Ben | AI Engineer | 91 | 84.75 | 6.25 |
| Dara | AI Engineer | 85 | 84.75 | 0.25 |
| Farah | AI Engineer | 91 | 84.75 | 6.25 |
| Chen | Data Analyst | 64 | 73.33 | -9.33 |
| Gita | Data Analyst | 78 | 73.33 | 4.67 |
| Hugo | Data Analyst | 78 | 73.33 | 4.67 |

Doing this without a window function would take a join back to a grouped subquery.

## Anatomy of OVER

```sql
function(args) OVER (
  PARTITION BY ...   -- split rows into independent groups (optional)
  ORDER BY ...       -- order rows inside each partition (optional)
  ROWS/RANGE ...     -- the frame: which rows around the current one to use (optional)
)
```

```mermaid
flowchart LR
  A["Rows left after WHERE, GROUP BY, HAVING"] --> B["Split into partitions"]
  B --> C["Sort inside each partition"]
  C --> D["For each row, pick its frame"]
  D --> E["Compute the function and attach it as a column"]
```

- **PARTITION BY**: like `GROUP BY`, but without collapsing. Leave it out and the whole result is one partition.
- **ORDER BY** (inside `OVER`): needed for rankings, `LAG`/`LEAD` and running totals. It's independent of the query's final `ORDER BY`.
- **Frame**: for aggregate-style functions (`SUM`, `AVG`, `FIRST_VALUE`...), which rows of the partition count for the current row.

### Where windows sit in the logical order

Window functions are computed in the **SELECT** step: after `WHERE`, `GROUP BY` and `HAVING`, and before `DISTINCT`, `ORDER BY` and `LIMIT`. Two consequences:

1. You **can't** use a window function in `WHERE`. To filter on one, compute it in a subquery or CTE, then filter outside. (Some warehouses such as Snowflake, BigQuery and DuckDB have a `QUALIFY` clause for this; Postgres doesn't.)
2. You **can** apply a window function over aggregates, because grouping has already happened:

```sql
SELECT job_id,
       COUNT(*) AS apps,
       ROUND(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (), 1) AS pct_of_all
FROM applications
GROUP BY job_id
ORDER BY job_id;
```

| job_id | apps | pct_of_all |
|---|---|---|
| 10 | 3 | 60.0 |
| 20 | 1 | 20.0 |
| 30 | 1 | 20.0 |

`SUM(COUNT(*)) OVER ()` reads as "sum the per-group counts across all groups". `OVER ()` with empty parentheses means one window containing every row.

## ROW_NUMBER vs RANK vs DENSE_RANK

```sql
SELECT job, candidate, ai_score,
       ROW_NUMBER() OVER w AS row_num,
       RANK()       OVER w AS rnk,
       DENSE_RANK() OVER w AS dense_rnk
FROM interview_results
WINDOW w AS (PARTITION BY job ORDER BY ai_score DESC)
ORDER BY job, ai_score DESC;
```

| job | candidate | ai_score | row_num | rnk | dense_rnk |
|---|---|---|---|---|---|
| AI Engineer | Ben | 91 | 1 | 1 | 1 |
| AI Engineer | Farah | 91 | 2 | 1 | 1 |
| AI Engineer | Dara | 85 | 3 | 3 | 2 |
| AI Engineer | Asha | 72 | 4 | 4 | 3 |
| Data Analyst | Gita | 78 | 1 | 1 | 1 |
| Data Analyst | Hugo | 78 | 2 | 1 | 1 |
| Data Analyst | Chen | 64 | 3 | 3 | 2 |

| Function | Ties get | After a tie | Think of it as |
|---|---|---|---|
| `ROW_NUMBER()` | different numbers (arbitrary order!) | continues 1, 2, 3, 4 | a unique position |
| `RANK()` | the same number | **skips**: 1, 1, 3 | sports ranking ("joint first, then third") |
| `DENSE_RANK()` | the same number | **no gap**: 1, 1, 2 | "the 2nd-best distinct score" |

The `WINDOW w AS (...)` clause names a window so several functions can reuse it.

:::warning[ROW_NUMBER with ties is nondeterministic]
Ben and Farah both scored 91, so which one gets `row_num = 1` is arbitrary and can change between runs. If you use `ROW_NUMBER()` to pick "the" top row, add a **tiebreaker** that makes the order unique: `ORDER BY ai_score DESC, day` (earlier interview wins), or end with a unique id.
:::

## Top-N per group

The most-asked window question. Top 2 candidates per job:

```sql
WITH ranked AS (
  SELECT job, candidate, ai_score,
         ROW_NUMBER() OVER (PARTITION BY job ORDER BY ai_score DESC, day) AS rn
  FROM interview_results
)
SELECT job, candidate, ai_score
FROM ranked
WHERE rn <= 2
ORDER BY job, rn;
```

| job | candidate | ai_score |
|---|---|---|
| AI Engineer | Ben | 91 |
| AI Engineer | Farah | 91 |
| Data Analyst | Gita | 78 |
| Data Analyst | Hugo | 78 |

The function you pick changes the answer, so choose it from the question's wording:

| The question says... | Use | AI Engineer result for "top 2" |
|---|---|---|
| "exactly N rows per group" | `ROW_NUMBER() <= 2` | Ben, Farah |
| "everyone within the top N positions" | `RANK() <= 2` | Ben, Farah (Dara is rank 3) |
| "everyone with one of the top N distinct scores" | `DENSE_RANK() <= 2` | Ben, Farah, Dara |

In an interview, **say which interpretation you're choosing and why.** That's often what's being tested ([LeetCode 185, Department Top Three Salaries](https://leetcode.com/problems/department-top-three-salaries/), wants `DENSE_RANK`).

## Frames: running totals and moving averages

Daily application counts:

```sql
WITH daily_apps(day, apps) AS (
  VALUES ('2026-11-02'::date, 3), ('2026-11-03', 1), ('2026-11-04', 4),
         ('2026-11-05', 2), ('2026-11-06', 5)
)
SELECT day, apps,
       SUM(apps) OVER (ORDER BY day) AS running_total,
       ROUND(AVG(apps) OVER (ORDER BY day
                             ROWS BETWEEN 2 PRECEDING AND CURRENT ROW), 2) AS moving_avg_3d
FROM daily_apps
ORDER BY day;
```

| day | apps | running_total | moving_avg_3d |
|---|---|---|---|
| 2026-11-02 | 3 | 3 | 3.00 |
| 2026-11-03 | 1 | 4 | 2.00 |
| 2026-11-04 | 4 | 8 | 2.67 |
| 2026-11-05 | 2 | 10 | 2.33 |
| 2026-11-06 | 5 | 15 | 3.67 |

The first two moving-average rows average fewer than three days, because there aren't enough preceding rows yet.

### Frame syntax

```sql
{ ROWS | RANGE | GROUPS } BETWEEN <start> AND <end>
-- start/end: UNBOUNDED PRECEDING | n PRECEDING | CURRENT ROW | n FOLLOWING | UNBOUNDED FOLLOWING
```

| Mode | "2 PRECEDING" means | Use for |
|---|---|---|
| `ROWS` | 2 physical rows before | moving averages over the last N rows |
| `RANGE` | rows whose ORDER BY value is within 2 of the current value (works with dates and intervals) | time-based windows like "last 7 days" |
| `GROUPS` | 2 peer groups (sets of tied rows) before | rarely needed |

**The default frame** is the part interviewers probe:
- With `ORDER BY` in the window: `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`. That's a running total that **includes all peers**, meaning rows with the same `ORDER BY` value.
- Without `ORDER BY`: the whole partition.

Why "includes peers" matters. Suppose two interviews happened on the same day:

| day | minutes | `SUM OVER (ORDER BY day)` default RANGE | `ROWS UNBOUNDED PRECEDING` |
|---|---|---|---|
| 2026-11-08 | 30 | 30 | 30 |
| 2026-11-09 | 40 | **115** | 70 |
| 2026-11-09 | 45 | **115** | 115 |
| 2026-11-15 | 30 | 145 | 145 |

With the default `RANGE`, both 11-09 rows are peers, so both see the total *including each other*. With `ROWS`, the running total moves one row at a time, but the order *within* the tie is arbitrary, so the 70 could be 75. For a true row-by-row running total, use `ROWS` **and** a unique tiebreaker in `ORDER BY`.

For a real "last 7 days" window, use `RANGE` with an interval. It handles days with no data correctly, whereas `ROWS 6 PRECEDING` means "the last 7 rows", which could span weeks if days are missing:

```sql
SUM(apps) OVER (ORDER BY day RANGE BETWEEN INTERVAL '6 days' PRECEDING AND CURRENT ROW)
```

::video{id="zAmJPdZu8Rg" title="SQL Window Function: Frame Clause, CUME_DIST — techTFQ"}

## LAG and LEAD: previous and next rows

`LAG(col, n, default)` reads the value from n rows **before** the current row in the window order. `LEAD` reads **after**.

```sql
-- Prefix this with the same WITH daily_apps(...) AS (VALUES ...) as above
SELECT day, apps,
       LAG(apps)  OVER (ORDER BY day)        AS prev_day,
       apps - LAG(apps) OVER (ORDER BY day)  AS change,
       LEAD(apps) OVER (ORDER BY day)        AS next_day
FROM daily_apps;
```

| day | apps | prev_day | change | next_day |
|---|---|---|---|---|
| 2026-11-02 | 3 | `NULL` | `NULL` | 1 |
| 2026-11-03 | 1 | 3 | -2 | 4 |
| 2026-11-04 | 4 | 1 | 3 | 2 |
| 2026-11-05 | 2 | 4 | -2 | 5 |
| 2026-11-06 | 5 | 2 | 3 | `NULL` |

With `PARTITION BY`, it compares within each group. Here's score improvement between consecutive interviews of the same application, on the original `interviews` table:

```sql
SELECT application_id, id, scheduled_at, ai_score,
       ai_score - LAG(ai_score) OVER (PARTITION BY application_id
                                      ORDER BY scheduled_at) AS improvement
FROM interviews
ORDER BY application_id, scheduled_at;
```

| application_id | id | scheduled_at | ai_score | improvement |
|---|---|---|---|---|
| 100 | 1000 | 2026-11-08 10:00 | 72 | `NULL` |
| 102 | 1001 | 2026-11-06 14:00 | 88 | `NULL` |
| 102 | 1002 | 2026-11-09 11:00 | 91 | 3 |
| 104 | 1003 | 2026-11-15 09:30 | `NULL` | `NULL` |

In [SQL joins](lesson:sql-joins) the same question took a self join, and it returned *all* later interviews rather than just the next one. `LAG` gets exactly the previous row with no join.

## FIRST_VALUE, LAST_VALUE and the frame trap

```sql
SELECT job, candidate, ai_score,
       FIRST_VALUE(candidate) OVER (PARTITION BY job ORDER BY ai_score DESC, day) AS top_candidate,
       LAST_VALUE(candidate)  OVER (PARTITION BY job ORDER BY ai_score DESC, day) AS last_value_trap,
       LAST_VALUE(candidate)  OVER (PARTITION BY job ORDER BY ai_score DESC, day
                                    ROWS BETWEEN UNBOUNDED PRECEDING
                                             AND UNBOUNDED FOLLOWING)            AS bottom_candidate
FROM interview_results
ORDER BY job, ai_score DESC, day;
```

| job | candidate | ai_score | top_candidate | last_value_trap | bottom_candidate |
|---|---|---|---|---|---|
| AI Engineer | Ben | 91 | Ben | Ben | Asha |
| AI Engineer | Farah | 91 | Ben | Farah | Asha |
| AI Engineer | Dara | 85 | Ben | Dara | Asha |
| AI Engineer | Asha | 72 | Ben | Asha | Asha |
| Data Analyst | Gita | 78 | Gita | Gita | Chen |
| Data Analyst | Hugo | 78 | Gita | Hugo | Chen |
| Data Analyst | Chen | 64 | Gita | Chen | Chen |

`LAST_VALUE` with the default frame returns **the current row**, because the default frame *ends at the current row*. To see the true last row of the partition, extend the frame to `UNBOUNDED FOLLOWING`. (`NTH_VALUE` has the same issue.)

## NTILE, PERCENT_RANK, CUME_DIST

`NTILE(n)` splits ordered rows into n roughly equal buckets, which is useful for quartiles and deciles:

```sql
SELECT candidate, ai_score,
       NTILE(3) OVER (ORDER BY ai_score DESC, day) AS bucket
FROM interview_results;
```

| candidate | ai_score | bucket |
|---|---|---|
| Ben | 91 | 1 |
| Farah | 91 | 1 |
| Dara | 85 | 1 |
| Gita | 78 | 2 |
| Hugo | 78 | 2 |
| Asha | 72 | 3 |
| Chen | 64 | 3 |

Seven rows into 3 buckets gives sizes 3, 2, 2 (the earlier buckets take the remainder). `NTILE` splits by row count, not by value, so tied scores can land in different buckets.

`PERCENT_RANK()` = (rank − 1) / (rows − 1), from 0 to 1. `CUME_DIST()` = fraction of rows with a value ≤ the current one. Both answer "what percentile is this candidate in?"

## Dedupe with ROW_NUMBER

Webhook providers deliver **at least once**, so your interview pipeline will receive the same event twice. Suppose `webhook_events` looks like this:

| id | event_id | interview_id | type | received_at |
|---|---|---|---|---|
| 1 | evt_a | 1000 | transcript.ready | 10:31:02 |
| 2 | evt_a | 1000 | transcript.ready | 10:31:09 |
| 3 | evt_b | 1001 | transcript.ready | 14:47:30 |

```sql
-- See duplicates: rn > 1 are the extra copies
SELECT id, event_id,
       ROW_NUMBER() OVER (PARTITION BY event_id ORDER BY received_at, id) AS rn
FROM webhook_events;
-- id 1: rn 1, id 2: rn 2, id 3: rn 1

-- Delete them, keeping the first delivery
WITH ranked AS (
  SELECT id,
         ROW_NUMBER() OVER (PARTITION BY event_id ORDER BY received_at, id) AS rn
  FROM webhook_events
)
DELETE FROM webhook_events
WHERE id IN (SELECT id FROM ranked WHERE rn > 1);
-- deletes id 2
```

This pattern ("partition by the business key, order by which copy to keep, delete rn > 1") works for any dedupe. Then fix the cause: add `UNIQUE (event_id)` and insert with `ON CONFLICT DO NOTHING`, so duplicates can't land again (see [Transactions and isolation](lesson:db-transactions-isolation)).

## Gaps and islands: finding streaks

A classic hard pattern: find runs of consecutive days. Suppose the interview calendar had interviews on these days:

```sql
WITH d(day) AS (
  VALUES ('2026-11-02'::date), ('2026-11-03'), ('2026-11-04'),
         ('2026-11-07'), ('2026-11-08'), ('2026-11-10')
),
g AS (
  SELECT day,
         day - (ROW_NUMBER() OVER (ORDER BY day))::int AS grp
  FROM d
)
SELECT MIN(day) AS start_day, MAX(day) AS end_day, COUNT(*) AS days
FROM g
GROUP BY grp
ORDER BY start_day;
```

The trick: within a streak, the date and the row number both increase by 1 each step, so **date minus row number is constant**. When there's a gap, the date jumps more than the row number and the difference changes.

| day | row_number | day − row_number (grp) |
|---|---|---|
| 2026-11-02 | 1 | 2026-11-01 |
| 2026-11-03 | 2 | 2026-11-01 |
| 2026-11-04 | 3 | 2026-11-01 |
| 2026-11-07 | 4 | 2026-11-03 |
| 2026-11-08 | 5 | 2026-11-03 |
| 2026-11-10 | 6 | 2026-11-04 |

Result:

| start_day | end_day | days |
|---|---|---|
| 2026-11-02 | 2026-11-04 | 3 |
| 2026-11-07 | 2026-11-08 | 2 |
| 2026-11-10 | 2026-11-10 | 1 |

(The `::int` cast is needed because `ROW_NUMBER()` returns `bigint`, and Postgres defines `date - integer`.) An alternative is `LAG` to flag where a new streak starts (`day - LAG(day) > 1`), then a running `SUM` of those flags to number the islands. That version also works for sessionizing events, like "a new session starts after 30 minutes of inactivity".

## Performance notes

- A window needs its rows **sorted by PARTITION BY + ORDER BY**. On large tables that sort is often the expensive part of the plan. An index matching that order (for example `(job_id, ai_score DESC)`) can remove the sort.
- Several windows with the same definition share one sort, so use the `WINDOW` clause to make that explicit.
- Filtering early (in `WHERE`, before the window) shrinks the sort. Filtering on the window's result must happen in an outer query.

:::interview[When do you use a window function instead of GROUP BY?]
"GROUP BY collapses each group into one row, so I use it when I want one row per group, like average score per job. A window function computes over a group of related rows but keeps every row, so I use it when I need row-level detail plus group context: each candidate's score next to the job average, rankings, running totals, or the previous interview's score with LAG. A typical example is top-N per group: ROW_NUMBER partitioned by job and ordered by score in a CTE, then filter `rn <= N` outside, because window functions are evaluated after WHERE and can't be filtered there directly."
:::

:::yourwork[Where you'd use these in your own work]
At Tern, eval runs are a natural time series: the same eval set scored by successive prompt versions. `LAG(accuracy) OVER (ORDER BY run_at)` gives the run-over-run change, which is the SQL version of "we went from 58% to 93%, and here is what each change contributed". Ranking candidates per job with `DENSE_RANK` and deduping at-least-once webhooks (from providers like LiveKit or ElevenLabs) with `ROW_NUMBER` are both realistic for an interview platform. Only claim you did these if you did. Otherwise, phrase them as "here's how I'd do it".
:::

## Practice

- [Rank Scores](https://leetcode.com/problems/rank-scores/) (DENSE_RANK)
- [Department Top Three Salaries](https://leetcode.com/problems/department-top-three-salaries/) (top-N per group)
- [Consecutive Numbers](https://leetcode.com/problems/consecutive-numbers/) (LAG/LEAD or gaps and islands)
- [Last Person to Fit in the Bus](https://leetcode.com/problems/last-person-to-fit-in-the-bus/) (running total)
- [Restaurant Growth](https://leetcode.com/problems/restaurant-growth/) (7-day moving window)

## Check yourself

:::question[What is the difference between a window function and GROUP BY?]
GROUP BY collapses each group into a single output row. A window function computes a value over a set of related rows (the window) but returns one value per input row, so no rows are lost. That lets you put row-level data and group-level results side by side, like each score next to its job's average.
:::

:::question[Given scores 91, 91, 85, what do ROW_NUMBER, RANK and DENSE_RANK return?]
ROW_NUMBER gives 1, 2, 3, and which 91 gets 1 is arbitrary unless you add a tiebreaker. RANK gives 1, 1, 3, so ties share a rank and the next rank is skipped. DENSE_RANK gives 1, 1, 2: ties share a rank with no gap.
:::

:::question[How do you get the top 3 per group, and why can't you filter on the window function in WHERE?]
Compute ROW_NUMBER (or DENSE_RANK if ties should all be included) OVER (PARTITION BY group ORDER BY score DESC) in a CTE or subquery, then filter `rn <= 3` in the outer query. You can't filter in WHERE because window functions are evaluated in the SELECT step, after WHERE has already run. Postgres has no QUALIFY clause.
:::

:::question[What is the default window frame, and why does it matter?]
With an ORDER BY in the window, the default is RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW, which includes all peers (rows tied on the ORDER BY value). So a running total gives tied rows the same total, and LAST_VALUE returns the current row instead of the partition's last row. Without ORDER BY the frame is the whole partition.
:::

:::question[What is the difference between ROWS and RANGE frames?]
ROWS counts physical rows: "2 PRECEDING" is the two rows before. RANGE works on the ORDER BY value: rows whose value falls within the offset, and all ties are treated as peers. I use ROWS for "last N rows" moving averages, and RANGE with an interval for true time windows like the last 7 days, which stay correct when some days have no rows.
:::

:::question[What are LAG and LEAD used for?]
They read a value from a previous or following row in the window order without a self join, for example day-over-day change, the score improvement between a candidate's consecutive interviews, or time since the previous event for sessionization. LAG(col, n, default) lets you choose the offset and replace the NULL at the edges.
:::

:::question[Why does LAST_VALUE often return the current row?]
Because the default frame ends at the current row (plus its peers), the "last value in the frame" is the current row itself. To get the last row of the whole partition, specify ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING, or use FIRST_VALUE with the opposite sort order.
:::

:::question[How do you remove duplicate rows with a window function?]
Partition by the columns that define a duplicate, order by which copy to keep, and number them with ROW_NUMBER. Then delete (or filter out) every row with rn > 1. Add a unique constraint afterwards so duplicates can't come back. For webhooks, that means a unique event_id with ON CONFLICT DO NOTHING.
:::

:::question[How would you find streaks of consecutive days?]
Gaps and islands: number the distinct days with ROW_NUMBER ordered by day and subtract that number from the date. Within a consecutive streak the result is constant, so grouping by it gives one row per streak, with MIN and MAX day as start and end. Alternatively, flag new streaks with LAG and take a running SUM of the flags.
:::

## Say it out loud

1. Explain ROW_NUMBER vs RANK vs DENSE_RANK using Ben's and Farah's tied 91s, then say which one you'd use for "top 2 candidates per job" and why.
2. Explain the default frame and the LAST_VALUE trap in under a minute.
3. Walk through the gaps-and-islands trick using the date minus row number table.
