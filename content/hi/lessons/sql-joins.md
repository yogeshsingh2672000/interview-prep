---
title: SQL में Joins
summary: हर join type (inner, left, right, full, cross, self) को असली result rows के साथ समझाएँ और लिखें, LEFT JOIN + WHERE और fan-out वाले traps से बचें, बिना match वाली rows ढूँढें, और "explain joins" का 60 seconds में भरोसे के साथ जवाब दें।
week: 2
order: 2
minutes: 35
tags: [sql, databases, postgres, joins]
source_hash: 46dc11a6b3a5
---

यही वह सवाल है जिसकी वजह से आपका एक असली interview खत्म हो गया था। असल में यह अच्छी खबर है: joins एक छोटा और सीमित topic है। छह join types हैं, तीन traps हैं और एक mental model है। इस lesson के अंत तक आपको हर join कागज़ पर draw करना, exact result rows पहले से बताना, और बिना notes के 60 seconds में समझाना आ जाना चाहिए।

## Mental model: rows के pairs

थोड़ी देर के लिए Venn diagrams भूल जाइए। वे *values के sets* दिखाते हैं और joins का सबसे ज़रूरी काम छिपा देते हैं: **rows के pairs बनाना, जिससे rows multiply हो सकती हैं।** इसकी जगह यह तीन steps वाला model use करें:

1. Left table की हर row को right table की हर row के साथ **pair** करें (cross product)।
2. वे pairs **रखें** जिनमें `ON` condition `TRUE` है।
3. **Outer** joins में, preserved side की वे rows **वापस जोड़ें** जिन्हें कोई partner नहीं मिला, और दूसरी side के columns `NULL` से भर दें।

हर join type बस step 3 के बारे में एक choice है:

| Join | Step 3: कौन-सी unmatched rows वापस आती हैं? |
|---|---|
| `INNER JOIN` | कोई नहीं |
| `LEFT JOIN` | left table की unmatched rows |
| `RIGHT JOIN` | right table की unmatched rows |
| `FULL OUTER JOIN` | दोनों sides की unmatched rows |
| `CROSS JOIN` | step 2 होता ही नहीं: हर pair रखा जाता है |

Database असल में कभी पूरा cross product नहीं बनाता (वह बहुत ज़्यादा slow होगा)। वह smarter algorithms use करता है, जो lesson के आखिर में cover किए गए हैं। लेकिन *result* हमेशा ऐसा ही होता है जैसे उसने cross product बनाया हो।

::video{id="0OQJDd3QqQM" title="SQL JOINS Tutorial for beginners, Part 1 — techTFQ"}

## वह data जिसे हम join करेंगे

वही tables जो [SQL की बुनियाद](lesson:sql-foundations) में थीं। ये वे तीन हैं जिनकी आपको सबसे ज़्यादा ज़रूरत पड़ेगी:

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

**interviews**: 1000 (application 100, 30 min, score 72), 1001 (application 102, 45 min, 88), 1002 (application 102, 40 min, 91), 1003 (application 104, 30 min, score `NULL`)।

Tables आपस में कैसे जुड़ी हैं:

```mermaid
flowchart LR
  C["candidates"] -- "1 to many" --> A["applications"]
  J["jobs"] -- "1 to many" --> A
  A -- "1 to many" --> I["interviews"]
  I -- "1 to many" --> S["skills_scores"]
```

Join करने से पहले इन बातों पर ध्यान दें: **Asha की दो applications हैं। Eli की एक भी नहीं। Job 40 की एक भी नहीं। Application 102 के दो interviews हैं।** इनमें से हर बात नीचे एक खास behaviour पैदा करती है।

## INNER JOIN: सिर्फ matching pairs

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

दो चीज़ें हुईं:
- **Eli गायब हो गया।** उसकी कोई application नहीं है, इसलिए किसी भी pair ने condition satisfy नहीं की।
- **Asha दो बार दिख रही है।** उसका दो applications से match हुआ, इसलिए वह दो pairs में है। One-to-many joins "one" वाली side को repeat करते हैं।

अकेले `JOIN` का मतलब `INNER JOIN` ही है।

## LEFT JOIN: left की हर row रखो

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

