---
title: SQL Foundations
summary: Write single-table queries with confidence (filtering, sorting, aggregating, grouping, NULL logic, CASE and dates) and explain the logical order a query actually runs in.
week: 2
order: 1
minutes: 28
tags: [sql, databases, postgres]
---

Every SQL interview question, from "explain joins" to "find the top scorer per job", is built from the pieces in this lesson. If any of them is shaky, the harder questions fall apart. You've written SQL before, so this lesson won't teach you what `SELECT` means. It focuses on the parts people get wrong under pressure: the order a query runs in, `NULL`, `GROUP BY` and `HAVING`, and dates.

All examples use **PostgreSQL** and one running schema: the AI interview platform you know well. The same tables come back in every SQL lesson, so learn their shape once.

::video{id="zsjvFFKOm3c" title="SQL Explained in 100 Seconds — Fireship"}

## The running example: an AI interview platform

```text
candidates     (id, name, email, city, created_at)
jobs           (id, title, team)
applications   (id, candidate_id, job_id, status, applied_at)
interviews     (id, application_id, scheduled_at, duration_min, ai_score)
skills_scores  (interview_id, skill, score)
```

A candidate applies to jobs (an **application** links one candidate to one job). An application can have several **interviews**, and each interview gets per-skill **scores** from the AI grader.

**candidates**

| id | name | email | city | created_at |
|---|---|---|---|---|
| 1 | Asha | asha@mail.com | Pune | 2026-11-01 |
| 2 | Ben | ben@mail.com | Berlin | 2026-11-03 |
| 3 | Chen | `NULL` | Pune | 2026-11-05 |
| 4 | Dara | dara@mail.com | `NULL` | 2026-11-10 |
| 5 | Eli | eli@mail.com | London | 2026-11-12 |

**jobs**

| id | title | team |
|---|---|---|
| 10 | AI Engineer | Platform |
| 20 | Backend Engineer | Platform |
| 30 | Data Analyst | Growth |
| 40 | ML Researcher | Research |

**applications** (`applied_at` is a `timestamptz`; times are hidden here)

| id | candidate_id | job_id | status | applied_at |
|---|---|---|---|---|
| 100 | 1 | 10 | interviewing | 2026-11-02 |
| 101 | 1 | 20 | rejected | 2026-11-04 |
| 102 | 2 | 10 | hired | 2026-11-04 |
| 103 | 3 | 30 | applied | 2026-11-06 |
| 104 | 4 | 10 | interviewing | 2026-11-11 |

**interviews**

| id | application_id | scheduled_at | duration_min | ai_score |
|---|---|---|---|---|
| 1000 | 100 | 2026-11-08 10:00 | 30 | 72 |
| 1001 | 102 | 2026-11-06 14:00 | 45 | 88 |
| 1002 | 102 | 2026-11-09 11:00 | 40 | 91 |
| 1003 | 104 | 2026-11-15 09:30 | 30 | `NULL` |

**skills_scores**

| interview_id | skill | score |
|---|---|---|
| 1000 | python | 7 |
| 1000 | sql | 4 |
| 1001 | python | 9 |
| 1001 | sql | 8 |
| 1002 | system_design | 9 |

Notice the deliberate gaps: Chen has no email, Dara has no city, interview 1003 hasn't been scored yet, Eli never applied, and nobody applied to job 40. Real data looks like this, and those gaps are exactly where queries go wrong.

## The basic shape: SELECT, FROM, WHERE, ORDER BY, LIMIT

```sql
SELECT name, city
FROM candidates
WHERE city = 'Pune'
ORDER BY name;
```

| name | city |
|---|---|
| Asha | Pune |
| Chen | Pune |

The three most recent sign-ups:

```sql
SELECT id, name, created_at
FROM candidates
ORDER BY created_at DESC
LIMIT 3;
```

| id | name | created_at |
|---|---|---|
| 5 | Eli | 2026-11-12 |
| 4 | Dara | 2026-11-10 |
| 3 | Chen | 2026-11-05 |

