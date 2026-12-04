---
title: SQL Joins
summary: Explain and write every join type (inner, left, right, full, cross, self) with real result rows, avoid the LEFT JOIN + WHERE and fan-out traps, find rows with no match, and give a confident 60-second answer to "explain joins".
week: 2
order: 2
minutes: 35
tags: [sql, databases, postgres, joins]
---

This is the question that ended a real interview for you. That's actually good news: joins are a small, closed topic. There are six join types, three traps and one mental model. By the end of this lesson you should be able to draw each join on paper, predict the exact result rows, and explain it in 60 seconds without notes.

## The mental model: pairs of rows

Forget Venn diagrams for a moment. They show *sets of values* and hide the most important thing joins do: **create pairs of rows, which can multiply rows.** Use this three-step model instead:

1. **Pair** every row of the left table with every row of the right table (the cross product).
2. **Keep** the pairs where the `ON` condition is `TRUE`.
3. For **outer** joins, **add back** the rows from the preserved side that found no partner, filling the other side's columns with `NULL`.

Every join type is just a choice about step 3:

| Join | Step 3: which unmatched rows come back? |
|---|---|
| `INNER JOIN` | none |
| `LEFT JOIN` | unmatched rows from the left table |
| `RIGHT JOIN` | unmatched rows from the right table |
| `FULL OUTER JOIN` | unmatched rows from both sides |
| `CROSS JOIN` | no step 2 at all: every pair is kept |

The database never literally builds the full cross product (that would be far too slow). It uses smarter algorithms, covered at the end. But the *result* is always as if it did.

::video{id="0OQJDd3QqQM" title="SQL JOINS Tutorial for beginners, Part 1 — techTFQ"}

## The data we'll join

The same tables as in [SQL foundations](lesson:sql-foundations). Here are the three you need most:

**candidates**

| id | name | city |
|---|---|---|
| 1 | Asha | Pune |
| 2 | Ben | Berlin |
| 3 | Chen | Pune |
| 4 | Dara | `NULL` |
| 5 | Eli | London |

**applications**

| id | candidate_id | job_id | status |
|---|---|---|---|
| 100 | 1 | 10 | interviewing |
| 101 | 1 | 20 | rejected |
| 102 | 2 | 10 | hired |
| 103 | 3 | 30 | applied |
| 104 | 4 | 10 | interviewing |

**jobs**

| id | title | team |
|---|---|---|
| 10 | AI Engineer | Platform |
| 20 | Backend Engineer | Platform |
| 30 | Data Analyst | Growth |
| 40 | ML Researcher | Research |

**interviews**: 1000 (application 100, 30 min, score 72), 1001 (application 102, 45 min, 88), 1002 (application 102, 40 min, 91), 1003 (application 104, 30 min, score `NULL`).

How the tables relate:

```mermaid
flowchart LR
  C["candidates"] -- "1 to many" --> A["applications"]
  J["jobs"] -- "1 to many" --> A
  A -- "1 to many" --> I["interviews"]
  I -- "1 to many" --> S["skills_scores"]
```

Things to notice before joining: **Asha has two applications. Eli has none. Job 40 has none. Application 102 has two interviews.** Each of these produces a specific behaviour below.

## INNER JOIN: only matching pairs

```sql
SELECT c.id, c.name, a.id AS app_id, a.job_id, a.status
FROM candidates c
JOIN applications a ON a.candidate_id = c.id
ORDER BY c.id, a.id;
```

| id | name | app_id | job_id | status |
|---|---|---|---|---|
| 1 | Asha | 100 | 10 | interviewing |
| 1 | Asha | 101 | 20 | rejected |
| 2 | Ben | 102 | 10 | hired |
| 3 | Chen | 103 | 30 | applied |
| 4 | Dara | 104 | 10 | interviewing |

Two things happened:
- **Eli disappeared.** He has no application, so no pair satisfied the condition.
- **Asha appears twice.** She matched two applications, so she's in two pairs. One-to-many joins repeat the "one" side.

`JOIN` on its own means `INNER JOIN`.

## LEFT JOIN: keep every row from the left

```sql
SELECT c.id, c.name, a.id AS app_id, a.job_id, a.status
FROM candidates c
LEFT JOIN applications a ON a.candidate_id = c.id
ORDER BY c.id, a.id;
```

