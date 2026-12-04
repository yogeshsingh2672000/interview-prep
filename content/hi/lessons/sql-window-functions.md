---
title: SQL में Window Functions
summary: OVER, PARTITION BY, ORDER BY और frames की मदद से rows को collapse किए बिना rankings, running totals, moving averages, पिछली/अगली values और top-N per group निकालें, और ठीक-ठीक जानें कि ROW_NUMBER, RANK और DENSE_RANK में क्या फ़र्क है।
week: 3
order: 1
minutes: 30
tags: [sql, databases, postgres, window-functions]
source_hash: f8f9b480de66
---

Window functions सबसे common "medium/hard" SQL interview topic हैं, और असली analytics काम में ये self joins के कई पन्नों की जगह ले लेते हैं। Idea simple है: **related rows के एक set पर कुछ compute करो, लेकिन हर row रखो।** `GROUP BY` हर group को एक row में समेट देता है। Window function इसकी जगह group-level answer को हर row के साथ जोड़ देता है।

## इस lesson का data

Interviews के एक और हफ़्ते के बाद, platform पर एक flattened view है, `interview_results`, जो candidates, applications, jobs और interviews को join करता है। Farah, Gita और Hugo नए candidates हैं, और Dara के interview को अब score मिल गया है।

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

जानबूझकर रखे गए ties पर ध्यान दें: AI Engineer में दो 91 और Data Analyst में दो 78। Ranking functions का फ़र्क ठीक ties पर ही दिखता है।

::video{id="Ww71knvhQ-s" title="SQL Window Function: RANK, DENSE RANK, LEAD/LAG — techTFQ"}

## Window vs GROUP BY

`GROUP BY` से हर job का average score निकालें, तो दो rows मिलती हैं:

```sql
SELECT job, ROUND(AVG(ai_score), 2) AS job_avg
FROM interview_results
GROUP BY job;
```

| job | job_avg |
|---|---|
| AI Engineer | 84.75 |
| Data Analyst | 73.33 |

Window function के रूप में वही average सातों rows रखता है, इसलिए आप हर candidate को उसके job के average से compare कर सकते हैं:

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

Window function के बिना यह करने के लिए grouped subquery से वापस join करना पड़ता।

## OVER की बनावट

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

- **PARTITION BY**: `GROUP BY` जैसा, लेकिन collapse किए बिना। इसे छोड़ दें, तो पूरा result एक ही partition होता है।
- **ORDER BY** (`OVER` के अंदर): rankings, `LAG`/`LEAD` और running totals के लिए ज़रूरी है। इसका query के final `ORDER BY` से कोई लेना-देना नहीं है।
- **Frame**: aggregate-style functions (`SUM`, `AVG`, `FIRST_VALUE`...) के लिए, partition की कौन-सी rows current row के लिए गिनी जाएँगी।

### Logical order में windows कहाँ आते हैं

Window functions **SELECT** step में compute होते हैं: `WHERE`, `GROUP BY` और `HAVING` के बाद, और `DISTINCT`, `ORDER BY` और `LIMIT` से पहले। इसके दो नतीजे हैं:

1. आप `WHERE` में window function use **नहीं** कर सकते। उस पर filter करना हो, तो उसे subquery या CTE में compute करें, फिर बाहर filter करें। (Snowflake, BigQuery और DuckDB जैसे कुछ warehouses में इसके लिए `QUALIFY` clause है; Postgres में नहीं है।)
2. आप aggregates के ऊपर window function **लगा सकते** हैं, क्योंकि grouping पहले ही हो चुकी होती है:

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

`SUM(COUNT(*)) OVER ()` को ऐसे पढ़ें: "हर group के counts को सारे groups में जोड़ो"। खाली parentheses वाले `OVER ()` का मतलब है एक ऐसी window जिसमें हर row है।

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