वही पाँच pairs, और साथ में Eli, जिसे कोई partner नहीं मिला। उसे रखा गया है और application columns `NULL` से भर दिए गए हैं। `LEFT JOIN` के result में **कम से कम** उतनी rows हमेशा होती हैं जितनी left table में हैं: हर left row एक या ज़्यादा बार आती है।

इससे foundations lesson वाला gap भर जाता है, जहाँ job 40 counts से गायब हो गया था:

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

:::warning[LEFT JOIN के बाद COUNT(*)]
`COUNT(*)` के साथ ML Researcher **1** दिखाता है, 0 नहीं। NULL से भरी row भी आखिर row ही है। Right table का कोई column गिनें (`COUNT(a.id)`), जो NULLs को skip करता है। Interviewers को यह सवाल बहुत पसंद है।
:::

## RIGHT JOIN: LEFT JOIN का mirror image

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

हर job रखा गया है, job 40 भी, जिसकी कोई application नहीं है। `A RIGHT JOIN B` बिल्कुल `B LEFT JOIN A` जैसा है, इसलिए ज़्यादातर लोग tables का order बदलकर हमेशा `LEFT JOIN` ही लिखते हैं, क्योंकि "इस table से शुरू करो, और optionally वो वाली जोड़ दो" को left से right पढ़ना आसान है। RIGHT JOIN के बारे में पता होना चाहिए; इसकी ज़रूरत कम ही पड़ेगी।

## FULL OUTER JOIN: दोनों sides की unmatched rows रखो

Foreign keys लगी हों, तो कोई application बिना candidate के exist नहीं कर सकती, इसलिए candidates और applications से FULL JOIN की असली ताकत नहीं दिखती। इसका असली घर **reconciliation** है: दो ऐसे sources की तुलना करना जिन्हें आपस में match करना चाहिए। यहाँ आपके eval काम से सीधा एक example है: AI grader के per-skill scores बनाम human grader के scores।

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

तीन matched pairs, दो rows जिन्हें सिर्फ AI ने score किया, और एक row जिसे सिर्फ human ने score किया (AI pipeline ने interview 1003 को कभी score ही नहीं किया)। `COALESCE` key उस side से उठाता है जो मौजूद है। `WHERE ai.score IS DISTINCT FROM h.score` जोड़ दें, तो आपको ठीक वही rows मिलेंगी जिन पर ध्यान देना है: disagreements, और दोनों में से किसी भी side पर missing चीज़ें।

इससे **दो columns पर join** भी दिखता है: skill score की पहचान `(interview_id, skill)` दोनों मिलकर करते हैं, इसलिए दोनों का match होना ज़रूरी है।

## CROSS JOIN: हर combination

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

दो jobs × दो skills = चार rows। इसका असली use है हर expected combination का एक **grid** बनाना और फिर उसमें gaps ढूँढना। जैसे, AI grader कौन-सी required skills score करना भूल गया?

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

:::warning[गलती से बना cross join]
`FROM candidates, applications` में अगर `WHERE` condition भूल गए, तो वह cross join है: यहाँ 5 × 5 = 25 rows, और production में 100k × 1M = 100 billion rows। अगर कोई query अचानक बहुत ज़्यादा rows लौटाने लगे या खत्म ही न हो, तो सबसे पहले missing join condition ढूँढें।
:::

## SELF JOIN: table का खुद से join

`SELF JOIN` नाम का कोई keyword नहीं है। आप दो aliases use करके table को खुद से join करते हैं, जैसे वह दो अलग tables हों।

एक ही city के candidates के pairs:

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

`c1.id < c2.id` क्यों? इसके बिना आपको छह rows मिलेंगी: Asha–Asha, Asha–Chen, Chen–Asha, Chen–Chen, Ben–Ben, Eli–Eli। `<` self-pairs और mirror duplicates दोनों हटा देता है। Dara (NULL city) किसी से match नहीं करती, खुद से भी नहीं, क्योंकि `NULL = NULL` true नहीं है।

Classic interview version है: एक ही table में employees और managers।

```sql
-- employees(id, name, manager_id)
SELECT e.name AS employee, m.name AS manager
FROM employees e
LEFT JOIN employees m ON m.id = e.manager_id;
```

यह `LEFT JOIN` है ताकि CEO (जिसका कोई manager नहीं) भी दिखे, NULL manager के साथ।

::video{id="RehbnzKHS28" title="SQL JOINS Tutorial for beginners, Part 2 — techTFQ"}

## Join types का सार