| id | name | app_id | job_id | status |
|---|---|---|---|---|
| 1 | Asha | 100 | 10 | interviewing |
| 1 | Asha | 101 | 20 | rejected |
| 2 | Ben | 102 | 10 | hired |
| 3 | Chen | 103 | 30 | applied |
| 4 | Dara | 104 | 10 | interviewing |
| 5 | Eli | `NULL` | `NULL` | `NULL` |

Same five pairs, plus Eli, who had no partner. He's kept and the application columns are filled with `NULL`. A `LEFT JOIN` result always has **at least** as many rows as the left table: every left row appears once or more.

This fixes the gap from the foundations lesson, where job 40 vanished from the counts:

```sql
SELECT j.title, COUNT(a.id) AS apps
FROM jobs j
LEFT JOIN applications a ON a.job_id = j.id
GROUP BY j.id, j.title
ORDER BY j.id;
```

| title | apps |
|---|---|
| AI Engineer | 3 |
| Backend Engineer | 1 |
| Data Analyst | 1 |
| ML Researcher | 0 |

:::warning[COUNT(*) after a LEFT JOIN]
With `COUNT(*)`, ML Researcher shows **1**, not 0. The NULL-padded row is still a row. Count a column from the right table (`COUNT(a.id)`), which skips NULLs. Interviewers love this one.
:::

## RIGHT JOIN: the mirror image

```sql
SELECT j.id AS job_id, j.title, a.id AS app_id, a.status
FROM applications a
RIGHT JOIN jobs j ON j.id = a.job_id
ORDER BY j.id, a.id;
```

| job_id | title | app_id | status |
|---|---|---|---|
| 10 | AI Engineer | 100 | interviewing |
| 10 | AI Engineer | 102 | hired |
| 10 | AI Engineer | 104 | interviewing |
| 20 | Backend Engineer | 101 | rejected |
| 30 | Data Analyst | 103 | applied |
| 40 | ML Researcher | `NULL` | `NULL` |

Every job is kept, including job 40 with no applications. `A RIGHT JOIN B` is exactly `B LEFT JOIN A`, so most people swap the table order and always write `LEFT JOIN`, because reading "start from this table, optionally attach that one" left to right is easier. Know that RIGHT JOIN exists; you'll rarely need it.

## FULL OUTER JOIN: keep unmatched rows from both sides

With foreign keys in place, an application can't exist without a candidate, so candidates and applications can't show FULL JOIN's real power. Its natural home is **reconciliation**: comparing two sources that should agree. Here's one straight from your eval work: the AI grader's per-skill scores against a human grader's scores.

**skills_scores** (AI)

| interview_id | skill | score |
|---|---|---|
| 1000 | python | 7 |
| 1000 | sql | 4 |
| 1001 | python | 9 |
| 1001 | sql | 8 |
| 1002 | system_design | 9 |

**human_grades**

| interview_id | skill | score |
|---|---|---|
| 1000 | python | 6 |
| 1000 | sql | 4 |
| 1001 | python | 9 |
| 1003 | python | 5 |

```sql
SELECT COALESCE(ai.interview_id, h.interview_id) AS interview_id,
       COALESCE(ai.skill, h.skill)               AS skill,
       ai.score AS ai_score,
       h.score  AS human_score
FROM skills_scores ai
FULL JOIN human_grades h
  ON  h.interview_id = ai.interview_id
  AND h.skill        = ai.skill
ORDER BY 1, 2;
```

| interview_id | skill | ai_score | human_score |
|---|---|---|---|
| 1000 | python | 7 | 6 |
| 1000 | sql | 4 | 4 |
| 1001 | python | 9 | 9 |
| 1001 | sql | 8 | `NULL` |
| 1002 | system_design | 9 | `NULL` |
| 1003 | python | `NULL` | 5 |

Three matched pairs, two rows only the AI scored, and one row only the human scored (the AI pipeline never scored interview 1003). `COALESCE` picks the key from whichever side exists. Add `WHERE ai.score IS DISTINCT FROM h.score` and you get exactly the rows needing attention: disagreements plus anything missing on either side.

This also shows a **join on two columns**: a skill score is identified by `(interview_id, skill)` together, so both must match.

## CROSS JOIN: every combination

```sql
SELECT j.title, s.skill
FROM jobs j
CROSS JOIN (VALUES ('python'), ('sql')) AS s(skill)
WHERE j.team = 'Platform'
ORDER BY j.title, s.skill;
```

