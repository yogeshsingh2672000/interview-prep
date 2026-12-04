---
title: SQL की बुनियाद
summary: Single-table queries भरोसे के साथ लिखें (filtering, sorting, aggregating, grouping, NULL logic, CASE और dates) और समझा सकें कि कोई query असल में किस logical order में चलती है।
week: 2
order: 1
minutes: 28
tags: [sql, databases, postgres]
source_hash: f02ca182682f
---

हर SQL interview question, चाहे "explain joins" हो या "हर job का top scorer निकालो", इसी lesson के टुकड़ों से बनता है। इनमें से कोई भी हिस्सा कमज़ोर है, तो मुश्किल सवाल बिखर जाते हैं। आपने पहले भी SQL लिखी है, इसलिए यह lesson आपको यह नहीं सिखाएगा कि `SELECT` का मतलब क्या है। इसका focus उन हिस्सों पर है जिनमें लोग pressure में गलती करते हैं: query किस order में चलती है, `NULL`, `GROUP BY` और `HAVING`, और dates।

सारे examples **PostgreSQL** में हैं और एक ही running schema पर चलते हैं: वही AI interview platform जिसे आप अच्छी तरह जानते हैं। यही tables हर SQL lesson में वापस आएँगी, इसलिए इनका shape एक बार अच्छे से समझ लें।

::video{id="zsjvFFKOm3c" title="SQL Explained in 100 Seconds — Fireship"}

## Running example: एक AI interview platform

```text
candidates     (id, name, email, city, created_at)
jobs           (id, title, team)
applications   (id, candidate_id, job_id, status, applied_at)
interviews     (id, application_id, scheduled_at, duration_min, ai_score)
skills_scores  (interview_id, skill, score)
```

एक candidate jobs के लिए apply करता है (एक **application** एक candidate को एक job से जोड़ती है)। एक application के कई **interviews** हो सकते हैं, और हर interview को AI grader से हर skill के लिए अलग **scores** मिलते हैं।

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

**applications** (`applied_at` एक `timestamptz` है; यहाँ times छिपा दिए गए हैं)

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

जानबूझकर छोड़े गए gaps पर ध्यान दें: Chen का email नहीं है, Dara की city नहीं है, interview 1003 को अभी score नहीं मिला, Eli ने कभी apply नहीं किया, और job 40 के लिए किसी ने apply नहीं किया। Real data ऐसा ही दिखता है, और queries ठीक इन्हीं gaps पर गलत होती हैं।

## बुनियादी ढाँचा: SELECT, FROM, WHERE, ORDER BY, LIMIT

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

सबसे हाल के तीन sign-ups:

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

`LIMIT 3 OFFSET 3` अगला page देगा (Ben, फिर Asha)। यहाँ एक rule बहुत ज़रूरी है: **`ORDER BY` के बिना rows का order guaranteed नहीं होता।** `ORDER BY` के बिना `LIMIT` "कोई भी" rows लौटा देता है, जो हर run में अलग हो सकती हैं। Tables sets होती हैं, lists नहीं।

## Query किस logical order में चलती है

आप `SELECT` सबसे पहले *लिखते* हैं, लेकिन database उसे लगभग सबसे आखिर में *evaluate* करता है। SQL में यह सबसे काम की बात है, क्योंकि इससे आपको दिखने वाले आधे error messages समझ में आ जाते हैं।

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

1. **FROM / JOIN** rows का working set बनाता है।
2. **WHERE** एक-एक row को filter करता है।
3. **GROUP BY** rows को groups में समेट देता है।
4. **HAVING** पूरे के पूरे groups को filter करता है।
5. **SELECT** output columns compute करता है और aliases बनाता है (window functions भी यहीं चलते हैं)।
6. **DISTINCT** duplicate output rows हटाता है।
7. **ORDER BY** sort करता है।
8. **LIMIT / OFFSET** result को छोटा करता है।

