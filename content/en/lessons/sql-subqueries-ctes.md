---
title: Subqueries, CTEs and Set Operations
summary: Use scalar, row, table and correlated subqueries, choose between IN, EXISTS and NOT EXISTS safely, structure queries with CTEs (including recursive ones), combine results with UNION/INTERSECT/EXCEPT, and solve the classic interview problems.
week: 2
order: 3
minutes: 30
tags: [sql, databases, postgres, cte]
---

Joins combine tables side by side. Subqueries and CTEs let you **build a query out of smaller queries**: compute something first, then use it. Most "medium" SQL interview problems (second highest value, duplicates, top-N per group, hierarchies) are really about splitting a question into steps. This lesson gives you the tools for that.

Same schema and data as [SQL foundations](lesson:sql-foundations). Quick reminder of the rows used most:

| interview id | application_id | duration_min | ai_score |
|---|---|---|---|
| 1000 | 100 (Asha, job 10) | 30 | 72 |
| 1001 | 102 (Ben, job 10) | 45 | 88 |
| 1002 | 102 (Ben, job 10) | 40 | 91 |
| 1003 | 104 (Dara, job 10) | 30 | `NULL` |

Applications: 100 and 101 are Asha's (job 10 interviewing, job 20 rejected), 102 is Ben's (hired), 103 is Chen's (applied) and 104 is Dara's (interviewing). Eli (id 5) has no applications.

::video{id="m1KcNV-Zhmc" title="Advanced SQL Tutorial: Subqueries — Alex The Analyst"}

## Subqueries by shape

A subquery is a `SELECT` inside another statement. What you can do with it depends on its **shape**: how many rows and columns it returns.

| Shape | Returns | Where it goes | Example use |
|---|---|---|---|
| Scalar | 1 row, 1 column | anywhere a value goes | compare to an average |
| Row | 1 row, several columns | row comparisons | match a pair of values |
| Column / multi-row | many rows, 1 column | `IN`, `ANY`, `ALL` | "is in this set" |
| Table | many rows and columns | `FROM` (a derived table), `EXISTS` | pre-aggregate, then query |

### Scalar subqueries

Interviews that scored above the overall average:

```sql
SELECT id, ai_score
FROM interviews
WHERE ai_score > (SELECT AVG(ai_score) FROM interviews);
```

| id | ai_score |
|---|---|
| 1001 | 88 |
| 1002 | 91 |

The inner query runs once and returns about 83.67. If a scalar subquery returns **more than one row**, Postgres raises `more than one row returned by a subquery used as an expression`. If it returns **zero rows**, the value is NULL.

### Row subqueries

Compare several columns at once with a row constructor. Here's the best interview per application:

```sql
SELECT id, application_id, ai_score
FROM interviews
WHERE (application_id, ai_score) IN (
  SELECT application_id, MAX(ai_score)
  FROM interviews
  GROUP BY application_id
);
```

| id | application_id | ai_score |
|---|---|---|
| 1000 | 100 | 72 |
| 1002 | 102 | 91 |

Application 104's maximum is NULL, and `(104, NULL) IN (...)` is never TRUE, so interview 1003 isn't returned. NULLs leak into every corner of SQL.

### Table subqueries (derived tables)

A subquery in `FROM` acts like a temporary table. Average number of applications per candidate who applied:

```sql
SELECT ROUND(AVG(apps), 2) AS avg_apps
FROM (
  SELECT candidate_id, COUNT(*) AS apps
  FROM applications
  GROUP BY candidate_id
) AS per_candidate;
-- 1.25   (2 + 1 + 1 + 1) / 4
```

You can't nest aggregates directly (`AVG(COUNT(*))` is an error), so you aggregate in two steps. Older Postgres versions require the alias (`AS per_candidate`); since Postgres 16 it's optional, but always write it.

## Correlated subqueries

A **correlated** subquery refers to a column from the outer query, so logically it's evaluated **once per outer row**.

Each candidate's application count, as a column:

```sql
SELECT c.name,
       (SELECT COUNT(*) FROM applications a WHERE a.candidate_id = c.id) AS apps
FROM candidates c
ORDER BY c.id;
```