| title | skill |
|---|---|
| AI Engineer | python |
| AI Engineer | sql |
| Backend Engineer | python |
| Backend Engineer | sql |

Two jobs × two skills = four rows. Real uses are generating a **grid** of every expected combination and then finding gaps. For example, which required skills did the AI grader forget to score?

```sql
SELECT i.id AS interview_id, s.skill
FROM interviews i
CROSS JOIN (VALUES ('python'), ('sql')) AS s(skill)
LEFT JOIN skills_scores ss
  ON ss.interview_id = i.id AND ss.skill = s.skill
WHERE ss.interview_id IS NULL
ORDER BY 1, 2;
```

| interview_id | skill |
|---|---|
| 1002 | python |
| 1002 | sql |
| 1003 | python |
| 1003 | sql |

:::warning[The accidental cross join]
`FROM candidates, applications` with a forgotten `WHERE` condition is a cross join: 5 × 5 = 25 rows here, and 100k × 1M = 100 billion rows in production. If a query suddenly returns far too many rows or never finishes, look for a missing join condition first.
:::

## SELF JOIN: a table joined to itself

There's no `SELF JOIN` keyword. You join a table to itself using two aliases, as if it were two tables.

Pairs of candidates in the same city:

```sql
SELECT c1.name AS candidate_a, c2.name AS candidate_b, c1.city
FROM candidates c1
JOIN candidates c2
  ON  c1.city = c2.city
  AND c1.id < c2.id;
```

| candidate_a | candidate_b | city |
|---|---|---|
| Asha | Chen | Pune |

Why `c1.id < c2.id`? Without it you'd get six rows: Asha–Asha, Asha–Chen, Chen–Asha, Chen–Chen, Ben–Ben, Eli–Eli. `<` removes self-pairs and mirror duplicates. Dara (NULL city) never matches anyone, not even herself, because `NULL = NULL` isn't true.

The classic interview version is employees and managers in one table:

```sql
-- employees(id, name, manager_id)
SELECT e.name AS employee, m.name AS manager
FROM employees e
LEFT JOIN employees m ON m.id = e.manager_id;
```

It's a `LEFT JOIN` so the CEO (no manager) still appears, with a NULL manager.

::video{id="RehbnzKHS28" title="SQL JOINS Tutorial for beginners, Part 2 — techTFQ"}

## Summary of join types

| Join | Rows kept | Unmatched left rows | Unmatched right rows | Typical use |
|---|---|---|---|---|
| INNER | matching pairs | dropped | dropped | "orders with their customer" |
| LEFT | matching pairs + all left | kept, right side NULL | dropped | "every job with its application count, including 0" |
| RIGHT | matching pairs + all right | dropped | kept, left side NULL | same as LEFT with tables swapped |
| FULL OUTER | matching pairs + all of both | kept | kept | reconciling two sources |
| CROSS | every pair | n/a | n/a | grids, combinations |
| SELF | any of the above, same table twice | depends | depends | hierarchies, comparing rows within a table |

## NULLs from unmatched rows

After an outer join, a `NULL` in a right-side column can mean two different things:
1. There was **no matching row** (padding), or
2. The row matched, and **the column itself is NULL**.

```sql
SELECT a.id AS app_id, i.id AS interview_id, i.ai_score
FROM applications a
LEFT JOIN interviews i ON i.application_id = a.id
ORDER BY a.id, i.id;
```

| app_id | interview_id | ai_score |
|---|---|---|
| 100 | 1000 | 72 |
| 101 | `NULL` | `NULL` |
| 102 | 1001 | 88 |
| 102 | 1002 | 91 |
| 103 | `NULL` | `NULL` |
| 104 | 1003 | `NULL` |

"Applications with no interview" are 101 and 103. If you test `WHERE i.ai_score IS NULL` you also get 104, which *has* an interview that just isn't scored yet. **Test the right table's primary key or join column** (`WHERE i.id IS NULL`), because those can only be NULL when there was no match.

## The trap: ON vs WHERE in outer joins

Goal: every candidate, with their *interviewing* applications if they have any.

```sql
-- Wrong
SELECT c.name, a.id AS app_id, a.status
FROM candidates c
LEFT JOIN applications a ON a.candidate_id = c.id
WHERE a.status = 'interviewing';
```

| name | app_id | status |
|---|---|---|
| Asha | 100 | interviewing |
| Dara | 104 | interviewing |