| Join | कौन-सी rows रहती हैं | Left की unmatched rows | Right की unmatched rows | आम इस्तेमाल |
|---|---|---|---|---|
| INNER | matching pairs | drop | drop | "orders के साथ उनका customer" |
| LEFT | matching pairs + सारी left rows | रहती हैं, right side NULL | drop | "हर job और उसका application count, 0 समेत" |
| RIGHT | matching pairs + सारी right rows | drop | रहती हैं, left side NULL | LEFT जैसा ही, बस tables की जगह बदली हुई |
| FULL OUTER | matching pairs + दोनों की सारी rows | रहती हैं | रहती हैं | दो sources को reconcile करना |
| CROSS | हर pair | n/a | n/a | grids, combinations |
| SELF | ऊपर में से कोई भी, एक ही table दो बार | निर्भर करता है | निर्भर करता है | hierarchies, एक ही table के अंदर rows की तुलना |

## Unmatched rows से आने वाले NULLs

Outer join के बाद, right-side column में `NULL` के दो अलग मतलब हो सकते हैं:
1. कोई **matching row नहीं थी** (padding), या
2. Row match हुई, लेकिन **column खुद NULL है**।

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

"बिना interview वाली applications" 101 और 103 हैं। अगर आप `WHERE i.ai_score IS NULL` test करते हैं, तो आपको 104 भी मिलेगा, जिसका interview *हुआ है*, बस अभी score नहीं हुआ। **Right table की primary key या join column test करें** (`WHERE i.id IS NULL`), क्योंकि ये सिर्फ तभी NULL हो सकते हैं जब कोई match न हुआ हो।

## Trap: outer joins में ON vs WHERE

Goal: हर candidate, और अगर हों तो उसकी *interviewing* applications।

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

Ben, Chen और Eli गायब हैं। Logical order follow करें: `LEFT JOIN` ने छह rows बनाईं (Eli NULL padding के साथ), और **उसके बाद** `WHERE` चला। Eli के लिए `NULL = 'interviewing'` NULL है, इसलिए वह drop हो गया। Ben और Chen की matched applications का status कुछ और था, इसलिए वे भी drop हो गए। **Right table पर लगी WHERE condition ने चुपचाप LEFT JOIN को INNER JOIN बना दिया।**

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

`ON` में condition यह सीमित करती है कि **क्या match हो सकता है**। हर candidate फिर भी बचा रहता है। Asha के पास सिर्फ उसकी interviewing application रहती है।

"चालाक" fix `WHERE a.status = 'interviewing' OR a.status IS NULL` भी गलत है: यह Eli को तो रखता है, लेकिन Ben और Chen को फिर भी drop कर देता है, क्योंकि उनकी matched rows का status कुछ और था।

| आपका filter किस पर है... | कहाँ रखें | असर |
|---|---|---|
| preserved (left) table | `WHERE` | left rows हटाता है, जैसा चाहा था |
| optional (right) table, मतलब "सिर्फ इन्हें attach करो" | `ON` | हर left row बचती है; बस कम चीज़ें match होती हैं |
| right table, मतलब "बिना match वाली rows" | `WHERE right.id IS NULL` | एक anti-join (अगला section) |

`INNER JOIN` में condition को `ON` में रखें या `WHERE` में, result एक ही आता है। Readability के लिए join conditions `ON` में और filters `WHERE` में रखें।

:::warning[वही trap, एक join बाद]
`candidates c LEFT JOIN applications a ON ... JOIN interviews i ON i.application_id = a.id`: दूसरे, *inner* join को `a.id` का किसी से match चाहिए, और Eli का `a.id` NULL है, इसलिए वह हट जाता है। एक बार LEFT JOIN chain शुरू कर दी, तो optional tables को छूने वाला हर अगला join भी LEFT JOIN होना चाहिए।
:::

## Anti-join: बिना match वाली rows

"वे candidates जिन्होंने कभी apply नहीं किया" एक anti-join है। इसे लिखने के दो standard तरीके हैं:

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

वे jobs जिनके लिए किसी ने apply नहीं किया:

```sql
SELECT j.id, j.title
FROM jobs j
WHERE NOT EXISTS (SELECT 1 FROM applications a WHERE a.job_id = j.id);
-- 40 | ML Researcher
```