यह *logical* order है: यही तय करता है कि query का मतलब क्या है। Planner physically काम किसी और order में कर सकता है (जैसे sorting से बचने के लिए index use करना), लेकिन result ऐसा ही होना चाहिए जैसे उसने यही steps follow किए हों।

### यह क्यों ज़रूरी है: aliases और aggregates

```sql
SELECT id, duration_min / 60.0 AS hours
FROM interviews
WHERE hours > 0.6;
-- ERROR:  column "hours" does not exist
```

`WHERE` step 2 पर चलता है। Alias `hours` step 5 पर बनता है, इसलिए उस वक्त वह exist ही नहीं करता। Expression दोबारा लिखें (`WHERE duration_min / 60.0 > 0.6`) या query को subquery या CTE में wrap करें। `ORDER BY hours` *चलता* है, क्योंकि `ORDER BY` `SELECT` के बाद चलता है।

इसी logic से समझ आता है कि `WHERE COUNT(*) > 1` "aggregate functions are not allowed in WHERE" error के साथ क्यों fail होता है: step 2 पर groups होते ही नहीं। इसी काम के लिए `HAVING` है।

:::note[Postgres की खास सुविधाएँ]
Postgres extension के तौर पर `GROUP BY` में output alias या column position (`GROUP BY 1`) use करने देता है। `HAVING` alias use नहीं कर सकता। दूसरे databases में इन पर भरोसा न करें।
:::

:::interview[मैं WHERE में SELECT alias क्यों use नहीं कर सकता?]
"क्योंकि SQL का एक logical processing order होता है, जो लिखे गए order से अलग है: पहले FROM और joins, फिर WHERE, GROUP BY, HAVING, फिर SELECT, फिर ORDER BY और LIMIT। Alias SELECT step में बनता है, इसलिए जब WHERE चलता है तब वह exist नहीं करता। ORDER BY, SELECT के बाद चलता है, इसलिए वहाँ alias काम करता है। इसी order से यह भी समझ आता है कि मैं aggregates को WHERE की जगह HAVING से filter क्यों करता हूँ: WHERE चलने के बाद ही groups बनते हैं।"
:::

## Filtering: operators, IN, BETWEEN और LIKE

### AND की precedence OR से ज़्यादा है

इरादा: Pune या Berlin के वे candidates जिन्होंने 2 November के बाद sign up किया।

```sql
SELECT name FROM candidates
WHERE city = 'Pune' OR city = 'Berlin' AND created_at > '2026-11-02';
```

| name |
|---|
| Asha |
| Ben |
| Chen |

Asha ने 1 November को sign up किया था, फिर भी वह result में है। Database ने इसे `city = 'Pune' OR (city = 'Berlin' AND created_at > ...)` की तरह पढ़ा। Parentheses लगाएँ, या उससे भी बेहतर, `IN` use करें:

```sql
SELECT name FROM candidates
WHERE city IN ('Pune', 'Berlin') AND created_at > '2026-11-02';
```

| name |
|---|
| Ben |
| Chen |

### IN और BETWEEN

```sql
SELECT id, status FROM applications
WHERE status IN ('interviewing', 'hired');
-- 100 interviewing, 102 hired, 104 interviewing

SELECT id, ai_score FROM interviews
WHERE ai_score BETWEEN 72 AND 88;
-- 1000 (72), 1001 (88): BETWEEN includes both ends
```

### LIKE और ILIKE

`%` किसी भी लंबाई के characters से match करता है (zero characters से भी)। `_` ठीक एक character से match करता है। Postgres में `LIKE` case-sensitive है। `ILIKE` उसका case-insensitive version है (सिर्फ Postgres में)।

```sql
SELECT name FROM candidates WHERE name LIKE 'A%';    -- Asha
SELECT name FROM candidates WHERE name LIKE 'a%';    -- no rows (case-sensitive)
SELECT name FROM candidates WHERE name ILIKE 'a%';   -- Asha
SELECT name FROM candidates WHERE name LIKE '_e%';   -- Ben (second letter is e)
```