Ben, Chen and Eli are gone. Follow the logical order: the `LEFT JOIN` produced six rows (Eli padded with NULL), and **then** `WHERE` ran. For Eli, `NULL = 'interviewing'` is NULL, so he's dropped. Ben and Chen matched applications with other statuses, so they're dropped too. **A WHERE condition on the right table quietly turned the LEFT JOIN into an INNER JOIN.**

```sql
-- Right: the condition is part of the matching
SELECT c.name, a.id AS app_id, a.status
FROM candidates c
LEFT JOIN applications a
  ON  a.candidate_id = c.id
  AND a.status = 'interviewing'
ORDER BY c.id;
```

| name | app_id | status |
|---|---|---|
| Asha | 100 | interviewing |
| Ben | `NULL` | `NULL` |
| Chen | `NULL` | `NULL` |
| Dara | 104 | interviewing |
| Eli | `NULL` | `NULL` |

In `ON`, the condition restricts **what can match**. Every candidate is still preserved. Asha keeps only her interviewing application.

The "clever" fix `WHERE a.status = 'interviewing' OR a.status IS NULL` is also wrong: it keeps Eli but still drops Ben and Chen, whose matched rows had other statuses.

| Your filter is on... | Put it in | Effect |
|---|---|---|
| the preserved (left) table | `WHERE` | removes left rows, as intended |
| the optional (right) table, meaning "only attach these" | `ON` | every left row survives; fewer things match |
| the right table, meaning "rows with no match" | `WHERE right.id IS NULL` | an anti-join (next section) |

For an `INNER JOIN`, putting a condition in `ON` or `WHERE` gives the same result. Keep join conditions in `ON` and filters in `WHERE` for readability.

:::warning[The same trap, one join later]
`candidates c LEFT JOIN applications a ON ... JOIN interviews i ON i.application_id = a.id`: the second, *inner* join needs `a.id` to match something, and Eli's `a.id` is NULL, so he's removed. Once you start a LEFT JOIN chain, every later join that touches the optional tables must also be a LEFT JOIN.
:::

## Anti-join: rows with no match

"Candidates who never applied" is an anti-join. There are two standard ways to write it:

```sql
-- 1. LEFT JOIN ... IS NULL
SELECT c.id, c.name
FROM candidates c
LEFT JOIN applications a ON a.candidate_id = c.id
WHERE a.id IS NULL;

-- 2. NOT EXISTS
SELECT c.id, c.name
FROM candidates c
WHERE NOT EXISTS (
  SELECT 1 FROM applications a WHERE a.candidate_id = c.id
);
```

| id | name |
|---|---|
| 5 | Eli |

Jobs nobody applied to:

```sql
SELECT j.id, j.title
FROM jobs j
WHERE NOT EXISTS (SELECT 1 FROM applications a WHERE a.job_id = j.id);
-- 40 | ML Researcher
```

In Postgres both forms usually produce the same plan (a "Hash Anti Join"). `NOT EXISTS` states the intent most clearly. **Avoid `NOT IN (subquery)`**: if the subquery returns a single NULL, it returns no rows at all. The full explanation is in [Subqueries and CTEs](lesson:sql-subqueries-ctes).

## Semi-join: rows with at least one match

"Candidates who have had at least one interview." The obvious join returns duplicates:

```sql
SELECT c.name
FROM candidates c
JOIN applications a ON a.candidate_id = c.id
JOIN interviews i   ON i.application_id = a.id
ORDER BY c.name;
-- Asha, Ben, Ben, Dara
```

Ben appears twice because he has two interviews. You asked a yes/no question ("does a match exist?"), so ask it with `EXISTS`:

```sql
SELECT c.name
FROM candidates c
WHERE EXISTS (
  SELECT 1
  FROM applications a
  JOIN interviews i ON i.application_id = a.id
  WHERE a.candidate_id = c.id
)
ORDER BY c.name;
-- Asha, Ben, Dara
```

`EXISTS` returns each outer row at most once and can stop at the first match. `SELECT DISTINCT` after a join also removes duplicates, but it does extra work and hides your intent.

## Fan-out: when one-to-many joins multiply rows

This is the bug that ships to production, because the query runs fine and the numbers look plausible.

Goal: per candidate, the number of applications and total interview minutes. First, look at the joined rows **before** grouping:

```sql
SELECT c.name, a.id AS app_id, i.id AS interview_id, i.duration_min
FROM candidates c
LEFT JOIN applications a ON a.candidate_id = c.id
LEFT JOIN interviews i   ON i.application_id = a.id
ORDER BY c.id, a.id, i.id;
```