| name | apps |
|---|---|
| Asha | 2 |
| Ben | 1 |
| Chen | 1 |
| Dara | 1 |
| Eli | 0 |

Each candidate's latest application:

```sql
SELECT a.id, a.candidate_id, a.applied_at
FROM applications a
WHERE a.applied_at = (
  SELECT MAX(a2.applied_at)
  FROM applications a2
  WHERE a2.candidate_id = a.candidate_id
)
ORDER BY a.candidate_id;
```

| id | candidate_id | applied_at |
|---|---|---|
| 101 | 1 | 2026-11-04 |
| 102 | 2 | 2026-11-04 |
| 103 | 3 | 2026-11-06 |
| 104 | 4 | 2026-11-11 |

If a candidate had two applications at exactly the same latest time, both would be returned. Decide whether that's acceptable, or use `ROW_NUMBER()` with a tiebreaker ([Window functions](lesson:sql-window-functions)).

**Performance:** "once per outer row" is the *meaning*, not necessarily the execution. Postgres converts most `EXISTS` and `IN` subqueries into semi-joins, which are efficient. A correlated *scalar* subquery in `SELECT` usually runs as a "SubPlan" per outer row. That's fine for 50 rows and painful for 5 million unless the inner lookup hits an index. When it's slow, rewrite it as a join to a pre-aggregated derived table or CTE.

## IN vs EXISTS, and the NOT IN trap

For the **positive** question, `IN` and `EXISTS` give the same answer:

```sql
-- Candidates with an application in 'interviewing' status
SELECT name FROM candidates
WHERE id IN (SELECT candidate_id FROM applications WHERE status = 'interviewing');

SELECT name FROM candidates c
WHERE EXISTS (
  SELECT 1 FROM applications a
  WHERE a.candidate_id = c.id AND a.status = 'interviewing'
);
-- Both: Asha, Dara
```

On modern Postgres both become a semi-join, so the old advice that "EXISTS is faster" is mostly folklore here. Use `IN` for short literal lists and simple sets. Use `EXISTS` when the match needs several conditions or columns.

The **negative** question is where they differ sharply. Suppose `applications.candidate_id` were nullable, for example job-board imports not yet matched to a candidate, and one row had `candidate_id = NULL`:

```sql
SELECT name FROM candidates
WHERE id NOT IN (SELECT candidate_id FROM applications);
-- (0 rows!)

SELECT name FROM candidates c
WHERE NOT EXISTS (SELECT 1 FROM applications a WHERE a.candidate_id = c.id);
-- Eli
```

Why does `NOT IN` return nothing? `5 NOT IN (1, 2, 3, 4, NULL)` expands to `5 <> 1 AND 5 <> 2 AND 5 <> 3 AND 5 <> 4 AND 5 <> NULL`, which is `TRUE AND ... AND NULL`, which is `NULL`. `WHERE` drops NULL, and that happens for every candidate.

:::warning[NOT IN with a subquery]
A single NULL in the subquery's result makes `NOT IN` return zero rows, with no error. It's also usually slower: Postgres generally can't plan `NOT IN (subquery)` as an anti-join, because of those NULL semantics. **Use `NOT EXISTS` for anti-joins.** `NOT IN` with a literal list you control (`status NOT IN ('rejected', 'withdrawn')`) is fine.
:::

## CTEs: naming the steps

A **common table expression** (`WITH ... AS (...)`) is a named subquery defined at the top of a statement. It doesn't add power over a derived table; it adds **readability**. You can name each step, read the query top to bottom, and reference one step from the next.

A per-job funnel built from two pre-aggregated steps (which also avoids the fan-out problem from [SQL joins](lesson:sql-joins)):

```sql
WITH app_counts AS (
  SELECT job_id, COUNT(*) AS apps
  FROM applications
  GROUP BY job_id
),
interview_counts AS (
  SELECT a.job_id, COUNT(*) AS interviews
  FROM interviews i
  JOIN applications a ON a.id = i.application_id
  GROUP BY a.job_id
)
SELECT j.title,
       COALESCE(ac.apps, 0)       AS apps,
       COALESCE(ic.interviews, 0) AS interviews
FROM jobs j
LEFT JOIN app_counts ac       ON ac.job_id = j.id
LEFT JOIN interview_counts ic ON ic.job_id = j.id
ORDER BY j.id;
```