जो pattern `%` से *शुरू* होता है (`email LIKE '%@gmail.com'`), वह normal index use नहीं कर सकता। यह [Indexes और query plans](lesson:db-indexes-query-plans) में cover किया गया है।

## NULL: तीसरी truth value

`NULL` का मतलब है "unknown" या "missing"। यह zero या empty string नहीं है, और यह किसी भी चीज़ के बराबर नहीं है, **दूसरे NULL के भी नहीं**। `NULL` के साथ कोई भी comparison `NULL` (unknown) देता है, `TRUE` या `FALSE` नहीं। इसे **three-valued logic** कहते हैं:

| Expression | नतीजा |
|---|---|
| `NULL = NULL` | `NULL` |
| `NULL <> 5` | `NULL` |
| `TRUE AND NULL` | `NULL` |
| `FALSE AND NULL` | `FALSE` |
| `TRUE OR NULL` | `TRUE` |
| `FALSE OR NULL` | `NULL` |
| `NOT NULL` | `NULL` |

`WHERE` किसी row को तभी रखता है जब condition `TRUE` हो। `FALSE` और `NULL` दोनों वाली rows drop हो जाती हैं। SQL का सबसे common silent bug यहीं से आता है:

```sql
SELECT name FROM candidates WHERE city = NULL;     -- 0 rows, always
SELECT name FROM candidates WHERE city IS NULL;    -- Dara

SELECT name FROM candidates WHERE city <> 'Pune';  -- Ben, Eli
```

आखिरी query में Dara नहीं है। उसकी city `NULL` है, इसलिए `NULL <> 'Pune'` का result `NULL` है, और row drop हो जाती है। अगर "Pune में नहीं" में unknown cities भी आनी चाहिए:

```sql
SELECT name FROM candidates WHERE city IS DISTINCT FROM 'Pune';
-- Ben, Dara, Eli
```

`IS DISTINCT FROM` एक NULL-safe `<>` है: यह दो NULLs को बराबर मानता है, और NULL बनाम किसी value को अलग मानता है।

:::warning[NULL के traps जिन्हें interviewers टटोलते हैं]
- `= NULL` कभी match नहीं करता; `IS NULL` / `IS NOT NULL` use करें।
- `<>` और `NOT IN` चुपचाप NULL rows drop कर देते हैं (और अगर list में एक भी NULL हो, तो `NOT IN` कुछ भी नहीं लौटाता; देखें [Subqueries और CTEs](lesson:sql-subqueries-ctes))।
- NULL के साथ arithmetic का result NULL होता है: `NULL + 5` `NULL` है, और `'a' || NULL` भी `NULL` है (`concat()` use करें, जो NULLs को skip कर देता है)।
- `ORDER BY ... DESC` में Postgres by default NULLs को **सबसे पहले** रखता है।
:::

NULLs को handle करने के लिए दो functions हैं:

```sql
-- COALESCE returns the first non-NULL argument
SELECT name, COALESCE(city, 'Unknown') AS city FROM candidates;
-- Dara -> Unknown

-- NULLIF(a, b) returns NULL when a = b: the standard divide-by-zero guard
SELECT total_minutes / NULLIF(interview_count, 0) ...
```

NULLs-first वाला default "top scores" queries में नुकसान करता है:

```sql
SELECT id, ai_score FROM interviews ORDER BY ai_score DESC;
-- 1003 NULL, 1002 91, 1001 88, 1000 72   <- the unscored interview is "top"

SELECT id, ai_score FROM interviews ORDER BY ai_score DESC NULLS LAST;
-- 1002 91, 1001 88, 1000 72, 1003 NULL
```

## Aggregates

Aggregate functions कई rows को एक value में बदल देते हैं: `COUNT`, `SUM`, `AVG`, `MIN`, `MAX` (साथ में `string_agg`, `array_agg`, `bool_and` वगैरह)। **`COUNT(*)` को छोड़कर ये सब NULLs को ignore करते हैं।**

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