| name | app_id | interview_id | duration_min |
|---|---|---|---|
| Asha | 100 | 1000 | 30 |
| Asha | 101 | `NULL` | `NULL` |
| Ben | 102 | 1001 | 45 |
| Ben | 102 | 1002 | 40 |
| Chen | 103 | `NULL` | `NULL` |
| Dara | 104 | 1003 | 30 |
| Eli | `NULL` | `NULL` | `NULL` |

Ben's single application now appears **twice**, once per interview. Aggregate that naively:

```sql
SELECT c.name, COUNT(a.id) AS apps, SUM(i.duration_min) AS minutes
FROM candidates c
LEFT JOIN applications a ON a.candidate_id = c.id
LEFT JOIN interviews i   ON i.application_id = a.id
GROUP BY c.id, c.name
ORDER BY c.id;
```

| name | apps | minutes |
|---|---|---|
| Asha | 2 | 30 |
| Ben | **2** | 85 |
| Chen | 1 | `NULL` |
| Dara | 1 | 30 |
| Eli | 0 | `NULL` |

Ben applied once, but the count says 2. The fix is to **aggregate each child table at its own grain before joining**:

```sql
WITH mins AS (
  SELECT application_id, SUM(duration_min) AS minutes
  FROM interviews
  GROUP BY application_id
)
SELECT c.name,
       COUNT(a.id)                 AS apps,
       COALESCE(SUM(m.minutes), 0) AS minutes
FROM candidates c
LEFT JOIN applications a ON a.candidate_id = c.id
LEFT JOIN mins m         ON m.application_id = a.id
GROUP BY c.id, c.name
ORDER BY c.id;
```

| name | apps | minutes |
|---|---|---|
| Asha | 2 | 30 |
| Ben | 1 | 85 |
| Chen | 1 | 0 |
| Dara | 1 | 30 |
| Eli | 0 | 0 |

`COUNT(DISTINCT a.id)` would also fix the count, but it can't fix sums: `SUM(DISTINCT ...)` collapses equal values (two 30-minute interviews would count once), which is another bug.

The same problem shows up with measures:

```sql
SELECT SUM(i.duration_min) AS total_minutes
FROM interviews i
JOIN skills_scores s ON s.interview_id = i.id;
-- 190
```

All interviews together only lasted 145 minutes. Interview 1000 has two skill rows, so its 30 minutes were counted twice, and interview 1001's 45 minutes were counted twice too.

:::tip[The grain rule]
Before any join, say each table's **grain** out loud: "one row per application", "one row per interview", "one row per interview per skill". After a join, the result has the *finest* grain involved. Only aggregate a measure at its own grain, and pre-aggregate children before joining them to a parent.
:::

## Joining three or more tables

Each `JOIN` adds one table to the working set built so far:

```sql
SELECT c.name, j.title, i.scheduled_at, i.ai_score
FROM candidates c
JOIN applications a ON a.candidate_id = c.id
JOIN jobs j         ON j.id = a.job_id
JOIN interviews i   ON i.application_id = a.id
ORDER BY i.scheduled_at;
```

| name | title | scheduled_at | ai_score |
|---|---|---|---|
| Ben | AI Engineer | 2026-11-06 14:00 | 88 |
| Asha | AI Engineer | 2026-11-08 10:00 | 72 |
| Ben | AI Engineer | 2026-11-09 11:00 | 91 |
| Dara | AI Engineer | 2026-11-15 09:30 | `NULL` |

Walk the chain using the relationship diagram: candidate → application → job, and application → interview. For **inner** joins the written order doesn't matter, and the planner reorders them freely. When you mix inner and outer joins the order matters, as the warning above showed.

## Multi-column joins, USING and NATURAL

When the join columns have **the same name on both sides**, `USING` is shorthand:

```sql
SELECT interview_id, skill, ai.score AS ai_score, h.score AS human_score
FROM skills_scores ai
FULL JOIN human_grades h USING (interview_id, skill)
ORDER BY interview_id, skill;
```

This gives the same six rows as the FULL JOIN above. With `USING`, the shared columns appear **once** in the output, and in a FULL JOIN they're automatically filled from whichever side has a value, so no `COALESCE` is needed. Our other tables use `candidates.id` vs `applications.candidate_id`, so they need `ON`.