Postgres में दोनों forms आमतौर पर एक ही plan बनाते हैं (एक "Hash Anti Join")। `NOT EXISTS` intent को सबसे साफ़ बताता है। **`NOT IN (subquery)` से बचें**: अगर subquery एक भी NULL लौटाती है, तो यह कोई भी row नहीं लौटाता। पूरी explanation [Subqueries और CTEs](lesson:sql-subqueries-ctes) में है।

## Semi-join: कम से कम एक match वाली rows

"वे candidates जिनका कम से कम एक interview हुआ है।" सीधा-सादा join duplicates लौटाता है:

```sql
SELECT c.name
FROM candidates c
JOIN applications a ON a.candidate_id = c.id
JOIN interviews i   ON i.application_id = a.id
ORDER BY c.name;
-- Asha, Ben, Ben, Dara
```

Ben दो बार आता है क्योंकि उसके दो interviews हैं। आपने हाँ/ना वाला सवाल पूछा था ("क्या कोई match exist करता है?"), तो उसे `EXISTS` से ही पूछें:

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

`EXISTS` हर outer row को ज़्यादा से ज़्यादा एक बार लौटाता है और पहले match पर रुक सकता है। Join के बाद `SELECT DISTINCT` भी duplicates हटा देता है, लेकिन वह extra काम करता है और आपका intent छिपा देता है।

## Fan-out: जब one-to-many joins rows को multiply कर देते हैं

यह वह bug है जो production तक पहुँच जाता है, क्योंकि query ठीक चलती है और numbers भरोसेमंद लगते हैं।

Goal: हर candidate के लिए applications की संख्या और कुल interview minutes। पहले, grouping से **पहले** की joined rows देखें:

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

Ben की इकलौती application अब **दो बार** आ रही है, हर interview के लिए एक बार। अब इसे बिना सोचे aggregate करें:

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

Ben ने एक ही बार apply किया था, लेकिन count 2 बता रहा है। Fix यह है कि **join करने से पहले हर child table को उसके अपने grain पर aggregate करें**:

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

`COUNT(DISTINCT a.id)` से भी count ठीक हो जाएगा, लेकिन sums ठीक नहीं होंगे: `SUM(DISTINCT ...)` बराबर values को एक में समेट देता है (30-30 minutes के दो interviews एक ही बार गिने जाएँगे), जो अपने आप में एक और bug है।

यही problem measures के साथ भी आती है:

```sql
SELECT SUM(i.duration_min) AS total_minutes
FROM interviews i
JOIN skills_scores s ON s.interview_id = i.id;
-- 190
```

सारे interviews मिलाकर सिर्फ 145 minutes चले। Interview 1000 की दो skill rows हैं, इसलिए उसके 30 minutes दो बार गिने गए, और interview 1001 के 45 minutes भी दो बार गिने गए।

:::tip[Grain का rule]
किसी भी join से पहले हर table का **grain** ज़ोर से बोलें: "हर application की एक row", "हर interview की एक row", "हर interview की हर skill की एक row"। Join के बाद result का grain उनमें सबसे *बारीक* grain होता है। किसी measure को सिर्फ उसके अपने grain पर aggregate करें, और children को parent से join करने से पहले pre-aggregate कर लें।
:::

## तीन या ज़्यादा tables join करना

हर `JOIN` अब तक बने working set में एक table और जोड़ता है:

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

Relationship diagram की मदद से chain पर चलें: candidate → application → job, और application → interview। **Inner** joins में लिखा गया order मायने नहीं रखता, और planner उन्हें अपनी मर्ज़ी से reorder करता है। जब आप inner और outer joins mix करते हैं, तब order मायने रखता है, जैसा ऊपर वाली warning में दिखा।

## Multi-column joins, USING और NATURAL

जब join columns का **दोनों sides पर एक ही नाम** हो, तो `USING` एक shorthand है:

```sql
SELECT interview_id, skill, ai.score AS ai_score, h.score AS human_score
FROM skills_scores ai
FULL JOIN human_grades h USING (interview_id, skill)
ORDER BY interview_id, skill;
```

इससे वही छह rows मिलती हैं जो ऊपर वाले FULL JOIN से मिली थीं। `USING` के साथ shared columns output में **एक ही बार** आते हैं, और FULL JOIN में वे अपने आप उस side से भर जाते हैं जिसमें value है, इसलिए `COALESCE` की ज़रूरत नहीं पड़ती। हमारी बाकी tables में `candidates.id` बनाम `applications.candidate_id` है, इसलिए उन्हें `ON` चाहिए।