| Function | Ties को क्या मिलता है | Tie के बाद | इसे ऐसे समझें |
|---|---|---|---|
| `ROW_NUMBER()` | अलग-अलग numbers (order arbitrary!) | चलता रहता है 1, 2, 3, 4 | एक unique position |
| `RANK()` | एक ही number | **skip करता है**: 1, 1, 3 | sports ranking ("joint first, फिर third") |
| `DENSE_RANK()` | एक ही number | **कोई gap नहीं**: 1, 1, 2 | "दूसरा सबसे अच्छा distinct score" |

`WINDOW w AS (...)` clause एक window को नाम देता है, ताकि कई functions उसे reuse कर सकें।

:::warning[Ties के साथ ROW_NUMBER nondeterministic है]
Ben और Farah दोनों का score 91 है, इसलिए `row_num = 1` किसे मिलेगा यह arbitrary है और हर run में बदल सकता है। अगर आप "वही एक" top row चुनने के लिए `ROW_NUMBER()` use करते हैं, तो एक **tiebreaker** जोड़ें जो order को unique बना दे: `ORDER BY ai_score DESC, day` (पहले हुआ interview जीतेगा), या आखिर में कोई unique id लगा दें।
:::

## Top-N per group

सबसे ज़्यादा पूछा जाने वाला window सवाल। हर job के top 2 candidates:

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

आप कौन-सा function चुनते हैं, उससे answer बदल जाता है, इसलिए सवाल के शब्दों के हिसाब से चुनें:

| सवाल कहता है... | Use करें | "top 2" के लिए AI Engineer का result |
|---|---|---|
| "हर group में ठीक N rows" | `ROW_NUMBER() <= 2` | Ben, Farah |
| "top N positions के अंदर आने वाला हर कोई" | `RANK() <= 2` | Ben, Farah (Dara rank 3 पर है) |
| "top N distinct scores में से किसी एक वाला हर कोई" | `DENSE_RANK() <= 2` | Ben, Farah, Dara |