`NATURAL JOIN` joins on *every* column with a matching name. Avoid it: add a `created_at` or `id` column to both tables later and the join silently changes meaning.

## How the database actually executes a join

You can't control this directly, but you'll see it in `EXPLAIN` output ([Indexes and query plans](lesson:db-indexes-query-plans)), and "how does a DB join two tables?" is a common follow-up.

| Algorithm | How it works | Good when | Cost intuition |
|---|---|---|---|
| **Nested loop** | For each row of the outer input, look up matching rows in the inner input, ideally through an index | Outer side is small and the inner join column is indexed | outer rows × cost of one lookup |
| **Hash join** | Build a hash table on the smaller input's join key, then stream the larger input and probe it | Large, unsorted inputs; equality conditions | roughly n + m; needs memory (`work_mem`) |
| **Merge join** | Sort both inputs on the join key (or read them already sorted from an index) and walk them in step | Both inputs already sorted, or very large | n + m when presorted, plus sorting cost otherwise |

```mermaid
flowchart LR
  subgraph Build
    S["Smaller input: candidates"] --> HT["Hash table keyed on id"]
  end
  subgraph Probe
    L["Larger input: applications, row by row"] --> P["Look up candidate_id in hash table"]
  end
  HT --> P
  P --> O["Emit matched pairs"]
```

Hash and merge joins only work for **equality** conditions. A condition like `i2.scheduled_at > i1.scheduled_at` can only run as a nested loop. The planner picks the algorithm from table statistics. When its row estimates are badly wrong (say it expects 1 row and gets 50,000), it can pick a nested loop where a hash join would be far faster, which is why "estimated vs actual rows" is the first thing to check in a slow plan.

::video{id="YIdIaPopfpk" title="Hash Joins, Sort-Merge Joins, Nested Loop Join Algorithms — CMU Database Group"}

## The 60-second answer

:::interview[Explain SQL joins]
"A join combines rows from two tables by pairing rows that satisfy a condition, usually a foreign key matching a primary key. INNER JOIN keeps only matching pairs. In my interview-platform schema, candidates joined to applications drops candidates who never applied, and a candidate with two applications appears twice, because one-to-many joins repeat the 'one' side. LEFT JOIN keeps every row from the left table and fills the right side with NULLs where there's no match. That's how I'd list every job with its application count, including zero, counting a right-side column rather than COUNT(*). RIGHT JOIN is the mirror image, so I usually just swap the tables. FULL OUTER keeps unmatched rows from both sides, which is great for reconciling, say, AI scores against human grades. CROSS JOIN is every combination, and a self join joins a table to itself, like employee to manager. Two traps I watch for: a WHERE filter on the right table turns a LEFT JOIN into an inner join, so that condition belongs in ON; and joining one-to-many tables multiplies rows, so I pre-aggregate children before joining. For 'rows with no match' I use NOT EXISTS or LEFT JOIN ... WHERE right.id IS NULL."
:::

Practise saying that until it takes under 70 seconds. Then practise drawing the three sample tables and walking an interviewer through the LEFT JOIN result row by row.

:::yourwork[Where this shows up in your own work]
**Conciselabs NL-to-SQL:** in your NL-to-SQL work, the two most dangerous LLM mistakes are exactly the traps above: a right-table filter in `WHERE` after a `LEFT JOIN`, and fan-out double counting. Both run without errors and return believable numbers, so "the SQL executed" is not evidence it's correct. That's a strong, honest point to make when you're asked how you'd validate generated SQL: golden questions with known result sets, compared row by row.

**Tern evals:** the AI-vs-human FULL JOIN above is the SQL version of what an eval does: line up model judgments and human labels on the same key, then measure agreement and find items missing on either side. If you can explain your 58% → 93% accuracy work in terms of "matched pairs, disagreements, and unscored items", you're showing you understand both.
:::

## Practice