- `COUNT(*)` rows गिनता है, उनमें कुछ भी हो।
- `COUNT(col)` वे rows गिनता है जिनमें `col` NULL नहीं है।
- `COUNT(DISTINCT col)` अलग-अलग non-NULL values गिनता है (Pune, Berlin, London)।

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

`AVG` ने 251 को 4 से नहीं, 3 से divide किया, क्योंकि उसने unscored interview को skip कर दिया। आमतौर पर आप यही चाहते हैं: unscored interview का मतलब zero नहीं है। `COALESCE(ai_score, 0)` *मतलब* बदल देता है, यानी "इसे fail गिनो"। तय करें कि आपका मतलब क्या है; यह गलती से न हो।

दो और traps:

```sql
-- Aggregates over zero rows: COUNT gives 0, the others give NULL
SELECT COUNT(*), SUM(duration_min) FROM interviews WHERE application_id = 999;
-- 0 | NULL      -> use COALESCE(SUM(...), 0) if you need a number

-- Integer division truncates
SELECT 7 / 2;          -- 3
SELECT 7 / 2.0;        -- 3.5000000000000000
```

Naive तरीके से निकाला गया hire rate zero आता है:

```sql
SELECT COUNT(*) FILTER (WHERE status = 'hired') / COUNT(*) AS wrong,
       ROUND((COUNT(*) FILTER (WHERE status = 'hired'))::numeric / COUNT(*), 2) AS hire_rate
FROM applications;
```

| wrong | hire_rate |
|---|---|
| 0 | 0.20 |

`COUNT` `bigint` लौटाता है, और `bigint / bigint` integer division है, इसलिए 1 / 5 = 0। किसी एक side को `numeric` में cast करें।

## GROUP BY और HAVING

`GROUP BY` एक जैसी value वाली rows को buckets में डालता है, और हर bucket **एक output row** बन जाता है। Grouping के बाद `SELECT` में सिर्फ grouped columns या aggregates हो सकते हैं, क्योंकि सिर्फ उन्हीं की हर bucket में एक value होती है।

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

Job 40 नहीं दिखता, क्योंकि उसके पास group करने के लिए कोई row ही नहीं है। "ML Researcher: 0" पाने के लिए `jobs` से `LEFT JOIN` चाहिए, जो [SQL joins](lesson:sql-joins) में cover किया गया है।

Classic error:

```sql
SELECT job_id, status, COUNT(*) FROM applications GROUP BY job_id;
-- ERROR:  column "applications.status" must appear in the GROUP BY clause
--         or be used in an aggregate function
```

Job 10 के bucket में "interviewing", "hired" और "interviewing" हैं, तो अकेली output row कौन-सा `status` दिखाए? SQL अंदाज़ा लगाने से मना कर देता है। या तो उस column से भी group करें, या उसे aggregate करें (`string_agg(status, ', ')`)। बस एक exception है: अगर आप किसी table की **primary key** से group करते हैं, तो Postgres आपको उस table के बाकी columns select करने देता है, क्योंकि वे key से तय होते हैं (`GROUP BY c.id` के बाद आप `SELECT c.name` कर सकते हैं)।

दो columns से group करने पर हर combination का एक bucket बनता है:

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

### WHERE rows को filter करता है, HAVING groups को

```sql
SELECT candidate_id, COUNT(*) AS apps
FROM applications
GROUP BY candidate_id
HAVING COUNT(*) > 1;
```

| candidate_id | apps |
|---|---|
| 1 | 2 |

अब एक row filter जोड़ें:

```sql
SELECT candidate_id, COUNT(*) AS apps
FROM applications
WHERE status <> 'rejected'
GROUP BY candidate_id
HAVING COUNT(*) > 1;
-- (0 rows)
```

`WHERE` ने grouping से *पहले* ही Asha की rejected application हटा दी, इसलिए जब `HAVING` चला, तब उसके group में सिर्फ एक row बची थी। Operations का order answer बदल देता है।