`LIMIT 3 OFFSET 3` would give the next page (Ben, then Asha). One rule matters here: **without `ORDER BY`, row order is not guaranteed.** `LIMIT` without `ORDER BY` returns "some" rows, which may differ between runs. Tables are sets, not lists.

## The logical order a query runs in

You *write* `SELECT` first, but the database *evaluates* it almost last. This is the single most useful fact in SQL, because it explains half the error messages you'll ever see.

```mermaid
flowchart LR
  F["1. FROM and JOINs"] --> W["2. WHERE"]
  W --> G["3. GROUP BY"]
  G --> H["4. HAVING"]
  H --> S["5. SELECT"]
  S --> D["6. DISTINCT"]
  D --> O["7. ORDER BY"]
  O --> L["8. LIMIT and OFFSET"]
```

1. **FROM / JOIN** builds the working set of rows.
2. **WHERE** filters individual rows.
3. **GROUP BY** collapses rows into groups.
4. **HAVING** filters whole groups.
5. **SELECT** computes the output columns and creates aliases (window functions run here too).
6. **DISTINCT** removes duplicate output rows.
7. **ORDER BY** sorts.
8. **LIMIT / OFFSET** trims.

This is the *logical* order: it defines what a query means. The planner may physically do things in a different order (for example, use an index to avoid sorting), but the result must be as if it followed these steps.

### Why it matters: aliases and aggregates

```sql
SELECT id, duration_min / 60.0 AS hours
FROM interviews
WHERE hours > 0.6;
-- ERROR:  column "hours" does not exist
```

`WHERE` runs at step 2. The alias `hours` is created at step 5, so it doesn't exist yet. Repeat the expression (`WHERE duration_min / 60.0 > 0.6`) or wrap the query in a subquery or CTE. `ORDER BY hours` *does* work, because `ORDER BY` runs after `SELECT`.

The same logic explains why `WHERE COUNT(*) > 1` fails with "aggregate functions are not allowed in WHERE": groups don't exist at step 2. That's what `HAVING` is for.

:::note[Postgres-specific conveniences]
Postgres lets `GROUP BY` refer to an output alias or a column position (`GROUP BY 1`) as an extension. `HAVING` cannot use an alias. Don't rely on these in other databases.
:::