`NATURAL JOIN` matching नाम वाले *हर* column पर join करता है। इससे बचें: बाद में दोनों tables में `created_at` या `id` column जोड़ दिया, तो join का मतलब चुपचाप बदल जाएगा।

## Database असल में join कैसे execute करता है

आप इसे सीधे control नहीं कर सकते, लेकिन यह आपको `EXPLAIN` output में दिखेगा ([Indexes और query plans](lesson:db-indexes-query-plans)), और "DB दो tables को join कैसे करता है?" एक common follow-up सवाल है।

| Algorithm | कैसे काम करता है | कब अच्छा है | Cost का अंदाज़ा |
|---|---|---|---|
| **Nested loop** | Outer input की हर row के लिए inner input में matching rows ढूँढता है, बेहतर हो कि index के ज़रिए | Outer side छोटी हो और inner join column पर index हो | outer rows × एक lookup की cost |
| **Hash join** | छोटे input की join key पर hash table बनाता है, फिर बड़े input को stream करके उसमें probe करता है | बड़े, unsorted inputs; equality conditions | लगभग n + m; memory चाहिए (`work_mem`) |
| **Merge join** | दोनों inputs को join key पर sort करता है (या index से पहले से sorted पढ़ता है) और दोनों पर कदम से कदम मिलाकर चलता है | दोनों inputs पहले से sorted हों, या बहुत बड़े हों | presorted हों तो n + m, वरना ऊपर से sorting की cost |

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

Hash और merge joins सिर्फ **equality** conditions के लिए काम करते हैं। `i2.scheduled_at > i1.scheduled_at` जैसी condition सिर्फ nested loop से चल सकती है। Planner algorithm table statistics के आधार पर चुनता है। जब उसके row estimates बहुत गलत होते हैं (मान लीजिए उसे 1 row की उम्मीद है और मिलती हैं 50,000), तो वह nested loop चुन सकता है जहाँ hash join कहीं ज़्यादा तेज़ होता। इसीलिए slow plan में सबसे पहले "estimated vs actual rows" check किया जाता है।

::video{id="YIdIaPopfpk" title="Hash Joins, Sort-Merge Joins, Nested Loop Join Algorithms — CMU Database Group"}

## 60 seconds वाला जवाब

:::interview[SQL joins समझाइए]
"Join दो tables की rows को combine करता है, उन rows के pairs बनाकर जो किसी condition को satisfy करती हैं, आमतौर पर foreign key का primary key से match होना। INNER JOIN सिर्फ matching pairs रखता है। मेरे interview-platform schema में candidates को applications से join करने पर वे candidates drop हो जाते हैं जिन्होंने कभी apply नहीं किया, और दो applications वाला candidate दो बार आता है, क्योंकि one-to-many joins 'one' वाली side को repeat करते हैं। LEFT JOIN left table की हर row रखता है, और जहाँ match नहीं है वहाँ right side को NULLs से भर देता है। हर job को उसके application count के साथ, zero समेत, मैं ऐसे ही list करूँगा, और COUNT(*) की जगह right side का कोई column गिनूँगा। RIGHT JOIN उसका mirror image है, इसलिए मैं आमतौर पर बस tables की जगह बदल देता हूँ। FULL OUTER दोनों sides की unmatched rows रखता है, जो reconciliation के लिए बढ़िया है, जैसे AI scores को human grades से मिलाना। CROSS JOIN हर combination देता है, और self join एक table को खुद से join करता है, जैसे employee को manager से। दो traps पर मैं नज़र रखता हूँ: right table पर WHERE filter LEFT JOIN को inner join बना देता है, इसलिए वह condition ON में होनी चाहिए; और one-to-many tables join करने से rows multiply होती हैं, इसलिए मैं join से पहले children को pre-aggregate करता हूँ। 'बिना match वाली rows' के लिए मैं NOT EXISTS या LEFT JOIN ... WHERE right.id IS NULL use करता हूँ।"
:::

इसे बोलने की practice तब तक करें जब तक यह 70 seconds से कम में न हो जाए। फिर तीनों sample tables draw करने और interviewer को LEFT JOIN का result row by row समझाने की practice करें।