These are all in LeetCode's SQL 50. Write them in Postgres, then say the join type and why out loud:
- [Combine Two Tables](https://leetcode.com/problems/combine-two-tables/) (LEFT JOIN)
- [Replace Employee ID With The Unique Identifier](https://leetcode.com/problems/replace-employee-id-with-the-unique-identifier/) (LEFT JOIN)
- [Customer Who Visited but Did Not Make Any Transactions](https://leetcode.com/problems/customer-who-visited-but-did-not-make-any-transactions/) (anti-join + GROUP BY)
- [Rising Temperature](https://leetcode.com/problems/rising-temperature/) (self join on dates)
- [Students and Examinations](https://leetcode.com/problems/students-and-examinations/) (CROSS JOIN + LEFT JOIN, the grid pattern)
- [Employees Earning More Than Their Managers](https://leetcode.com/problems/employees-earning-more-than-their-managers/) (self join)

## Check yourself

:::question[What is the difference between INNER JOIN and LEFT JOIN?]
INNER JOIN returns only the pairs of rows where the join condition matches, so rows without a partner disappear. LEFT JOIN returns all of those pairs plus every left-table row that found no partner, with the right-side columns set to NULL. Example: candidates LEFT JOIN applications keeps Eli, who never applied, with NULL application columns; the inner join drops him.
:::

:::question[When would you use a FULL OUTER JOIN? Give a real example.]
When you need unmatched rows from both sides, which mostly means reconciliation: comparing two sources that should agree. For example, joining AI skill scores to human grades on (interview_id, skill) shows matched pairs, items only the AI scored and items only the human scored. Adding `WHERE ai.score IS DISTINCT FROM h.score` lists every disagreement or gap.
:::

:::question[Why does a WHERE condition on the right table break a LEFT JOIN, and how do you fix it?]
WHERE runs after the join. Unmatched rows have NULL in the right-side columns, and a condition like `a.status = 'interviewing'` evaluates to NULL for them, so they're dropped. The result becomes the same as an inner join. Move the condition into the ON clause so it restricts what can match while every left row is still kept.
:::

:::question[How do you find candidates who have never applied? Give two ways.]
An anti-join. Either `LEFT JOIN applications a ON a.candidate_id = c.id WHERE a.id IS NULL`, or `WHERE NOT EXISTS (SELECT 1 FROM applications a WHERE a.candidate_id = c.id)`. Postgres usually plans both as a hash anti join. I avoid NOT IN with a subquery, because a single NULL in the subquery makes it return nothing.
:::

:::question[What is a semi-join, and why use EXISTS instead of a JOIN for it?]
A semi-join returns rows from one table that have at least one match in another, without repeating them. A regular join returns one row per match, so Ben appears twice for his two interviews. EXISTS answers the yes/no question directly, returns each row once, and can stop at the first match. DISTINCT after a join also works but does extra work and hides intent.
:::

:::question[What is fan-out, and how does it cause double counting?]
When you join a parent to a child table with many rows per parent, each parent row is repeated once per child. Any count or sum of parent-level values is then multiplied: Ben's one application counted as two because it has two interviews. The fix is to aggregate the child table at its own grain first (in a CTE or subquery) and then join the result, or use COUNT(DISTINCT) for pure counts.
:::

:::question[Why does COUNT(*) return 1 for a job with no applications after a LEFT JOIN?]
The LEFT JOIN still produces one row for that job, with NULLs in the application columns, and COUNT(*) counts rows regardless of content. COUNT(a.id) counts only non-NULL values, so it correctly returns 0.
:::

:::question[What is a self join? Give an example.]
Joining a table to itself using two aliases, so you can compare rows within the same table. Examples: employees joined to employees on `m.id = e.manager_id` to show each person's manager (as a LEFT JOIN so the CEO stays), or candidates joined to candidates on the same city with `c1.id < c2.id` to list pairs without duplicates.
:::

:::question[What are nested loop, hash join and merge join?]
They're the three physical join algorithms. A nested loop looks up matches for each outer row and is best when the outer side is small and the inner side has an index. A hash join builds a hash table on the smaller input and probes it with the larger one, which is best for big unsorted inputs with equality conditions. A merge join walks two inputs sorted on the key. The planner chooses based on row estimates, which is why bad statistics can cause bad join choices.
:::

:::question[What is the difference between USING and ON, and why avoid NATURAL JOIN?]
ON takes any condition. USING (col) is shorthand when both tables have identically named join columns, and it outputs that column once; in a FULL JOIN it's filled from whichever side exists. NATURAL JOIN joins on every same-named column automatically, so adding a column like created_at to both tables silently changes the join. That's why I avoid it.
:::

## Say it out loud

1. Give the 60-second "explain joins" answer, then draw the candidates and applications tables and walk through the LEFT JOIN result row by row.
2. Explain the LEFT JOIN + WHERE trap using the "interviewing applications" example, including why `OR a.status IS NULL` doesn't fix it.
3. Explain fan-out using Ben's two interviews, and say the grain rule in one sentence.
