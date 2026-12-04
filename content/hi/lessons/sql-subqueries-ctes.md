---
title: Subqueries, CTEs और Set Operations
summary: Scalar, row, table और correlated subqueries use करें, IN, EXISTS और NOT EXISTS में से सुरक्षित तरीके से चुनें, CTEs (recursive भी) से queries को structure करें, UNION/INTERSECT/EXCEPT से results जोड़ें, और classic interview problems solve करें।
week: 2
order: 3
minutes: 30
tags: [sql, databases, postgres, cte]
source_hash: 2e5645396f7b
---

Joins tables को साथ-साथ जोड़ते हैं। Subqueries और CTEs से आप **छोटी queries को मिलाकर एक query बना सकते हैं**: पहले कुछ compute करो, फिर उसे use करो। ज़्यादातर "medium" SQL interview problems (second highest value, duplicates, top-N per group, hierarchies) असल में एक सवाल को steps में तोड़ने के बारे में होती हैं। यह lesson आपको इसके लिए tools देता है।

Schema और data वही है जो [SQL की बुनियाद](lesson:sql-foundations) में था। सबसे ज़्यादा use होने वाली rows की एक छोटी याद-दिहानी:

| interview id | application_id | duration_min | ai_score |
|---|---|---|---|
| 1000 | 100 (Asha, job 10) | 30 | 72 |
| 1001 | 102 (Ben, job 10) | 45 | 88 |
| 1002 | 102 (Ben, job 10) | 40 | 91 |
| 1003 | 104 (Dara, job 10) | 30 | `NULL` |

Applications: 100 और 101 Asha की हैं (job 10 interviewing, job 20 rejected), 102 Ben की है (hired), 103 Chen की है (applied) और 104 Dara की है (interviewing)। Eli (id 5) की कोई application नहीं है।

::video{id="m1KcNV-Zhmc" title="Advanced SQL Tutorial: Subqueries — Alex The Analyst"}

## Shape के हिसाब से subqueries

Subquery किसी दूसरे statement के अंदर लिखा गया `SELECT` है। आप उसके साथ क्या कर सकते हैं, यह उसके **shape** पर निर्भर करता है: वह कितनी rows और columns लौटाती है।

| Shape | क्या लौटाती है | कहाँ use होती है | Example use |
|---|---|---|---|
| Scalar | 1 row, 1 column | जहाँ भी कोई value आ सकती है | average से compare करना |
| Row | 1 row, कई columns | row comparisons | values के एक pair से match करना |
| Column / multi-row | कई rows, 1 column | `IN`, `ANY`, `ALL` | "क्या यह इस set में है" |
| Table | कई rows और columns | `FROM` (derived table), `EXISTS` | पहले pre-aggregate, फिर query |

### Scalar subqueries

वे interviews जिनका score overall average से ऊपर है:

```sql
SELECT id, ai_score
FROM interviews
WHERE ai_score > (SELECT AVG(ai_score) FROM interviews);
```

| id | ai_score |
|---|---|
| 1001 | 88 |
| 1002 | 91 |

Inner query एक बार चलती है और लगभग 83.67 लौटाती है। अगर scalar subquery **एक से ज़्यादा row** लौटाए, तो Postgres `more than one row returned by a subquery used as an expression` error देता है। अगर वह **zero rows** लौटाए, तो value NULL होती है।

### Row subqueries

Row constructor से एक साथ कई columns compare करें। यह रहा हर application का best interview:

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

Application 104 का maximum NULL है, और `(104, NULL) IN (...)` कभी TRUE नहीं होता, इसलिए interview 1003 result में नहीं आता। NULLs SQL के हर कोने में घुस जाते हैं।

### Table subqueries (derived tables)

`FROM` में लिखी subquery एक temporary table की तरह काम करती है। Apply करने वाले हर candidate की औसत applications:

```sql
SELECT ROUND(AVG(apps), 2) AS avg_apps
FROM (
  SELECT candidate_id, COUNT(*) AS apps
  FROM applications
  GROUP BY candidate_id
) AS per_candidate;
-- 1.25   (2 + 1 + 1 + 1) / 4
```

Aggregates को सीधे nest नहीं कर सकते (`AVG(COUNT(*))` error है), इसलिए आप दो steps में aggregate करते हैं। पुराने Postgres versions में alias (`AS per_candidate`) ज़रूरी है; Postgres 16 से यह optional है, लेकिन इसे हमेशा लिखें।