| title | apps | interviews |
|---|---|---|
| AI Engineer | 3 | 4 |
| Backend Engineer | 1 | 0 |
| Data Analyst | 1 | 0 |
| ML Researcher | 0 | 0 |

Best score per candidate, then joined to names:

```sql
WITH best AS (
  SELECT a.candidate_id, MAX(i.ai_score) AS best_score
  FROM applications a
  JOIN interviews i ON i.application_id = a.id
  GROUP BY a.candidate_id
)
SELECT c.name, b.best_score
FROM best b
JOIN candidates c ON c.id = b.candidate_id
ORDER BY b.best_score DESC NULLS LAST;
```

| name | best_score |
|---|---|
| Ben | 91 |
| Asha | 72 |
| Dara | `NULL` |

### Readability vs performance

This is a common interview follow-up, and the answer is version-specific:

- **Before Postgres 12**, every CTE was **materialized**: computed once into a temporary result and treated as an "optimization fence". Filters from the outer query were not pushed inside, so a CTE could be much slower than the same subquery.
- **Since Postgres 12**, a non-recursive, side-effect-free CTE that's **referenced once is inlined**, so it performs like a subquery. A CTE referenced **more than once** is materialized by default (computed once, reused).
- You can override that: `WITH x AS MATERIALIZED (...)` forces a fence (useful when an expensive step is reused, or to stop the planner choosing a bad plan), and `NOT MATERIALIZED` forces inlining.

| Tool | Scope | Good for |
|---|---|---|
| Derived table (subquery in FROM) | one query | quick one-off step |
| CTE | one statement | readable multi-step logic, recursion |
| View | permanent, named query | reusing logic across queries |
| Materialized view | permanent, stored result | expensive reports refreshed on a schedule |
| Temp table | session | reusing an intermediate result across several statements, and indexing it |

:::interview[CTE vs subquery]
"Functionally they're equivalent: a CTE is a named subquery. I use CTEs for readability when a query has several steps, because each step gets a name and the query reads top to bottom. On performance, in Postgres 12 and later a CTE that's referenced once is inlined just like a subquery, so there's no cost. If it's referenced more than once it's materialized by default, and I can control that with MATERIALIZED or NOT MATERIALIZED. In older Postgres versions CTEs were always an optimization fence, which is where the 'CTEs are slow' reputation comes from."
:::

::video{id="QNfnuK-1YYY" title="SQL WITH Clause: How to write SQL Queries using WITH Clause — techTFQ"}

## Recursive CTEs: walking trees and graphs

Some data is hierarchical: an org chart, a category tree, a skill taxonomy (`programming > python > asyncio`), threaded comments. A normal query can only go a fixed number of levels deep. A **recursive CTE** keeps going until there's nothing left.

Take the interviewers' org chart:

**employees**

| id | name | manager_id |
|---|---|---|
| 1 | Priya | `NULL` |
| 2 | Omar | 1 |
| 3 | Lina | 1 |
| 4 | Raj | 2 |
| 5 | Mei | 4 |

```sql
WITH RECURSIVE org AS (
  -- Anchor: where to start (the top of the tree)
  SELECT id, name, manager_id, 1 AS depth, name::text AS path
  FROM employees
  WHERE manager_id IS NULL

  UNION ALL

  -- Recursive step: people whose manager is already in org
  SELECT e.id, e.name, e.manager_id, o.depth + 1, o.path || ' > ' || e.name
  FROM employees e
  JOIN org o ON e.manager_id = o.id
)
SELECT id, name, depth, path
FROM org
ORDER BY path;
```

| id | name | depth | path |
|---|---|---|---|
| 1 | Priya | 1 | Priya |
| 3 | Lina | 2 | Priya > Lina |
| 2 | Omar | 2 | Priya > Omar |
| 4 | Raj | 3 | Priya > Omar > Raj |
| 5 | Mei | 4 | Priya > Omar > Raj > Mei |

How it runs:

```mermaid
flowchart TD
  A["Run the anchor query"] --> W["Working table = anchor rows, added to the result"]
  W --> R["Run the recursive step, joining against the working table only"]
  R --> Q{"Did it produce new rows?"}
  Q -- "yes" --> N["Working table = just the new rows, added to the result"]
  N --> R
  Q -- "no" --> E["Stop and return all accumulated rows"]
```

- Iteration 0 (anchor): Priya.
- Iteration 1: people managed by Priya: Omar, Lina.
- Iteration 2: people managed by Omar or Lina: Raj.
- Iteration 3: Mei.
- Iteration 4: nobody's manager is Mei, so no new rows. Stop.

Details that matter:
- **Types come from the anchor.** That's why the anchor writes `name::text AS path`. If `name` were `varchar(50)`, the growing path would no longer fit the anchor's column type and Postgres would raise an error.
- **Walking up** (Mei's management chain) is the same pattern reversed: anchor `WHERE id = 5`, recursive step `JOIN employees m ON m.id = o.manager_id`. That returns Mei, Raj, Omar, Priya.
- **Cycles** (bad data where A manages B and B manages A) make `UNION ALL` loop forever. Guard with a depth limit (`WHERE o.depth < 20`), track visited ids in an array (`WHERE NOT e.id = ANY(o.visited)`), or use Postgres 14's `CYCLE` clause. Switching to `UNION` doesn't help once you carry a `depth` column, because rows never repeat exactly.
- To generate a number or date sequence you don't need recursion at all: `generate_series('2026-11-01'::date, '2026-11-30', interval '1 day')`.

::video{id="7hZYh9qXxe4" title="Recursive SQL Queries Tutorial — techTFQ"}

## Set operations: UNION, INTERSECT, EXCEPT

Joins put tables side by side (more columns). Set operations stack results **on top of each other** (more rows). Take two queries:

- **A**: candidates who applied for job 10, giving 1, 2, 4
- **B**: candidates with an interview scoring 85 or more, giving 2, 2 (Ben, twice: interviews 1001 and 1002)

```sql
SELECT candidate_id FROM applications WHERE job_id = 10            -- A
UNION
SELECT a.candidate_id
FROM interviews i JOIN applications a ON a.id = i.application_id
WHERE i.ai_score >= 85;                                            -- B
```

| Operation | Result | Meaning |
|---|---|---|
| `A UNION B` | 1, 2, 4 | in either, duplicates removed |
| `A UNION ALL B` | 1, 2, 4, 2, 2 | everything, duplicates kept |
| `A INTERSECT B` | 2 | in both |
| `A EXCEPT B` | 1, 4 | in A but not in B |
| `B EXCEPT A` | (none) | in B but not in A |

Rules:
- Both queries need the **same number of columns** with compatible types. Column names come from the first query.
- `ORDER BY` goes at the very end and sorts the combined result.
- For duplicate removal, set operations treat **NULLs as equal**, unlike `=`.
- `UNION` has to sort or hash everything to remove duplicates. **Default to `UNION ALL`** unless you actually need deduplication. It's faster and doesn't silently remove legitimate repeated rows, like two events with identical values.

A typical real use of `UNION ALL` is an activity feed built from different tables:

```sql
SELECT 'applied' AS event, applied_at AS happened_at, candidate_id
FROM applications
UNION ALL
SELECT 'interview', i.scheduled_at, a.candidate_id
FROM interviews i JOIN applications a ON a.id = i.application_id
ORDER BY happened_at;
```

## Classic interview problems

### Second-highest value

([LeetCode 176, Second Highest Salary](https://leetcode.com/problems/second-highest-salary/), with our scores in place of salaries.)

```sql
-- Approach 1: the max of everything below the max
SELECT MAX(ai_score) AS second_highest
FROM interviews
WHERE ai_score < (SELECT MAX(ai_score) FROM interviews);
-- 88

-- Approach 2: distinct values, skip one; the outer SELECT turns "no row" into NULL
SELECT (
  SELECT DISTINCT ai_score
  FROM interviews
  WHERE ai_score IS NOT NULL
  ORDER BY ai_score DESC
  OFFSET 1 LIMIT 1
) AS second_highest;
-- 88
```

Both handle ties correctly (two 91s still give 88) and return NULL when there's no second value. For the **Nth** highest, use `DENSE_RANK()` ([LeetCode 177](https://leetcode.com/problems/nth-highest-salary/)).

### Finding and deleting duplicates

Suppose Ben signed up twice: ids 2 and 6, both `ben@mail.com`.

```sql
-- Find them (LeetCode 182)
SELECT email, COUNT(*) AS n
FROM candidates
GROUP BY email
HAVING COUNT(*) > 1;
-- ben@mail.com | 2

-- Delete all but the lowest id (LeetCode 196); Postgres DELETE ... USING is a self join
DELETE FROM candidates c
USING candidates d
WHERE c.email = d.email
  AND c.id > d.id;
-- deletes id 6
```

NULL emails are never treated as duplicates here, because `NULL = NULL` isn't true, so Chen is safe. In real data you'd compare `lower(email)`, and afterwards add a unique index on `lower(email)` so it can't happen again.

### Top-N per group

"Each candidate's best interview" can be written four ways. Know at least two.

```sql
-- 1. Window function: portable, and the most common answer
SELECT name, interview_id, ai_score
FROM (
  SELECT c.name, i.id AS interview_id, i.ai_score,
         ROW_NUMBER() OVER (PARTITION BY c.id ORDER BY i.ai_score DESC NULLS LAST) AS rn
  FROM candidates c
  JOIN applications a ON a.candidate_id = c.id
  JOIN interviews i   ON i.application_id = a.id
) ranked
WHERE rn = 1
ORDER BY name;

-- 2. LATERAL: "for each candidate, run this little query"; ideal for top N > 1 with an index
SELECT c.name, best.id AS interview_id, best.ai_score
FROM candidates c
CROSS JOIN LATERAL (
  SELECT i.id, i.ai_score
  FROM applications a
  JOIN interviews i ON i.application_id = a.id
  WHERE a.candidate_id = c.id
  ORDER BY i.ai_score DESC NULLS LAST
  LIMIT 1
) best
ORDER BY c.name;
```

Both return:

| name | interview_id | ai_score |
|---|---|---|
| Asha | 1000 | 72 |
| Ben | 1002 | 91 |
| Dara | 1003 | `NULL` |

Chen and Eli have no interviews, so they're absent. Use `LEFT JOIN LATERAL (...) best ON true` to keep them with NULLs. The other two approaches are Postgres's `DISTINCT ON` (shown in [SQL foundations](lesson:sql-foundations)) and a correlated `MAX` subquery (shown above), which returns ties. Window functions get a full lesson next: [Window functions](lesson:sql-window-functions).

:::yourwork[Connecting this to your work]
**NL-to-SQL at Conciselabs:** LLMs often write `NOT IN (SELECT ...)` for "customers who never X", which is the NULL trap in this lesson, and they often write one huge nested query that nobody can debug. If you ever revisit that design, a defensible improvement is to have the model write step-by-step CTEs. Each step is named and can be run on its own, so when a result is wrong you can see which step broke. That's a concrete answer to "what would you change?"

**MongoDB:** the same ideas exist under different names. `$lookup` with a pipeline is a correlated subquery, `$unionWith` is `UNION ALL`, and `$graphLookup` is MongoDB's recursive CTE for trees. If an interviewer asks how you'd model an org chart or category tree in your MongoDB work, you can now answer in both worlds.
:::

## Practice

- [Second Highest Salary](https://leetcode.com/problems/second-highest-salary/)
- [Customers Who Never Order](https://leetcode.com/problems/customers-who-never-order/) (write it with NOT EXISTS, then explain why NOT IN is risky)
- [Delete Duplicate Emails](https://leetcode.com/problems/delete-duplicate-emails/)
- [Managers with at Least 5 Direct Reports](https://leetcode.com/problems/managers-with-at-least-5-direct-reports/) (subquery or join + HAVING)
- [Department Top Three Salaries](https://leetcode.com/problems/department-top-three-salaries/) (top-N per group; solve it again after the window functions lesson)

## Check yourself

:::question[What is the difference between a scalar subquery and a table subquery?]
A scalar subquery returns exactly one value (one row, one column) and can be used anywhere a value can, like `WHERE ai_score > (SELECT AVG(ai_score) ...)`. If it returns more than one row you get an error, and zero rows gives NULL. A table subquery returns a full result set and is used in FROM as a derived table or with EXISTS/IN.
:::

:::question[What is a correlated subquery, and how does it perform?]
It's a subquery that references a column of the outer query, so logically it's evaluated once per outer row, for example counting each candidate's applications. Postgres turns EXISTS/IN forms into semi-joins, but a correlated scalar subquery in SELECT usually runs per row, which is fine with an index and small data but slow at scale. Then I rewrite it as a join to a pre-aggregated CTE.
:::

:::question[IN vs EXISTS: what's the difference, and which do you use for "not"?]
For the positive case they return the same rows, and Postgres usually plans both as a semi-join. For the negative case, NOT IN returns zero rows if the subquery produces any NULL, because `x <> NULL` is unknown, and Postgres can't plan it as an anti-join. So I always use NOT EXISTS for "rows with no match".
:::

:::question[Why can NOT IN return zero rows unexpectedly?]
`x NOT IN (a, b, NULL)` expands to `x <> a AND x <> b AND x <> NULL`. The last comparison is NULL, so the whole condition is NULL or FALSE, never TRUE, and WHERE drops every row. It fails silently, with no error.
:::

:::question[Are CTEs slower than subqueries in Postgres?]
Not since Postgres 12. A non-recursive CTE referenced once is inlined, so it's planned exactly like a subquery. A CTE referenced more than once is materialized by default (computed once). You can force either behaviour with MATERIALIZED or NOT MATERIALIZED. Before version 12 every CTE was an optimization fence, which is where the reputation comes from.
:::

:::question[How does a recursive CTE work?]
It has an anchor query that produces the starting rows, then UNION ALL, then a recursive query that joins the table to the CTE itself. Postgres runs the anchor, then repeatedly runs the recursive part against only the rows produced in the previous iteration, adding new rows to the result, until an iteration produces nothing. I add a depth limit or cycle check in case the data has cycles.
:::

:::question[UNION vs UNION ALL?]
Both stack the rows of two queries with matching columns. UNION removes duplicate rows, which costs a sort or hash over the whole result. UNION ALL keeps everything and is cheaper. I default to UNION ALL and use UNION only when I really need deduplication, because UNION can also silently drop legitimate identical rows.
:::

:::question[How do you find the second-highest score?]
`SELECT MAX(ai_score) FROM interviews WHERE ai_score < (SELECT MAX(ai_score) FROM interviews)`. That handles ties and returns NULL if there's no second value. An alternative is `SELECT DISTINCT ... ORDER BY ... DESC OFFSET 1 LIMIT 1` wrapped in a scalar subquery so an empty result becomes NULL. For the Nth highest I'd use DENSE_RANK.
:::

:::question[How do you return the top N rows per group?]
The standard answer is ROW_NUMBER() OVER (PARTITION BY group ORDER BY score DESC) in a subquery or CTE, then filter `rn <= N`; I'd use DENSE_RANK if ties should all be included. In Postgres, a LATERAL subquery with ORDER BY ... LIMIT N per group is also great when there's an index, and DISTINCT ON handles the N = 1 case.
:::

:::question[How do you delete duplicate rows but keep one?]
Identify the duplicates by the business key, like email, and keep one deterministic row, like the lowest id. In Postgres: `DELETE FROM candidates c USING candidates d WHERE c.email = d.email AND c.id > d.id`. Alternatively, rank with ROW_NUMBER() OVER (PARTITION BY email ORDER BY id) and delete rows where rn > 1. Then add a unique constraint so it can't recur.
:::

## Say it out loud

1. Explain the NOT IN NULL trap step by step, expanding `5 NOT IN (1, 2, NULL)` into ANDs.
2. Walk through how the recursive org-chart CTE runs, iteration by iteration.
3. Answer "CTE or subquery, which is faster?" for both Postgres 11 and Postgres 12+.