Rule of thumb: अगर condition individual rows के बारे में है, तो उसे `WHERE` में रखें। यह ज़्यादा clear और सस्ता है, क्योंकि grouping step तक कम rows पहुँचती हैं। `HAVING` सिर्फ aggregates वाली conditions के लिए use करें।

हर group के लिए कई aggregates:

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

जिस group में इकलौती value NULL है, उस पर `MAX` NULL लौटाता है।

## DISTINCT और DISTINCT ON

```sql
SELECT DISTINCT city FROM candidates ORDER BY city;
-- Berlin, London, Pune, NULL
```

`DISTINCT` NULLs को बराबर मानता है (एक NULL row), और यह **पूरी output row** पर लागू होता है: `SELECT DISTINCT job_id, status` अलग-अलग *pairs* लौटाता है।

Postgres में `DISTINCT ON (expr)` भी है, जो `ORDER BY` के हिसाब से हर group की पहली row रखता है। "हर Y का latest X" निकालने का यह आसान तरीका है:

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

`ORDER BY` की शुरुआत `DISTINCT ON` वाले expression से ही होनी चाहिए। Portable version `ROW_NUMBER()` use करता है ([Window functions](lesson:sql-window-functions))।

:::warning[DISTINCT को band-aid की तरह लगाना]
अगर किसी join ने duplicate rows बना दीं और आपने उन्हें `DISTINCT` से "fix" कर दिया, तो शायद आपके पास fan-out bug है, और उस result पर कोई भी `SUM` या `COUNT` गलत होगा। इसे छिपाने की जगह पता करें कि rows multiply क्यों हुईं। [SQL joins](lesson:sql-joins) में fan-out वाला section देखें।
:::

## CASE: query के अंदर if/else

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

`CASE` branches को ऊपर से नीचे check करता है, और पहला `TRUE` जीतता है। Interview 1003 के लिए `NULL >= 85` NULL है (true नहीं), इसलिए evaluation आगे बढ़कर `IS NULL` तक पहुँचता है। `ELSE` न हो, तो unmatched rows को NULL मिलता है। Short form `CASE status WHEN 'hired' THEN ...` `=` से compare करता है, इसलिए `WHEN NULL` कभी match नहीं करता।

### Conditional aggregation (एक ही pass में pivot)

कई categories को साथ-साथ गिनें:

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

`FILTER (WHERE ...)` Postgres का साफ़-सुथरा तरीका है। `SUM(CASE ...)` हर database में चलता है। Analytics interviews में दोनों बार-बार आते हैं।

::video{id="p3qvj9hO_Bo" title="Learn SQL In 60 Minutes — Web Dev Simplified"}

## Dates और times: बुनियादी बातें

Postgres के types जो आप use करेंगे:

| Type | क्या रखता है | किसके लिए use करें |
|---|---|---|
| `date` | एक calendar day | birthdays, "day" buckets |
| `timestamp` | date + time, **time zone नहीं** | बहुत कम; यह ambiguous है |
| `timestamptz` | एक absolute instant (UTC में stored, session time zone में दिखता है) | लगभग हर event time |
| `interval` | एक duration | "7 days", "30 minutes" |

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

`date_trunc` से week के हिसाब से bucketing (Postgres में weeks Monday से शुरू होते हैं):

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

### Timestamp range का trap

```sql
-- Looks right, but misses almost all of 4 November
WHERE applied_at BETWEEN '2026-11-02' AND '2026-11-04'

-- Correct: a half-open range
WHERE applied_at >= '2026-11-02' AND applied_at < '2026-11-05'
```

`timestamptz` column पर `'2026-11-04'` का मतलब है 4 November की *शुरुआत* वाली आधी रात। उस दिन 15:30 बजे आई application बाहर रह जाती है। Applications 101 और 102 चुपचाप गायब हो जाती हैं। Time ranges के लिए हमेशा `>= start AND < next_day` use करें। इससे query index-friendly भी रहती है, जबकि `WHERE applied_at::date = '2026-11-04'` column को एक function में wrap कर देता है (देखें [Indexes और query plans](lesson:db-indexes-query-plans))।