## Correlated subqueries

**Correlated** subquery outer query के किसी column को refer करती है, इसलिए logically वह **हर outer row के लिए एक बार** evaluate होती है।

हर candidate का application count, एक column के रूप में:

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

हर candidate की latest application:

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

अगर किसी candidate की दो applications बिल्कुल एक ही latest time पर हों, तो दोनों लौटेंगी। तय करें कि यह ठीक है या नहीं, वरना tiebreaker के साथ `ROW_NUMBER()` use करें ([Window functions](lesson:sql-window-functions))।

**Performance:** "हर outer row के लिए एक बार" *मतलब* बताता है, ज़रूरी नहीं कि execution भी ऐसा ही हो। Postgres ज़्यादातर `EXISTS` और `IN` subqueries को semi-joins में बदल देता है, जो efficient हैं। `SELECT` में लिखी correlated *scalar* subquery आमतौर पर हर outer row के लिए एक "SubPlan" के रूप में चलती है। 50 rows के लिए यह ठीक है, लेकिन 5 million rows पर तकलीफ़ देती है, जब तक inner lookup किसी index को hit न करे। जब यह slow हो, तो इसे किसी pre-aggregated derived table या CTE के साथ join के रूप में दोबारा लिखें।

## IN vs EXISTS, और NOT IN का trap

**Positive** सवाल के लिए `IN` और `EXISTS` एक ही answer देते हैं:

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

Modern Postgres में दोनों semi-join बन जाते हैं, इसलिए यहाँ "EXISTS ज़्यादा fast है" वाली पुरानी सलाह ज़्यादातर सुनी-सुनाई बात है। छोटी literal lists और simple sets के लिए `IN` use करें। जब match के लिए कई conditions या columns चाहिए, तब `EXISTS` use करें।

**Negative** सवाल में दोनों का फ़र्क साफ़ दिखता है। मान लीजिए `applications.candidate_id` nullable होता, जैसे job-board से आए imports जिनका अभी किसी candidate से match नहीं हुआ, और एक row में `candidate_id = NULL` होता:

```sql
SELECT name FROM candidates
WHERE id NOT IN (SELECT candidate_id FROM applications);
-- (0 rows!)

SELECT name FROM candidates c
WHERE NOT EXISTS (SELECT 1 FROM applications a WHERE a.candidate_id = c.id);
-- Eli
```

`NOT IN` कुछ भी क्यों नहीं लौटाता? `5 NOT IN (1, 2, 3, 4, NULL)` expand होकर `5 <> 1 AND 5 <> 2 AND 5 <> 3 AND 5 <> 4 AND 5 <> NULL` बनता है, जो `TRUE AND ... AND NULL` है, यानी `NULL`। `WHERE` NULL को drop कर देता है, और ऐसा हर candidate के साथ होता है।

:::warning[Subquery के साथ NOT IN]
Subquery के result में एक भी NULL हो, तो `NOT IN` zero rows लौटाता है, और कोई error भी नहीं आता। यह आमतौर पर slow भी होता है: इन NULL semantics की वजह से Postgres आमतौर पर `NOT IN (subquery)` को anti-join के रूप में plan नहीं कर पाता। **Anti-joins के लिए `NOT EXISTS` use करें।** जिस literal list को आप खुद control करते हैं, उसके साथ `NOT IN` (`status NOT IN ('rejected', 'withdrawn')`) ठीक है।
:::

## CTEs: steps को नाम देना

**Common table expression** (`WITH ... AS (...)`) एक named subquery है जो statement के ऊपर define की जाती है। यह derived table से ज़्यादा ताकत नहीं देता; यह **readability** देता है। आप हर step को नाम दे सकते हैं, query को ऊपर से नीचे पढ़ सकते हैं, और एक step को अगले step में refer कर सकते हैं।

दो pre-aggregated steps से बना per-job funnel (जो [SQL joins](lesson:sql-joins) वाली fan-out problem से भी बचाता है):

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

हर candidate का best score, फिर names से join किया गया:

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

यह एक common interview follow-up है, और इसका जवाब version पर निर्भर करता है:

- **Postgres 12 से पहले**, हर CTE **materialized** होता था: एक बार compute होकर temporary result में रखा जाता था और "optimization fence" की तरह treat होता था। Outer query के filters अंदर push नहीं होते थे, इसलिए CTE उसी subquery से कहीं ज़्यादा slow हो सकता था।
- **Postgres 12 से**, जो non-recursive, side-effect-free CTE **एक बार refer होता है, वह inline हो जाता है**, इसलिए उसकी performance subquery जैसी होती है। जो CTE **एक से ज़्यादा बार** refer होता है, वह by default materialized होता है (एक बार compute, फिर reuse)।
- आप इसे override कर सकते हैं: `WITH x AS MATERIALIZED (...)` fence force करता है (तब काम का है जब कोई महँगा step reuse हो रहा हो, या planner को खराब plan चुनने से रोकना हो), और `NOT MATERIALIZED` inlining force करता है।

| Tool | Scope | किसके लिए अच्छा |
|---|---|---|
| Derived table (FROM में subquery) | एक query | जल्दी से एक बार वाला step |
| CTE | एक statement | पढ़ने में आसान multi-step logic, recursion |
| View | permanent, named query | कई queries में logic reuse करना |
| Materialized view | permanent, stored result | महँगी reports जो schedule पर refresh होती हैं |
| Temp table | session | कई statements में एक intermediate result reuse करना, और उस पर index बनाना |

:::interview[CTE vs subquery]
"Functionally दोनों बराबर हैं: CTE एक named subquery ही है। जब query में कई steps हों, तो readability के लिए मैं CTEs use करता हूँ, क्योंकि हर step को एक नाम मिलता है और query ऊपर से नीचे पढ़ी जा सकती है। Performance की बात करें, तो Postgres 12 और उसके बाद, एक बार refer होने वाला CTE बिल्कुल subquery की तरह inline हो जाता है, इसलिए कोई cost नहीं है। अगर वह एक से ज़्यादा बार refer हो, तो by default materialized होता है, और मैं इसे MATERIALIZED या NOT MATERIALIZED से control कर सकता हूँ। पुराने Postgres versions में CTEs हमेशा optimization fence होते थे, 'CTEs slow होते हैं' वाली reputation वहीं से आई है।"
:::

::video{id="QNfnuK-1YYY" title="SQL WITH Clause: How to write SQL Queries using WITH Clause — techTFQ"}

## Recursive CTEs: trees और graphs पर चलना

कुछ data hierarchical होता है: org chart, category tree, skill taxonomy (`programming > python > asyncio`), threaded comments। Normal query सिर्फ तय गहराई तक ही जा सकती है। **Recursive CTE** तब तक चलता रहता है जब तक कुछ बचा न हो।

Interviewers का org chart लेते हैं:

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

यह कैसे चलता है:

```mermaid
flowchart TD
  A["Run the anchor query"] --> W["Working table = anchor rows, added to the result"]
  W --> R["Run the recursive step, joining against the working table only"]
  R --> Q{"Did it produce new rows?"}
  Q -- "yes" --> N["Working table = just the new rows, added to the result"]
  N --> R
  Q -- "no" --> E["Stop and return all accumulated rows"]
```

- Iteration 0 (anchor): Priya।
- Iteration 1: वे लोग जिनकी manager Priya है: Omar, Lina।
- Iteration 2: वे लोग जिनके manager Omar या Lina हैं: Raj।
- Iteration 3: Mei।
- Iteration 4: किसी की manager Mei नहीं है, इसलिए कोई नई row नहीं। यहीं रुक जाओ।

ज़रूरी details:
- **Types anchor से आते हैं।** इसीलिए anchor में `name::text AS path` लिखा है। अगर `name` `varchar(50)` होता, तो बढ़ता हुआ path anchor के column type में fit नहीं होता और Postgres error देता।
- **ऊपर की तरफ़ चलना** (Mei की management chain) यही pattern उल्टा है: anchor `WHERE id = 5`, recursive step `JOIN employees m ON m.id = o.manager_id`। यह Mei, Raj, Omar, Priya लौटाता है।
- **Cycles** (खराब data, जहाँ A, B का manager है और B, A का) `UNION ALL` को हमेशा के लिए loop में डाल देते हैं। इससे बचने के लिए depth limit लगाएँ (`WHERE o.depth < 20`), visited ids को एक array में track करें (`WHERE NOT e.id = ANY(o.visited)`), या Postgres 14 का `CYCLE` clause use करें। अगर आप `depth` column साथ ले जा रहे हैं, तो `UNION` पर switch करने से मदद नहीं मिलती, क्योंकि rows कभी हूबहू repeat नहीं होतीं।
- Number या date sequence बनाने के लिए recursion की ज़रूरत ही नहीं है: `generate_series('2026-11-01'::date, '2026-11-30', interval '1 day')`।