:::yourwork[आपके अपने काम में यह कहाँ दिखता है]
**Conciselabs NL-to-SQL:** आपके NL-to-SQL काम में LLM की दो सबसे खतरनाक गलतियाँ ठीक ऊपर वाले traps हैं: `LEFT JOIN` के बाद `WHERE` में right-table filter, और fan-out से double counting। दोनों बिना errors के चलती हैं और भरोसेमंद numbers लौटाती हैं, इसलिए "SQL execute हो गई" इस बात का सबूत नहीं है कि वह सही है। जब आपसे पूछा जाए कि आप generated SQL को validate कैसे करेंगे, तब यह एक मज़बूत और ईमानदार point है: known result sets वाले golden questions, जिनके results को row by row compare किया जाए।

**Tern evals:** ऊपर वाला AI-vs-human FULL JOIN, SQL में वही काम है जो एक eval करता है: model judgments और human labels को एक ही key पर line up करो, फिर agreement measure करो और दोनों में से किसी भी side पर missing items ढूँढो। अगर आप अपने 58% → 93% accuracy वाले काम को "matched pairs, disagreements और unscored items" के रूप में समझा सकते हैं, तो आप दिखा रहे हैं कि आप दोनों चीज़ें समझते हैं।
:::

## Practice

ये सब LeetCode के SQL 50 में हैं। इन्हें Postgres में लिखें, फिर join type और उसकी वजह ज़ोर से बोलें:
- [Combine Two Tables](https://leetcode.com/problems/combine-two-tables/) (LEFT JOIN)
- [Replace Employee ID With The Unique Identifier](https://leetcode.com/problems/replace-employee-id-with-the-unique-identifier/) (LEFT JOIN)
- [Customer Who Visited but Did Not Make Any Transactions](https://leetcode.com/problems/customer-who-visited-but-did-not-make-any-transactions/) (anti-join + GROUP BY)
- [Rising Temperature](https://leetcode.com/problems/rising-temperature/) (dates पर self join)
- [Students and Examinations](https://leetcode.com/problems/students-and-examinations/) (CROSS JOIN + LEFT JOIN, grid pattern)
- [Employees Earning More Than Their Managers](https://leetcode.com/problems/employees-earning-more-than-their-managers/) (self join)

## खुद को जाँचें

:::question[INNER JOIN और LEFT JOIN में क्या फ़र्क है?]
INNER JOIN सिर्फ rows के वे pairs लौटाता है जिनमें join condition match करती है, इसलिए बिना partner वाली rows गायब हो जाती हैं। LEFT JOIN ये सारे pairs लौटाता है, और साथ में left table की हर वह row भी जिसे कोई partner नहीं मिला, जिसके right-side columns NULL होते हैं। Example: candidates LEFT JOIN applications में Eli रहता है, जिसने कभी apply नहीं किया, NULL application columns के साथ; inner join उसे drop कर देता है।
:::

:::question[FULL OUTER JOIN कब use करेंगे? एक असली example दीजिए।]
जब आपको दोनों sides की unmatched rows चाहिए, जिसका ज़्यादातर मतलब है reconciliation: दो ऐसे sources की तुलना करना जिन्हें आपस में match करना चाहिए। जैसे, AI skill scores को human grades से (interview_id, skill) पर join करने से matched pairs, सिर्फ AI के score किए items और सिर्फ human के score किए items दिखते हैं। `WHERE ai.score IS DISTINCT FROM h.score` जोड़ने पर हर disagreement या gap की list मिल जाती है।
:::

:::question[Right table पर WHERE condition LEFT JOIN को क्यों तोड़ देती है, और इसे कैसे ठीक करें?]
WHERE join के बाद चलता है। Unmatched rows के right-side columns में NULL होता है, और `a.status = 'interviewing'` जैसी condition उनके लिए NULL evaluate होती है, इसलिए वे drop हो जाती हैं। Result inner join जैसा ही हो जाता है। Condition को ON clause में ले जाएँ, ताकि वह यह सीमित करे कि क्या match हो सकता है, और हर left row फिर भी बची रहे।
:::

:::question[वे candidates कैसे ढूँढें जिन्होंने कभी apply नहीं किया? दो तरीके बताइए।]
Anti-join से। या तो `LEFT JOIN applications a ON a.candidate_id = c.id WHERE a.id IS NULL`, या `WHERE NOT EXISTS (SELECT 1 FROM applications a WHERE a.candidate_id = c.id)`। Postgres आमतौर पर दोनों को hash anti join के रूप में plan करता है। मैं subquery के साथ NOT IN से बचता हूँ, क्योंकि subquery में एक भी NULL हो तो वह कुछ भी नहीं लौटाता।
:::

:::question[Semi-join क्या है, और इसके लिए JOIN की जगह EXISTS क्यों use करें?]
Semi-join एक table की वे rows लौटाता है जिनका दूसरी table में कम से कम एक match है, और उन्हें repeat नहीं करता। Regular join हर match के लिए एक row लौटाता है, इसलिए Ben अपने दो interviews की वजह से दो बार आता है। EXISTS हाँ/ना वाले सवाल का सीधा जवाब देता है, हर row एक बार लौटाता है, और पहले match पर रुक सकता है। Join के बाद DISTINCT भी काम करता है, लेकिन वह extra काम करता है और intent छिपा देता है।
:::

:::question[Fan-out क्या है, और इससे double counting कैसे होती है?]
जब आप किसी parent को ऐसी child table से join करते हैं जिसमें हर parent की कई rows हैं, तो हर parent row हर child के लिए एक बार repeat होती है। फिर parent-level values का कोई भी count या sum multiply हो जाता है: Ben की एक application दो गिनी गई, क्योंकि उसके दो interviews हैं। Fix यह है कि पहले child table को उसके अपने grain पर aggregate करें (CTE या subquery में), फिर उस result को join करें, या सिर्फ counts के लिए COUNT(DISTINCT) use करें।
:::

:::question[LEFT JOIN के बाद बिना applications वाले job के लिए COUNT(*) 1 क्यों लौटाता है?]
LEFT JOIN उस job के लिए फिर भी एक row बनाता है, जिसके application columns में NULLs होते हैं, और COUNT(*) rows गिनता है, उनमें कुछ भी हो। COUNT(a.id) सिर्फ non-NULL values गिनता है, इसलिए वह सही-सही 0 लौटाता है।
:::

:::question[Self join क्या है? एक example दीजिए।]
दो aliases use करके किसी table को खुद से join करना, ताकि आप एक ही table के अंदर rows की तुलना कर सकें। Examples: हर व्यक्ति का manager दिखाने के लिए employees को employees से `m.id = e.manager_id` पर join करना (LEFT JOIN के रूप में, ताकि CEO बना रहे), या duplicates के बिना pairs list करने के लिए candidates को candidates से same city और `c1.id < c2.id` पर join करना।
:::

:::question[Nested loop, hash join और merge join क्या हैं?]
ये तीन physical join algorithms हैं। Nested loop हर outer row के लिए matches ढूँढता है, और यह तब सबसे अच्छा है जब outer side छोटी हो और inner side पर index हो। Hash join छोटे input पर hash table बनाता है और बड़े input से उसमें probe करता है, जो equality conditions वाले बड़े unsorted inputs के लिए सबसे अच्छा है। Merge join key पर sorted दो inputs पर साथ-साथ चलता है। Planner row estimates के आधार पर चुनता है, इसीलिए खराब statistics की वजह से गलत join choices हो सकती हैं।
:::

:::question[USING और ON में क्या फ़र्क है, और NATURAL JOIN से क्यों बचें?]
ON कोई भी condition ले सकता है। USING (col) तब का shorthand है जब दोनों tables में join columns का नाम बिल्कुल एक जैसा हो, और वह उस column को output में एक बार देता है; FULL JOIN में वह उस side से भरा जाता है जो मौजूद है। NATURAL JOIN अपने आप हर same-named column पर join करता है, इसलिए दोनों tables में created_at जैसा column जोड़ने से join चुपचाप बदल जाता है। इसीलिए मैं इससे बचता हूँ।
:::

## बोलकर बताइए

1. 60 seconds वाला "explain joins" जवाब दें, फिर candidates और applications tables draw करें और LEFT JOIN के result को row by row समझाएँ।
2. "interviewing applications" वाले example से LEFT JOIN + WHERE trap समझाएँ, और यह भी कि `OR a.status IS NULL` से यह ठीक क्यों नहीं होता।
3. Ben के दो interviews से fan-out समझाएँ, और grain rule एक sentence में बोलें।