:::yourwork[Conciselabs में आपका NL-to-SQL काम]
LLM-generated SQL ठीक उन्हीं जगहों पर fail होती है जो इस lesson में हैं: `IS NULL` की जगह `= NULL`, `<>` का चुपचाप NULL rows drop कर देना, rates में integer division, timestamps पर `BETWEEN`, और "top N" queries में `NULLS LAST` का न होना। इनमें से कोई भी error नहीं देता। ये सही दिखने वाले, लेकिन गलत numbers लौटाते हैं। Conciselabs में आपके NL-to-SQL काम पर अगर पूछा जाए कि "आपको कैसे पता था कि SQL सही है?", तो एक अच्छा जवाब है: generated queries को known answers वाले एक छोटे fixture database पर चलाना, ताकि test इन गलतियों को पकड़ ले, न कि सिर्फ यह check करना कि SQL parse हो रही है। यही mapping MongoDB में भी काम आती है: `$group` से पहले `$match` मतलब `WHERE`, और `$group` के बाद `$match` मतलब `HAVING`।
:::

:::interview[WHERE vs HAVING]
"WHERE grouping से पहले individual rows को filter करता है। HAVING aggregation के बाद groups को filter करता है, इसलिए वह COUNT(*) > 1 जैसे aggregates use कर सकता है। मान लीजिए मुझे एक से ज़्यादा active application वाले candidates चाहिए: मैं WHERE में rejected applications हटाता हूँ, candidate से group करता हूँ, और HAVING COUNT(*) > 1 वाले groups रखता हूँ। Single rows से जुड़ी हर condition मैं WHERE में रखता हूँ, क्योंकि यह ज़्यादा clear है और grouping step तक कम data पहुँचता है।"
:::

## Practice