::video{id="7hZYh9qXxe4" title="Recursive SQL Queries Tutorial — techTFQ"}

## Set operations: UNION, INTERSECT, EXCEPT

Joins tables को साथ-साथ रखते हैं (ज़्यादा columns)। Set operations results को **एक के ऊपर एक** रखते हैं (ज़्यादा rows)। दो queries लेते हैं:

- **A**: वे candidates जिन्होंने job 10 के लिए apply किया, यानी 1, 2, 4
- **B**: वे candidates जिनका कोई interview 85 या उससे ज़्यादा score हुआ, यानी 2, 2 (Ben, दो बार: interviews 1001 और 1002)

```sql
SELECT candidate_id FROM applications WHERE job_id = 10            -- A
UNION
SELECT a.candidate_id
FROM interviews i JOIN applications a ON a.id = i.application_id
WHERE i.ai_score >= 85;                                            -- B
```

| Operation | Result | मतलब |
|---|---|---|
| `A UNION B` | 1, 2, 4 | दोनों में से किसी में भी, duplicates हटाकर |
| `A UNION ALL B` | 1, 2, 4, 2, 2 | सब कुछ, duplicates समेत |
| `A INTERSECT B` | 2 | दोनों में |
| `A EXCEPT B` | 1, 4 | A में, लेकिन B में नहीं |
| `B EXCEPT A` | (कुछ नहीं) | B में, लेकिन A में नहीं |

Rules:
- दोनों queries में **columns की संख्या बराबर** होनी चाहिए, compatible types के साथ। Column names पहली query से आते हैं।
- `ORDER BY` बिल्कुल आखिर में आता है और combined result को sort करता है।
- Duplicates हटाते वक्त set operations **NULLs को बराबर** मानते हैं, `=` के उलट।
- Duplicates हटाने के लिए `UNION` को सब कुछ sort या hash करना पड़ता है। **Default के तौर पर `UNION ALL` use करें**, जब तक आपको सच में deduplication न चाहिए। यह ज़्यादा fast है और legitimate repeated rows को चुपचाप नहीं हटाता, जैसे एक जैसी values वाले दो events।

`UNION ALL` का एक typical real use है अलग-अलग tables से बना activity feed:

```sql
SELECT 'applied' AS event, applied_at AS happened_at, candidate_id
FROM applications
UNION ALL
SELECT 'interview', i.scheduled_at, a.candidate_id
FROM interviews i JOIN applications a ON a.id = i.application_id
ORDER BY happened_at;
```

## Classic interview problems

### दूसरी सबसे बड़ी value