Interview में **बताएँ कि आप कौन-सा interpretation चुन रहे हैं और क्यों।** अक्सर यही test किया जा रहा होता है ([LeetCode 185, Department Top Three Salaries](https://leetcode.com/problems/department-top-three-salaries/), `DENSE_RANK` चाहता है)।

## Frames: running totals और moving averages

रोज़ के application counts:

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

पहली दो moving-average rows में तीन से कम दिनों का average है, क्योंकि उनसे पहले अभी पर्याप्त rows नहीं हैं।

### Frame syntax

```sql
{ ROWS | RANGE | GROUPS } BETWEEN <start> AND <end>
-- start/end: UNBOUNDED PRECEDING | n PRECEDING | CURRENT ROW | n FOLLOWING | UNBOUNDED FOLLOWING
```

| Mode | "2 PRECEDING" का मतलब | किसके लिए use करें |
|---|---|---|
| `ROWS` | पहले की 2 physical rows | पिछली N rows पर moving averages |
| `RANGE` | वे rows जिनकी ORDER BY value current value से 2 के अंदर है (dates और intervals के साथ भी काम करता है) | "last 7 days" जैसी time-based windows |
| `GROUPS` | पहले के 2 peer groups (tied rows के sets) | कम ही ज़रूरत पड़ती है |

**Default frame** वह हिस्सा है जिसे interviewers टटोलते हैं:
- Window में `ORDER BY` हो तो: `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`। यह एक running total है जिसमें **सारे peers शामिल होते हैं**, यानी वे rows जिनकी `ORDER BY` value एक जैसी है।
- `ORDER BY` न हो तो: पूरा partition।

"Peers शामिल होते हैं" क्यों मायने रखता है? मान लीजिए दो interviews एक ही दिन हुए:

| day | minutes | `SUM OVER (ORDER BY day)` default RANGE | `ROWS UNBOUNDED PRECEDING` |
|---|---|---|---|
| 2026-11-08 | 30 | 30 | 30 |
| 2026-11-09 | 40 | **115** | 70 |
| 2026-11-09 | 45 | **115** | 115 |
| 2026-11-15 | 30 | 145 | 145 |

Default `RANGE` के साथ 11-09 की दोनों rows peers हैं, इसलिए दोनों को total *एक-दूसरे को मिलाकर* दिखता है। `ROWS` के साथ running total एक-एक row करके बढ़ता है, लेकिन tie के *अंदर* order arbitrary है, इसलिए 70 की जगह 75 भी आ सकता है। सच्चे row-by-row running total के लिए `ROWS` **और** `ORDER BY` में एक unique tiebreaker, दोनों use करें।

असली "last 7 days" window के लिए interval के साथ `RANGE` use करें। यह बिना data वाले दिनों को सही handle करता है, जबकि `ROWS 6 PRECEDING` का मतलब है "पिछली 7 rows", जो दिन missing हों तो कई हफ़्तों तक फैल सकती हैं:

```sql
SUM(apps) OVER (ORDER BY day RANGE BETWEEN INTERVAL '6 days' PRECEDING AND CURRENT ROW)
```

::video{id="zAmJPdZu8Rg" title="SQL Window Function: Frame Clause, CUME_DIST — techTFQ"}

## LAG और LEAD: पिछली और अगली rows

`LAG(col, n, default)` window order में current row से n rows **पहले** वाली value पढ़ता है। `LEAD` **बाद** वाली पढ़ता है।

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

`PARTITION BY` के साथ यह हर group के अंदर compare करता है। यह रहा original `interviews` table पर, एक ही application के लगातार interviews के बीच score में सुधार:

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

[SQL joins](lesson:sql-joins) में इसी सवाल के लिए self join लगा था, और उसने सिर्फ अगला नहीं, बल्कि बाद के *सारे* interviews लौटाए थे। `LAG` बिना किसी join के ठीक पिछली row देता है।

## FIRST_VALUE, LAST_VALUE और frame वाला trap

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

Default frame के साथ `LAST_VALUE` **current row** लौटाता है, क्योंकि default frame *current row पर ही खत्म होता है*। Partition की असली आखिरी row देखने के लिए frame को `UNBOUNDED FOLLOWING` तक बढ़ाएँ। (`NTH_VALUE` के साथ भी यही issue है।)

## NTILE, PERCENT_RANK, CUME_DIST

`NTILE(n)` ordered rows को n लगभग बराबर buckets में बाँटता है, जो quartiles और deciles के लिए काम का है:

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

सात rows को 3 buckets में बाँटने पर sizes 3, 2, 2 आते हैं (बची हुई row शुरुआती buckets में जाती है)। `NTILE` value के हिसाब से नहीं, row count के हिसाब से बाँटता है, इसलिए tied scores अलग-अलग buckets में जा सकते हैं।

`PERCENT_RANK()` = (rank − 1) / (rows − 1), 0 से 1 तक। `CUME_DIST()` = उन rows का fraction जिनकी value current value से ≤ है। दोनों इस सवाल का जवाब देते हैं कि "यह candidate किस percentile में है?"

## ROW_NUMBER से dedupe

Webhook providers **at least once** deliver करते हैं, इसलिए आपकी interview pipeline को एक ही event दो बार मिलेगा। मान लीजिए `webhook_events` ऐसा दिखता है:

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

यह pattern ("business key से partition करो, कौन-सी copy रखनी है उसके हिसाब से order करो, rn > 1 delete करो") किसी भी dedupe के लिए काम करता है। फिर वजह ठीक करें: `UNIQUE (event_id)` जोड़ें और `ON CONFLICT DO NOTHING` के साथ insert करें, ताकि duplicates दोबारा न आ सकें (देखें [Transactions और isolation](lesson:db-transactions-isolation))।

## Gaps and islands: streaks ढूँढना

एक classic hard pattern: लगातार दिनों के runs ढूँढना। मान लीजिए interview calendar में इन दिनों interviews हुए:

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

Trick यह है: एक streak के अंदर date और row number दोनों हर step पर 1 से बढ़ते हैं, इसलिए **date minus row number constant रहता है**। जब gap आता है, तो date row number से ज़्यादा उछलती है और difference बदल जाता है।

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

(`::int` cast ज़रूरी है क्योंकि `ROW_NUMBER()` `bigint` लौटाता है, और Postgres में `date - integer` defined है।) दूसरा तरीका है `LAG` से flag करना कि नई streak कहाँ शुरू होती है (`day - LAG(day) > 1`), फिर उन flags का running `SUM` लेकर islands को number करना। यह version events को sessionize करने के लिए भी काम करता है, जैसे "30 minutes की inactivity के बाद नया session शुरू होता है"।

## Performance notes

- Window को अपनी rows **PARTITION BY + ORDER BY के हिसाब से sorted** चाहिए। बड़ी tables पर अक्सर plan का सबसे महँगा हिस्सा यही sort होता है। उसी order से match करने वाला index (जैसे `(job_id, ai_score DESC)`) sort को हटा सकता है।
- एक ही definition वाली कई windows एक ही sort share करती हैं, इसलिए इसे साफ़ दिखाने के लिए `WINDOW` clause use करें।
- जल्दी filter करना (`WHERE` में, window से पहले) sort को छोटा कर देता है। Window के result पर filter outer query में ही करना होगा।

:::interview[आप GROUP BY की जगह window function कब use करते हैं?]
"GROUP BY हर group को एक row में समेट देता है, इसलिए मैं इसे तब use करता हूँ जब मुझे हर group की एक row चाहिए, जैसे हर job का average score। Window function related rows के group पर compute करता है लेकिन हर row रखता है, इसलिए मैं इसे तब use करता हूँ जब मुझे row-level detail के साथ group context भी चाहिए: हर candidate का score job average के बगल में, rankings, running totals, या LAG से पिछले interview का score। Typical example है top-N per group: CTE में job से partitioned और score से ordered ROW_NUMBER, फिर बाहर `rn <= N` filter, क्योंकि window functions WHERE के बाद evaluate होते हैं और वहाँ उन पर सीधे filter नहीं हो सकता।"
:::

:::yourwork[अपने काम में आप इन्हें कहाँ use करेंगे]
Tern में eval runs एक natural time series हैं: एक ही eval set, जिसे एक के बाद एक prompt versions ने score किया। `LAG(accuracy) OVER (ORDER BY run_at)` हर run का पिछले run से बदलाव देता है, जो "हम 58% से 93% पर पहुँचे, और हर बदलाव का इसमें यह योगदान रहा" का SQL version है। `DENSE_RANK` से हर job के लिए candidates की ranking करना, और `ROW_NUMBER` से at-least-once webhooks (LiveKit या ElevenLabs जैसे providers से) को dedupe करना, दोनों एक interview platform के लिए realistic हैं। इन्हें तभी claim करें जब आपने सच में किया हो। वरना इन्हें "मैं इसे ऐसे करूँगा" के रूप में बताएँ।
:::

## Practice

- [Rank Scores](https://leetcode.com/problems/rank-scores/) (DENSE_RANK)
- [Department Top Three Salaries](https://leetcode.com/problems/department-top-three-salaries/) (top-N per group)
- [Consecutive Numbers](https://leetcode.com/problems/consecutive-numbers/) (LAG/LEAD या gaps and islands)
- [Last Person to Fit in the Bus](https://leetcode.com/problems/last-person-to-fit-in-the-bus/) (running total)
- [Restaurant Growth](https://leetcode.com/problems/restaurant-growth/) (7-day moving window)

## खुद को जाँचें

:::question[Window function और GROUP BY में क्या फ़र्क है?]
GROUP BY हर group को एक output row में समेट देता है। Window function related rows के एक set (window) पर value compute करता है, लेकिन हर input row के लिए एक value लौटाता है, इसलिए कोई row नहीं खोती। इससे आप row-level data और group-level results को साथ-साथ रख सकते हैं, जैसे हर score के बगल में उसके job का average।
:::

:::question[Scores 91, 91, 85 हों, तो ROW_NUMBER, RANK और DENSE_RANK क्या लौटाते हैं?]
ROW_NUMBER 1, 2, 3 देता है, और कौन-से 91 को 1 मिलेगा यह arbitrary है, जब तक आप tiebreaker न जोड़ें। RANK 1, 1, 3 देता है, यानी ties एक rank share करते हैं और अगली rank skip हो जाती है। DENSE_RANK 1, 1, 2 देता है: ties एक rank share करते हैं, बिना gap के।
:::

:::question[हर group के top 3 कैसे निकालें, और window function पर WHERE में filter क्यों नहीं कर सकते?]
CTE या subquery में ROW_NUMBER (या DENSE_RANK, अगर ties सारे शामिल करने हैं) OVER (PARTITION BY group ORDER BY score DESC) compute करें, फिर outer query में `rn <= 3` filter करें। WHERE में filter नहीं कर सकते, क्योंकि window functions SELECT step में evaluate होते हैं, जब WHERE पहले ही चल चुका होता है। Postgres में QUALIFY clause नहीं है।
:::

:::question[Default window frame क्या है, और यह क्यों मायने रखता है?]
Window में ORDER BY हो, तो default RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW है, जिसमें सारे peers (ORDER BY value पर tied rows) शामिल होते हैं। इसलिए running total tied rows को एक ही total देता है, और LAST_VALUE partition की आखिरी row की जगह current row लौटाता है। ORDER BY न हो, तो frame पूरा partition होता है।
:::

:::question[ROWS और RANGE frames में क्या फ़र्क है?]
ROWS physical rows गिनता है: "2 PRECEDING" मतलब पहले की दो rows। RANGE ORDER BY value पर काम करता है: वे rows जिनकी value offset के अंदर आती है, और सारे ties को peers माना जाता है। "पिछली N rows" वाले moving averages के लिए मैं ROWS use करता हूँ, और last 7 days जैसी सच्ची time windows के लिए interval के साथ RANGE, जो तब भी सही रहती हैं जब कुछ दिनों की कोई row न हो।
:::

:::question[LAG और LEAD किसलिए use होते हैं?]
ये self join के बिना window order में पिछली या अगली row से value पढ़ते हैं, जैसे day-over-day change, किसी candidate के लगातार interviews के बीच score में सुधार, या sessionization के लिए पिछले event से बीता time। LAG(col, n, default) से आप offset चुन सकते हैं और किनारों पर आने वाले NULL को replace कर सकते हैं।
:::

:::question[LAST_VALUE अक्सर current row क्यों लौटाता है?]
क्योंकि default frame current row (और उसके peers) पर खत्म होता है, इसलिए "frame की आखिरी value" खुद current row होती है। पूरे partition की आखिरी row पाने के लिए ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING specify करें, या उल्टे sort order के साथ FIRST_VALUE use करें।
:::

:::question[Window function से duplicate rows कैसे हटाएँ?]
Duplicate को define करने वाले columns से partition करें, कौन-सी copy रखनी है उसके हिसाब से order करें, और ROW_NUMBER से उन्हें number करें। फिर rn > 1 वाली हर row delete करें (या filter out करें)। उसके बाद unique constraint जोड़ें ताकि duplicates वापस न आ सकें। Webhooks के लिए इसका मतलब है unique event_id के साथ ON CONFLICT DO NOTHING।
:::

:::question[लगातार दिनों की streaks कैसे ढूँढेंगे?]
Gaps and islands: day के हिसाब से ordered ROW_NUMBER से distinct days को number करें और उस number को date से घटाएँ। एक लगातार streak के अंदर result constant रहता है, इसलिए उससे group करने पर हर streak की एक row मिलती है, जिसमें MIN और MAX day ही start और end हैं। दूसरा तरीका है LAG से नई streaks को flag करना और उन flags का running SUM लेना।
:::

## बोलकर बताइए

1. Ben और Farah के tied 91s से ROW_NUMBER vs RANK vs DENSE_RANK समझाएँ, फिर बताएँ कि "हर job के top 2 candidates" के लिए आप कौन-सा use करेंगे और क्यों।
2. Default frame और LAST_VALUE trap एक minute से कम में समझाएँ।
3. Date minus row number वाली table से gaps-and-islands trick समझाएँ।