इन्हें बिना किसी मदद के, Postgres mode में करें:
- [Big Countries](https://leetcode.com/problems/big-countries/) (OR के साथ filtering)
- [Find Customer Referee](https://leetcode.com/problems/find-customer-referee/) (ठीक यही NULL `<>` trap)
- [Not Boring Movies](https://leetcode.com/problems/not-boring-movies/) (filter + sort)
- [Classes More Than 5 Students](https://leetcode.com/problems/classes-more-than-5-students/) (GROUP BY + HAVING)
- [Queries Quality and Percentage](https://leetcode.com/problems/queries-quality-and-percentage/) (conditional aggregation, rounding)

## खुद को जाँचें

:::question[SELECT query किस logical order में evaluate होती है?]
FROM (joins समेत), फिर WHERE, GROUP BY, HAVING, SELECT, DISTINCT, ORDER BY, और आखिर में LIMIT/OFFSET। इससे बहुत कुछ समझ आता है: SELECT में बने aliases WHERE में use नहीं हो सकते, लेकिन ORDER BY में हो सकते हैं, और aggregates WHERE में नहीं आ सकते, क्योंकि तब तक groups बने ही नहीं होते। Planner physically काम का order बदल सकता है, लेकिन result इसी logical order से match होना चाहिए।
:::

:::question[WHERE और HAVING में क्या फ़र्क है?]
WHERE grouping से पहले rows filter करता है और aggregates use नहीं कर सकता। HAVING aggregation के बाद groups filter करता है और आमतौर पर aggregates use करता है, जैसे `HAVING COUNT(*) > 1`। Row conditions WHERE में ही होनी चाहिए, क्योंकि यह ज़्यादा clear और सस्ता है। Placement से results बदलते हैं: WHERE में rejected applications हटाने से HAVING को दिखने वाले counts बदल जाते हैं।
:::

:::question[COUNT(*) vs COUNT(column) vs COUNT(DISTINCT column)?]
COUNT(*) rows गिनता है, उनमें कुछ भी हो। COUNT(column) वे rows गिनता है जिनमें वह column NULL नहीं है। COUNT(DISTINCT column) अलग-अलग non-NULL values गिनता है। हमारी candidates table पर ये 5, 4 (emails) और 3 (distinct cities) हैं।
:::

:::question["city Pune नहीं है" वाला filter उन candidates को क्यों छोड़ देता है जिनकी city NULL है?]
NULL के साथ किसी भी चीज़ का comparison NULL (unknown) देता है, और WHERE सिर्फ वही rows रखता है जहाँ condition TRUE हो। इसलिए `NULL <> 'Pune'` row को drop कर देता है। अगर unknown cities भी शामिल करनी हैं, तो `city IS DISTINCT FROM 'Pune'` use करें या `OR city IS NULL` जोड़ें।
:::

:::question[AVG NULLs के साथ कैसा बर्ताव करता है, और यह कब problem बनता है?]
AVG, SUM, MIN और MAX की तरह, NULLs को ignore करता है, इसलिए यह सिर्फ known values का average निकालता है: हमारे interviews के लिए 251/3 = 83.7। अगर NULL का मतलब "अभी score नहीं हुआ" है, तो यह सही है। अगर NULL को zero गिनना है, तो यह आपको COALESCE(col, 0) से साफ़-साफ़ बताना होगा, जिससे 62.75 आता है। Problem तब है जब इनमें से कोई भी चीज़ गलती से हो जाए।
:::

:::question["column must appear in the GROUP BY clause or be used in an aggregate function" का क्या मतलब है?]
Grouping के बाद हर output row एक पूरे group को represent करती है, इसलिए हर selected column की हर group में एक ही value होनी चाहिए। Non-grouped column की group में कई values हो सकती हैं, और SQL उनमें से एक नहीं चुनेगा। इसे ठीक करने के लिए column को GROUP BY में जोड़ें या उसे किसी aggregate में wrap करें। जब आप किसी table की primary key से group करते हैं, तो Postgres उस table के बाकी columns allow करता है।
:::

:::question[Timestamp column पर BETWEEN खतरनाक क्यों है?]
'2026-11-04' जैसा date literal उस दिन की शुरुआत वाली आधी रात बन जाता है, इसलिए `BETWEEN '2026-11-02' AND '2026-11-04'` 4 तारीख को 00:00 के बाद का सब कुछ छोड़ देता है। Half-open range use करें, `>= '2026-11-02' AND < '2026-11-05'`। यह सही भी है और column पर बना index भी use कर सकता है।
:::

:::question[Postgres में hire rate जैसा percentage सही तरीके से कैसे निकालें?]
COUNT bigint लौटाता है, इसलिए दो counts को divide करने पर integer division होता है और 1/5 के लिए 0 आता है। किसी एक side को numeric में cast करें, जैसे `(COUNT(*) FILTER (WHERE status = 'hired'))::numeric / COUNT(*)`, फिर ROUND करें। Division by zero से बचने के लिए NULLIF(denominator, 0) use करें।
:::

:::question[एक ही query में कई categories कैसे गिनें?]
Conditional aggregation use करें: Postgres में `COUNT(*) FILTER (WHERE status = 'hired')`, या portable `SUM(CASE WHEN status = 'hired' THEN 1 ELSE 0 END)`, और जिस dimension के हिसाब से चाहिए उससे group करें, जैसे job_id। यह data पर एक ही pass करता है और categories को columns में pivot कर देता है।
:::

## बोलकर बताइए

1. Logical query processing order को 60 seconds में समझाएँ, और example के तौर पर alias-in-WHERE वाला error लें।
2. Three-valued logic और NULL के दो traps समझाएँ, Dara (NULL city) और interview 1003 (NULL score) का use करके।
3. समझाएँ कि `WHERE status <> 'rejected'` के साथ `HAVING COUNT(*) > 1` ने zero rows क्यों लौटाईं।