([LeetCode 176, Second Highest Salary](https://leetcode.com/problems/second-highest-salary/), salaries की जगह हमारे scores के साथ।)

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

दोनों ties को सही handle करते हैं (दो 91 होने पर भी 88 ही आता है) और कोई दूसरी value न हो तो NULL लौटाते हैं। **Nth** highest के लिए `DENSE_RANK()` use करें ([LeetCode 177](https://leetcode.com/problems/nth-highest-salary/))।

### Duplicates ढूँढना और delete करना

मान लीजिए Ben ने दो बार sign up किया: ids 2 और 6, दोनों `ben@mail.com`।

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

यहाँ NULL emails को कभी duplicate नहीं माना जाता, क्योंकि `NULL = NULL` true नहीं है, इसलिए Chen safe है। Real data में आप `lower(email)` compare करेंगे, और उसके बाद `lower(email)` पर unique index जोड़ेंगे ताकि यह दोबारा न हो।

### Top-N per group

"हर candidate का best interview" चार तरीकों से लिखा जा सकता है। कम से कम दो ज़रूर जानें।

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

दोनों यह लौटाते हैं:

| name | interview_id | ai_score |
|---|---|---|
| Asha | 1000 | 72 |
| Ben | 1002 | 91 |
| Dara | 1003 | `NULL` |

Chen और Eli का कोई interview नहीं है, इसलिए वे result में नहीं हैं। उन्हें NULLs के साथ रखने के लिए `LEFT JOIN LATERAL (...) best ON true` use करें। बाकी दो तरीके हैं Postgres का `DISTINCT ON` ([SQL की बुनियाद](lesson:sql-foundations) में दिखाया गया) और correlated `MAX` subquery (ऊपर दिखाई गई), जो ties भी लौटाती है। Window functions पर अगला पूरा lesson है: [Window functions](lesson:sql-window-functions)।

:::yourwork[इसे अपने काम से जोड़ना]
**Conciselabs में NL-to-SQL:** LLMs "customers who never X" जैसे सवालों के लिए अक्सर `NOT IN (SELECT ...)` लिखते हैं, जो इसी lesson वाला NULL trap है, और अक्सर एक बहुत बड़ी nested query लिख देते हैं जिसे कोई debug नहीं कर सकता। अगर आप कभी उस design पर दोबारा काम करें, तो एक defensible improvement है model से step-by-step CTEs लिखवाना। हर step का नाम होता है और उसे अलग से चलाया जा सकता है, इसलिए जब result गलत हो, तो आप देख सकते हैं कि कौन-सा step टूटा। "आप क्या बदलेंगे?" का यह एक ठोस जवाब है।

**MongoDB:** यही ideas वहाँ अलग नामों से मौजूद हैं। Pipeline के साथ `$lookup` एक correlated subquery है, `$unionWith` `UNION ALL` है, और `$graphLookup` trees के लिए MongoDB का recursive CTE है। अगर interviewer पूछे कि आप अपने MongoDB काम में org chart या category tree कैसे model करेंगे, तो अब आप दोनों दुनियाओं में जवाब दे सकते हैं।
:::

## Practice

- [Second Highest Salary](https://leetcode.com/problems/second-highest-salary/)
- [Customers Who Never Order](https://leetcode.com/problems/customers-who-never-order/) (इसे NOT EXISTS से लिखें, फिर समझाएँ कि NOT IN risky क्यों है)
- [Delete Duplicate Emails](https://leetcode.com/problems/delete-duplicate-emails/)
- [Managers with at Least 5 Direct Reports](https://leetcode.com/problems/managers-with-at-least-5-direct-reports/) (subquery या join + HAVING)
- [Department Top Three Salaries](https://leetcode.com/problems/department-top-three-salaries/) (top-N per group; window functions lesson के बाद इसे फिर से solve करें)

## खुद को जाँचें

:::question[Scalar subquery और table subquery में क्या फ़र्क है?]
Scalar subquery ठीक एक value (एक row, एक column) लौटाती है और जहाँ भी value आ सकती है वहाँ use हो सकती है, जैसे `WHERE ai_score > (SELECT AVG(ai_score) ...)`। अगर वह एक से ज़्यादा row लौटाए तो error आता है, और zero rows पर NULL मिलता है। Table subquery पूरा result set लौटाती है और FROM में derived table के रूप में या EXISTS/IN के साथ use होती है।
:::

:::question[Correlated subquery क्या है, और उसकी performance कैसी होती है?]
यह ऐसी subquery है जो outer query के किसी column को refer करती है, इसलिए logically वह हर outer row के लिए एक बार evaluate होती है, जैसे हर candidate की applications गिनना। Postgres EXISTS/IN वाले forms को semi-joins में बदल देता है, लेकिन SELECT में लिखी correlated scalar subquery आमतौर पर हर row के लिए चलती है, जो index और छोटे data के साथ ठीक है, पर scale पर slow है। तब मैं उसे pre-aggregated CTE के साथ join के रूप में दोबारा लिखता हूँ।
:::

:::question[IN vs EXISTS: क्या फ़र्क है, और "not" के लिए आप कौन-सा use करते हैं?]
Positive case में दोनों एक ही rows लौटाते हैं, और Postgres आमतौर पर दोनों को semi-join के रूप में plan करता है। Negative case में, अगर subquery कोई भी NULL देती है तो NOT IN zero rows लौटाता है, क्योंकि `x <> NULL` unknown है, और Postgres उसे anti-join के रूप में plan नहीं कर पाता। इसलिए "बिना match वाली rows" के लिए मैं हमेशा NOT EXISTS use करता हूँ।
:::

:::question[NOT IN अचानक zero rows क्यों लौटा सकता है?]
`x NOT IN (a, b, NULL)` expand होकर `x <> a AND x <> b AND x <> NULL` बनता है। आखिरी comparison NULL है, इसलिए पूरी condition NULL या FALSE होती है, कभी TRUE नहीं, और WHERE हर row drop कर देता है। यह चुपचाप fail होता है, बिना किसी error के।
:::

:::question[क्या Postgres में CTEs subqueries से slow होते हैं?]
Postgres 12 से नहीं। एक बार refer होने वाला non-recursive CTE inline हो जाता है, इसलिए वह बिल्कुल subquery की तरह plan होता है। एक से ज़्यादा बार refer होने वाला CTE by default materialized होता है (एक बार compute)। आप MATERIALIZED या NOT MATERIALIZED से कोई भी behaviour force कर सकते हैं। Version 12 से पहले हर CTE एक optimization fence था, reputation वहीं से आई है।
:::

:::question[Recursive CTE कैसे काम करता है?]
इसमें एक anchor query होती है जो शुरुआती rows देती है, फिर UNION ALL, फिर एक recursive query जो table को CTE से ही join करती है। Postgres anchor चलाता है, फिर recursive हिस्से को बार-बार चलाता है, हर बार सिर्फ पिछले iteration में बनी rows के against, और नई rows result में जोड़ता जाता है, जब तक कोई iteration कुछ भी न दे। Data में cycles हो सकते हैं, इसलिए मैं depth limit या cycle check जोड़ता हूँ।
:::

:::question[UNION vs UNION ALL?]
दोनों matching columns वाली दो queries की rows को एक के ऊपर एक रखते हैं। UNION duplicate rows हटाता है, जिसके लिए पूरे result पर sort या hash करना पड़ता है। UNION ALL सब कुछ रखता है और सस्ता है। मैं default के तौर पर UNION ALL use करता हूँ और UNION सिर्फ तब जब सच में deduplication चाहिए, क्योंकि UNION legitimate identical rows को भी चुपचाप हटा सकता है।
:::

:::question[दूसरा सबसे बड़ा score कैसे निकालें?]
`SELECT MAX(ai_score) FROM interviews WHERE ai_score < (SELECT MAX(ai_score) FROM interviews)`। यह ties handle करता है और कोई दूसरी value न हो तो NULL लौटाता है। दूसरा तरीका है `SELECT DISTINCT ... ORDER BY ... DESC OFFSET 1 LIMIT 1`, जिसे scalar subquery में wrap किया जाए ताकि empty result NULL बन जाए। Nth highest के लिए मैं DENSE_RANK use करूँगा।
:::

:::question[हर group की top N rows कैसे लौटाएँ?]
Standard जवाब है subquery या CTE में ROW_NUMBER() OVER (PARTITION BY group ORDER BY score DESC), फिर `rn <= N` filter करना; अगर ties सारे शामिल करने हैं तो मैं DENSE_RANK use करूँगा। Postgres में, index हो तो हर group के लिए ORDER BY ... LIMIT N वाली LATERAL subquery भी बढ़िया है, और N = 1 वाला case DISTINCT ON संभाल लेता है।
:::

:::question[Duplicate rows delete करके एक कैसे रखें?]
Business key से duplicates पहचानें, जैसे email, और एक deterministic row रखें, जैसे सबसे छोटी id वाली। Postgres में: `DELETE FROM candidates c USING candidates d WHERE c.email = d.email AND c.id > d.id`। दूसरा तरीका है ROW_NUMBER() OVER (PARTITION BY email ORDER BY id) से rank करना और जहाँ rn > 1 है वे rows delete करना। फिर unique constraint जोड़ें ताकि यह दोबारा न हो।
:::

## बोलकर बताइए

1. NOT IN वाला NULL trap step by step समझाएँ, `5 NOT IN (1, 2, NULL)` को ANDs में expand करके।
2. Recursive org-chart CTE कैसे चलता है, iteration by iteration समझाएँ।
3. "CTE या subquery, कौन ज़्यादा fast है?" का जवाब Postgres 11 और Postgres 12+ दोनों के लिए दें।