:::interview[Why can't I use a SELECT alias in WHERE?]
"Because SQL has a logical processing order that differs from the written order: FROM and joins first, then WHERE, GROUP BY, HAVING, then SELECT, then ORDER BY and LIMIT. The alias is created in the SELECT step, so it doesn't exist yet when WHERE runs. ORDER BY runs after SELECT, so the alias works there. The same order explains why I filter aggregates with HAVING rather than WHERE: groups don't exist until after WHERE has run."
:::

## Filtering: operators, IN, BETWEEN, LIKE

### AND binds tighter than OR

Intended: Pune or Berlin candidates who signed up after 2 November.

```sql
SELECT name FROM candidates
WHERE city = 'Pune' OR city = 'Berlin' AND created_at > '2026-11-02';
```

| name |
|---|
| Asha |
| Ben |
| Chen |

Asha signed up on 1 November and still appears. The database read it as `city = 'Pune' OR (city = 'Berlin' AND created_at > ...)`. Add parentheses, or better, use `IN`:

```sql
SELECT name FROM candidates
WHERE city IN ('Pune', 'Berlin') AND created_at > '2026-11-02';
```

| name |
|---|
| Ben |
| Chen |

### IN and BETWEEN

```sql
SELECT id, status FROM applications
WHERE status IN ('interviewing', 'hired');
-- 100 interviewing, 102 hired, 104 interviewing

SELECT id, ai_score FROM interviews
WHERE ai_score BETWEEN 72 AND 88;
-- 1000 (72), 1001 (88): BETWEEN includes both ends
```

### LIKE and ILIKE

`%` matches any run of characters (including none). `_` matches exactly one character. `LIKE` is case-sensitive in Postgres. `ILIKE` is the case-insensitive version (Postgres-only).

```sql
SELECT name FROM candidates WHERE name LIKE 'A%';    -- Asha
SELECT name FROM candidates WHERE name LIKE 'a%';    -- no rows (case-sensitive)
SELECT name FROM candidates WHERE name ILIKE 'a%';   -- Asha
SELECT name FROM candidates WHERE name LIKE '_e%';   -- Ben (second letter is e)
```

A pattern that *starts* with `%` (`email LIKE '%@gmail.com'`) can't use a normal index. That's covered in [Indexes and query plans](lesson:db-indexes-query-plans).

## NULL: the third truth value

`NULL` means "unknown" or "missing". It is not zero or an empty string, and it isn't equal to anything, **not even another NULL**. Any comparison with `NULL` gives `NULL` (unknown), not `TRUE` or `FALSE`. That's **three-valued logic**:

| Expression | Result |
|---|---|
| `NULL = NULL` | `NULL` |
| `NULL <> 5` | `NULL` |
| `TRUE AND NULL` | `NULL` |
| `FALSE AND NULL` | `FALSE` |
| `TRUE OR NULL` | `TRUE` |
| `FALSE OR NULL` | `NULL` |
| `NOT NULL` | `NULL` |

`WHERE` keeps a row only when the condition is `TRUE`. Both `FALSE` and `NULL` rows are dropped. That causes the most common silent bug in SQL:

```sql
SELECT name FROM candidates WHERE city = NULL;     -- 0 rows, always
SELECT name FROM candidates WHERE city IS NULL;    -- Dara

SELECT name FROM candidates WHERE city <> 'Pune';  -- Ben, Eli
```

Dara is missing from the last query. Her city is `NULL`, so `NULL <> 'Pune'` is `NULL`, and the row is dropped. If "not in Pune" should include unknown cities:

```sql
SELECT name FROM candidates WHERE city IS DISTINCT FROM 'Pune';
-- Ben, Dara, Eli
```

`IS DISTINCT FROM` is a NULL-safe `<>`: it treats two NULLs as equal and a NULL vs a value as different.

:::warning[NULL traps interviewers probe]
- `= NULL` never matches; use `IS NULL` / `IS NOT NULL`.
- `<>` and `NOT IN` silently drop NULL rows (and `NOT IN` with a NULL in the list returns nothing at all; see [Subqueries and CTEs](lesson:sql-subqueries-ctes)).
- Arithmetic with NULL is NULL: `NULL + 5` is `NULL`, and `'a' || NULL` is `NULL` (use `concat()`, which skips NULLs).
- In `ORDER BY ... DESC`, Postgres puts NULLs **first** by default.
:::

Two functions handle NULLs:

```sql
-- COALESCE returns the first non-NULL argument
SELECT name, COALESCE(city, 'Unknown') AS city FROM candidates;
-- Dara -> Unknown

-- NULLIF(a, b) returns NULL when a = b: the standard divide-by-zero guard
SELECT total_minutes / NULLIF(interview_count, 0) ...
```

The NULLs-first default bites "top scores" queries:

```sql
SELECT id, ai_score FROM interviews ORDER BY ai_score DESC;
-- 1003 NULL, 1002 91, 1001 88, 1000 72   <- the unscored interview is "top"

SELECT id, ai_score FROM interviews ORDER BY ai_score DESC NULLS LAST;
-- 1002 91, 1001 88, 1000 72, 1003 NULL
```

## Aggregates

Aggregate functions turn many rows into one value: `COUNT`, `SUM`, `AVG`, `MIN`, `MAX` (plus `string_agg`, `array_agg`, `bool_and` and others). **All of them except `COUNT(*)` ignore NULLs.**

```sql
SELECT COUNT(*)             AS all_rows,
       COUNT(email)         AS with_email,
       COUNT(city)          AS with_city,
       COUNT(DISTINCT city) AS distinct_cities
FROM candidates;
```

| all_rows | with_email | with_city | distinct_cities |
|---|---|---|---|
| 5 | 4 | 4 | 3 |

- `COUNT(*)` counts rows, whatever they contain.
- `COUNT(col)` counts rows where `col` is not NULL.
- `COUNT(DISTINCT col)` counts distinct non-NULL values (Pune, Berlin, London).

```sql
SELECT COUNT(*)                         AS interviews,
       COUNT(ai_score)                  AS scored,
       ROUND(AVG(ai_score), 1)          AS avg_score,
       ROUND(AVG(COALESCE(ai_score, 0)), 1) AS avg_null_as_zero,
       MAX(ai_score)                    AS best,
       SUM(duration_min)                AS total_minutes
FROM interviews;
```

| interviews | scored | avg_score | avg_null_as_zero | best | total_minutes |
|---|---|---|---|---|---|
| 4 | 3 | 83.7 | 62.8 | 91 | 145 |

`AVG` divided 251 by 3, not 4, because it skipped the unscored interview. That's usually what you want: an unscored interview isn't a zero. `COALESCE(ai_score, 0)` changes the *meaning* to "count it as a fail". Decide which one you mean; don't let it happen by accident.

Two more traps:

```sql
-- Aggregates over zero rows: COUNT gives 0, the others give NULL
SELECT COUNT(*), SUM(duration_min) FROM interviews WHERE application_id = 999;
-- 0 | NULL      -> use COALESCE(SUM(...), 0) if you need a number

-- Integer division truncates
SELECT 7 / 2;          -- 3
SELECT 7 / 2.0;        -- 3.5000000000000000
```

A hire rate computed the naive way gives zero:

```sql
SELECT COUNT(*) FILTER (WHERE status = 'hired') / COUNT(*) AS wrong,
       ROUND((COUNT(*) FILTER (WHERE status = 'hired'))::numeric / COUNT(*), 2) AS hire_rate
FROM applications;
```

| wrong | hire_rate |
|---|---|
| 0 | 0.20 |

`COUNT` returns `bigint`, and `bigint / bigint` is integer division, so 1 / 5 = 0. Cast one side to `numeric`.

## GROUP BY and HAVING

`GROUP BY` puts rows into buckets that share the same value, and each bucket becomes **one output row**. After grouping, `SELECT` can only contain grouped columns or aggregates, because those are the only things that have one value per bucket.

```sql
SELECT job_id, COUNT(*) AS apps
FROM applications
GROUP BY job_id
ORDER BY job_id;
```

| job_id | apps |
|---|---|
| 10 | 3 |
| 20 | 1 |
| 30 | 1 |

Job 40 doesn't appear because it has no rows to group. Getting "ML Researcher: 0" requires a `LEFT JOIN` from `jobs`, covered in [SQL joins](lesson:sql-joins).

The classic error:

```sql
SELECT job_id, status, COUNT(*) FROM applications GROUP BY job_id;
-- ERROR:  column "applications.status" must appear in the GROUP BY clause
--         or be used in an aggregate function
```

Job 10's bucket contains "interviewing", "hired" and "interviewing", so which `status` should the single output row show? SQL refuses to guess. Either group by it too, or aggregate it (`string_agg(status, ', ')`). The one exception: if you group by a table's **primary key**, Postgres lets you select that table's other columns, since they're determined by the key (`GROUP BY c.id` lets you `SELECT c.name`).

Grouping by two columns makes one bucket per combination:

```sql
SELECT job_id, status, COUNT(*) AS n
FROM applications
GROUP BY job_id, status
ORDER BY job_id, status;
```

| job_id | status | n |
|---|---|---|
| 10 | hired | 1 |
| 10 | interviewing | 2 |
| 20 | rejected | 1 |
| 30 | applied | 1 |

### WHERE filters rows, HAVING filters groups

```sql
SELECT candidate_id, COUNT(*) AS apps
FROM applications
GROUP BY candidate_id
HAVING COUNT(*) > 1;
```

| candidate_id | apps |
|---|---|
| 1 | 2 |

Now add a row filter:

```sql
SELECT candidate_id, COUNT(*) AS apps
FROM applications
WHERE status <> 'rejected'
GROUP BY candidate_id
HAVING COUNT(*) > 1;
-- (0 rows)
```

`WHERE` removed Asha's rejected application *before* grouping, so her group only had one row by the time `HAVING` ran. The order of operations changes the answer.

Rule of thumb: if a condition is about individual rows, put it in `WHERE`. It's clearer and cheaper, because fewer rows reach the grouping step. Use `HAVING` only for conditions on aggregates.

Several aggregates per group:

```sql
SELECT application_id,
       COUNT(*)          AS interviews,
       SUM(duration_min) AS minutes,
       MAX(ai_score)     AS best
FROM interviews
GROUP BY application_id
ORDER BY application_id;
```

| application_id | interviews | minutes | best |
|---|---|---|---|
| 100 | 1 | 30 | 72 |
| 102 | 2 | 85 | 91 |
| 104 | 1 | 30 | `NULL` |

`MAX` over a group whose only value is NULL returns NULL.

## DISTINCT and DISTINCT ON

```sql
SELECT DISTINCT city FROM candidates ORDER BY city;
-- Berlin, London, Pune, NULL
```

`DISTINCT` treats NULLs as equal (one NULL row), and it applies to the **whole output row**: `SELECT DISTINCT job_id, status` returns distinct *pairs*.

Postgres also has `DISTINCT ON (expr)`, which keeps the first row of each group according to `ORDER BY`. It's a handy way to get the "latest X per Y":

```sql
SELECT DISTINCT ON (application_id)
       application_id, id, scheduled_at, ai_score
FROM interviews
ORDER BY application_id, scheduled_at DESC;
```

| application_id | id | scheduled_at | ai_score |
|---|---|---|---|
| 100 | 1000 | 2026-11-08 10:00 | 72 |
| 102 | 1002 | 2026-11-09 11:00 | 91 |
| 104 | 1003 | 2026-11-15 09:30 | `NULL` |

The `ORDER BY` must start with the `DISTINCT ON` expression. The portable version uses `ROW_NUMBER()` ([Window functions](lesson:sql-window-functions)).

:::warning[DISTINCT as a band-aid]
If a join produced duplicate rows and you "fixed" it with `DISTINCT`, you probably have a fan-out bug, and any `SUM` or `COUNT` on that result is wrong. Find out why rows multiplied instead of hiding it. See the fan-out section in [SQL joins](lesson:sql-joins).
:::

## CASE: if/else inside a query

```sql
SELECT id, ai_score,
       CASE
         WHEN ai_score >= 85   THEN 'strong'
         WHEN ai_score >= 70   THEN 'maybe'
         WHEN ai_score IS NULL THEN 'pending'
         ELSE 'no'
       END AS band
FROM interviews
ORDER BY id;
```

| id | ai_score | band |
|---|---|---|
| 1000 | 72 | maybe |
| 1001 | 88 | strong |
| 1002 | 91 | strong |
| 1003 | `NULL` | pending |

`CASE` checks branches top to bottom and the first `TRUE` wins. For interview 1003, `NULL >= 85` is NULL (not true), so evaluation falls through to `IS NULL`. Without `ELSE`, unmatched rows get NULL. The short form `CASE status WHEN 'hired' THEN ...` compares with `=`, so `WHEN NULL` never matches.

### Conditional aggregation (a pivot in one pass)

Count several categories side by side:

```sql
SELECT job_id,
       COUNT(*)                                      AS total,
       COUNT(*) FILTER (WHERE status = 'interviewing') AS interviewing,
       SUM(CASE WHEN status = 'hired' THEN 1 ELSE 0 END) AS hired
FROM applications
GROUP BY job_id
ORDER BY job_id;
```

| job_id | total | interviewing | hired |
|---|---|---|---|
| 10 | 3 | 2 | 1 |
| 20 | 1 | 0 | 0 |
| 30 | 1 | 0 | 0 |

`FILTER (WHERE ...)` is the clean Postgres way. `SUM(CASE ...)` works in every database. Both come up constantly in analytics interviews.

::video{id="p3qvj9hO_Bo" title="Learn SQL In 60 Minutes — Web Dev Simplified"}

## Dates and times: the basics

Postgres types you'll use:

| Type | Holds | Use it for |
|---|---|---|
| `date` | a calendar day | birthdays, "day" buckets |
| `timestamp` | date + time, **no time zone** | rarely; it's ambiguous |
| `timestamptz` | an absolute instant (stored as UTC, shown in the session time zone) | almost every event time |
| `interval` | a duration | "7 days", "30 minutes" |

Common operations:

```sql
SELECT now();                                    -- start time of the current transaction
SELECT current_date;                             -- today's date
SELECT now() - interval '7 days';                -- a week ago
SELECT applied_at::date FROM applications;       -- drop the time part
SELECT EXTRACT(hour FROM scheduled_at) FROM interviews;
SELECT date '2026-11-12' - date '2026-11-01';    -- 11 (date minus date = integer days)

-- When does each interview end?
SELECT id, scheduled_at + duration_min * interval '1 minute' AS ends_at
FROM interviews WHERE id = 1001;
-- 1001 | 2026-11-06 14:45
```

Bucketing by week with `date_trunc` (Postgres weeks start on Monday):

```sql
SELECT date_trunc('week', applied_at)::date AS week,
       COUNT(*) AS apps
FROM applications
GROUP BY 1
ORDER BY 1;
```

| week | apps |
|---|---|
| 2026-11-02 | 4 |
| 2026-11-09 | 1 |

### The timestamp range trap

```sql
-- Looks right, but misses almost all of 4 November
WHERE applied_at BETWEEN '2026-11-02' AND '2026-11-04'

-- Correct: a half-open range
WHERE applied_at >= '2026-11-02' AND applied_at < '2026-11-05'
```

On a `timestamptz` column, `'2026-11-04'` means midnight at the *start* of 4 November. An application at 15:30 that day is excluded. Applications 101 and 102 silently disappear. Always use `>= start AND < next_day` for time ranges. It also keeps the query index-friendly, unlike `WHERE applied_at::date = '2026-11-04'`, which wraps the column in a function (see [Indexes and query plans](lesson:db-indexes-query-plans)).

:::yourwork[Your NL-to-SQL work at Conciselabs]
LLM-generated SQL fails in exactly the places this lesson covers: `= NULL` instead of `IS NULL`, `<>` silently dropping NULL rows, integer division in rates, `BETWEEN` on timestamps, and missing `NULLS LAST` on "top N" queries. None of these raise an error. They return plausible, wrong numbers. In your NL-to-SQL work at Conciselabs, a good answer to "how did you know the SQL was correct?" is to run generated queries against a small fixture database with known answers, so that a test catches these, rather than just checking that the SQL parses. The same mapping helps with MongoDB: `$match` before `$group` is `WHERE`, and `$match` after `$group` is `HAVING`.
:::

:::interview[WHERE vs HAVING]
"WHERE filters individual rows before grouping. HAVING filters groups after aggregation, so it can use aggregates like COUNT(*) > 1. For example, to find candidates with more than one active application, I filter out rejected applications in WHERE, group by candidate, and keep groups with HAVING COUNT(*) > 1. I put any condition about single rows in WHERE because it's clearer and less data reaches the grouping step."
:::

## Practice

Do these without help, in Postgres mode:
- [Big Countries](https://leetcode.com/problems/big-countries/) (filtering with OR)
- [Find Customer Referee](https://leetcode.com/problems/find-customer-referee/) (the NULL `<>` trap, exactly)
- [Not Boring Movies](https://leetcode.com/problems/not-boring-movies/) (filter + sort)
- [Classes More Than 5 Students](https://leetcode.com/problems/classes-more-than-5-students/) (GROUP BY + HAVING)
- [Queries Quality and Percentage](https://leetcode.com/problems/queries-quality-and-percentage/) (conditional aggregation, rounding)

## Check yourself

:::question[What is the logical order in which a SELECT query is evaluated?]
FROM (including joins), then WHERE, GROUP BY, HAVING, SELECT, DISTINCT, ORDER BY, and finally LIMIT/OFFSET. It explains a lot: aliases created in SELECT can't be used in WHERE but can be used in ORDER BY, and aggregates can't appear in WHERE because groups don't exist yet. The planner can physically reorder work, but the result must match this logical order.
:::

:::question[What is the difference between WHERE and HAVING?]
WHERE filters rows before grouping and can't use aggregates. HAVING filters groups after aggregation and usually uses aggregates, like `HAVING COUNT(*) > 1`. Row conditions belong in WHERE because it's clearer and cheaper. The placement changes results: removing rejected applications in WHERE changes the counts HAVING sees.
:::

:::question[COUNT(*) vs COUNT(column) vs COUNT(DISTINCT column)?]
COUNT(*) counts rows regardless of content. COUNT(column) counts rows where that column is not NULL. COUNT(DISTINCT column) counts distinct non-NULL values. On our candidates table that's 5, 4 (emails) and 3 (distinct cities).
:::

:::question[Why does a "city is not Pune" filter skip candidates whose city is NULL?]
Comparing anything with NULL yields NULL (unknown), and WHERE only keeps rows where the condition is TRUE. So `NULL <> 'Pune'` drops the row. If unknown cities should be included, use `city IS DISTINCT FROM 'Pune'` or add `OR city IS NULL`.
:::

:::question[How does AVG treat NULLs, and when is that a problem?]
AVG, like SUM, MIN and MAX, ignores NULLs, so it averages only the known values: 251/3 = 83.7 for our interviews. That's correct if NULL means "not scored yet". If NULL should count as zero, you must say so explicitly with COALESCE(col, 0), which gives 62.75. The problem is doing either one by accident.
:::

:::question[What does "column must appear in the GROUP BY clause or be used in an aggregate function" mean?]
After grouping, each output row represents a whole group, so every selected column must have one value per group. A non-grouped column could have several values in the group, and SQL won't pick one. Fix it by adding the column to GROUP BY or wrapping it in an aggregate. Postgres allows other columns of a table when you group by its primary key.
:::

:::question[Why is BETWEEN dangerous on a timestamp column?]
A date literal like '2026-11-04' becomes midnight at the start of that day, so `BETWEEN '2026-11-02' AND '2026-11-04'` excludes everything after 00:00 on the 4th. Use a half-open range, `>= '2026-11-02' AND < '2026-11-05'`. It's correct and it can use an index on the column.
:::

:::question[How do you compute a percentage like hire rate correctly in Postgres?]
COUNT returns bigint, so dividing two counts does integer division and returns 0 for 1/5. Cast one side to numeric, e.g. `(COUNT(*) FILTER (WHERE status = 'hired'))::numeric / COUNT(*)`, then ROUND. Guard against division by zero with NULLIF(denominator, 0).
:::

:::question[How do you count several categories in one query?]
Use conditional aggregation: `COUNT(*) FILTER (WHERE status = 'hired')` in Postgres, or the portable `SUM(CASE WHEN status = 'hired' THEN 1 ELSE 0 END)`, grouped by the dimension you want, like job_id. It makes one pass over the data and pivots categories into columns.
:::

## Say it out loud

1. Explain the logical query processing order in 60 seconds, using the alias-in-WHERE error as your example.
2. Explain three-valued logic and two NULL traps, using Dara (NULL city) and interview 1003 (NULL score).
3. Walk through why `WHERE status <> 'rejected'` plus `HAVING COUNT(*) > 1` returned zero rows.
