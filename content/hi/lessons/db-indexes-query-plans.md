---
title: Indexes और Query Plans
summary: समझाइए कि B-tree index कैसे full scan को कुछ page reads में बदल देता है, composite, covering, partial और expression indexes design कीजिए, जानिए कि index कब use नहीं होगा, EXPLAIN ANALYZE का output पढ़िए, और "यह query slow है, आप क्या करेंगे?" का जवाब step by step दीजिए, N+1 और pagination समेत।
week: 3
order: 2
minutes: 35
tags: [sql, databases, postgres, performance, indexes]
source_hash: 05edae70347f
---

"यह query slow है, आप क्या करेंगे?" backend interviews में सबसे common सवालों में से एक है, और आपके resume में PostgreSQL optimisation लिखा है, तो यह सवाल आपसे *ज़रूर* पूछा जाएगा। अच्छा जवाब एक शांत procedure होता है: measure करो, plan पढ़ो, सबसे महंगा step ढूँढो, cause ठीक करो, फिर से measure करो। यह lesson आपको वह theory देता है जिस पर हर step टिका है।

## Index क्या होता है

Postgres में एक table **heap** के रूप में store होती है: rows 8 KB के pages में बिना किसी खास order के पड़ी रहती हैं। बिना किसी मदद के `WHERE candidate_id = 4242` ढूँढने के लिए Postgres **हर page** पढ़ता है और हर row check करता है। इसे **sequential scan** कहते हैं, और इसकी cost table के साथ linearly बढ़ती है, O(n)।

**Index** एक अलग data structure है जो एक या ज़्यादा columns की copy **sorted order में** रखता है, और साथ में एक pointer कि heap में हर row कहाँ है। यह किताब के पीछे वाले index जैसा है: हर page पढ़ने की बजाय आप सीधे "joins, page 212" पर पहुँच जाते हैं।

Postgres का default index **B-tree** (balanced tree) है:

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

- हर page में **सैकड़ों keys** होती हैं, इसलिए tree बहुत चौड़ा और बहुत कम गहरा होता है। हर page में लगभग 300 keys हों, तो 3 levels 2.7 करोड़ rows cover कर लेते हैं और 4 levels 8 अरब।
- एक lookup root → internal → leaf तक चलता है, बस गिने-चुने page reads, फिर pointer follow करके heap row तक पहुँचता है। यह **O(log n)** है, और practically मतलब "10 लाख pages की जगह 3–4 pages"।
- Leaf pages **order में linked** होते हैं, इसलिए `BETWEEN 500 AND 650` जैसी range में start एक बार ढूँढा जाता है और फिर बगल में चलते जाते हैं। इसी वजह से B-trees `=`, `<`, `>`, `BETWEEN`, `IN`, `IS NULL`, prefix `LIKE 'abc%'` और `ORDER BY` को serve करते हैं।
- Rows insert और delete होने पर भी tree balanced रहता है, इसलिए हर lookup की cost लगभग एक जैसी रहती है।

```sql
CREATE INDEX idx_applications_candidate_id ON applications (candidate_id);
```

:::warning[Postgres आपके लिए foreign keys को index नहीं करता]
`PRIMARY KEY` और `UNIQUE` constraints अपने आप indexes बना देते हैं। **Foreign key columns नहीं बनाते।** `applications.candidate_id REFERENCES candidates(id)` पर तब तक कोई index नहीं होता जब तक आप खुद न बनाएँ, इसलिए उस पर joins और `candidates` से आने वाला `ON DELETE CASCADE`, दोनों `applications` को scan करते हैं। Slow schema में FK columns को index करना अक्सर पहला fix होता है।
:::

::video{id="-qNSXK7s7_w" title="Database Indexing Explained (with PostgreSQL) — Hussein Nasser"}

## Composite indexes और leftmost-prefix rule

एक index कई columns cover कर सकता है। Entries पहले column से sort होती हैं, फिर पहला column बराबर होने पर दूसरे से, और इसी तरह आगे, बिल्कुल वैसे जैसे phone book (last name, first name) से sorted होती है।

```sql
CREATE INDEX idx_apps_job_status_applied
  ON applications (job_id, status, applied_at);
```

Phone book में आप हर "Sharma" को जल्दी ढूँढ सकते हैं, और हर "Sharma, Rahul" को भी जल्दी। लेकिन हर "Rahul" को जल्दी नहीं ढूँढ सकते, क्योंकि Rahul नाम के लोग सारे last names में बिखरे हुए हैं। यही **leftmost-prefix rule** है: index उन queries की मदद करता है जो उसके columns के **leading prefix** पर condition लगाती हैं।

| Query | Index का अच्छा use होता है? | क्यों |
|---|---|---|
| `WHERE job_id = 10` | हाँ | सबसे बायाँ (leftmost) column |
| `WHERE job_id = 10 AND status = 'interviewing'` | हाँ | दो columns का prefix |
| `WHERE job_id = 10 AND status = 'interviewing' ORDER BY applied_at DESC LIMIT 20` | हाँ, ideal | पहले दो पर equality, और rows तीसरे column से पहले ही sorted निकलती हैं, तो कोई sort step नहीं |
| `WHERE job_id = 10 AND applied_at > '2026-11-01'` | आंशिक रूप से | `job_id` पर seek करता है, फिर सारे statuses में `applied_at` check करना पड़ता है |
| `WHERE status = 'interviewing'` | आमतौर पर नहीं | leftmost column नहीं है |
| `WHERE applied_at > now() - interval '7 days'` | नहीं | अकेला तीसरा column |

**Column order का rule of thumb:** पहले वे columns जिनकी `=` से comparison होती है, फिर वह column जिस पर आप range लगाते हैं या sort करते हैं। Equality columns में से, जो column आपकी queries में हमेशा मौजूद रहता है उसे पहले रखिए।

:::note[नए Postgres में skip scan]
Postgres 18 में B-tree **skip scan** आया है: अगर leading column में कम distinct values हैं, तो Postgres हर distinct value के लिए effectively एक छोटा seek चला सकता है, इसलिए `WHERE status = 'interviewing'` ऊपर वाले index को शायद फिर भी use कर ले। यह एक काम का fallback है। फिर भी अपने indexes ऐसे design कीजिए जैसे यह feature मौजूद ही नहीं है।
:::

## Covering indexes और Index Only Scans

आमतौर पर index lookup दो steps में होता है: index में entry ढूँढो, फिर heap से row fetch करो। अगर **query को चाहिए हर column index में ही है**, तो Postgres heap को पूरी तरह skip कर सकता है। इसे **Index Only Scan** कहते हैं।

```sql
CREATE INDEX idx_interviews_app_incl
  ON interviews (application_id) INCLUDE (ai_score);

SELECT application_id, ai_score
FROM interviews
WHERE application_id = 102;      -- Index Only Scan
```

`INCLUDE` columns को leaf entries में जोड़ता है, लेकिन उन्हें sort key का हिस्सा **नहीं** बनाता। वे पढ़ने के लिए हैं, उन पर search करने के लिए नहीं। Postgres की एक detail: MVCC की वजह से (देखिए [Transactions और isolation](lesson:db-transactions-isolation)), Postgres को confirm करना पड़ता है कि हर row आपके transaction को visible है। वह heap को सिर्फ उन pages के लिए skip कर सकता है जो **visibility map** में "all visible" marked हैं, और यह map VACUUM maintain करता है। `EXPLAIN ANALYZE` में `Heap Fetches: 0` का मतलब है कि यह पूरी तरह काम कर गया।

## Partial और expression indexes

**Partial index**: सिर्फ उन rows को index कीजिए जिन्हें आप query करते हैं।

```sql
-- Recruiters constantly query active pipelines; rejected and hired rows are most of the table
CREATE INDEX idx_apps_interviewing
  ON applications (job_id, applied_at)
  WHERE status = 'interviewing';
```

यह छोटा होता है और maintain करना सस्ता होता है, और यह तब use होता है जब query का `WHERE` clause index की condition को imply करता है (`WHERE status = 'interviewing' AND job_id = 10`)। एक **unique** partial index business rules enforce करता है:

```sql
-- At most one open application per candidate per job; closed ones don't count
CREATE UNIQUE INDEX uniq_open_application
  ON applications (candidate_id, job_id)
  WHERE status IN ('applied', 'interviewing');
```

**Expression index**: किसी expression के result को index कीजिए।

```sql
CREATE INDEX idx_candidates_email_lower ON candidates (lower(email));

SELECT * FROM candidates WHERE lower(email) = lower('Asha@Mail.com');   -- uses it
SELECT * FROM candidates WHERE email = 'asha@mail.com';                 -- does not
```

Query को index वाला **वही expression** use करना होगा।

## दूसरे index types: GIN और बाकी

B-trees हर row की एक sortable value को index करते हैं। कुछ columns में हर row में *कई* searchable चीज़ें होती हैं: एक JSON document, किसी transcript के शब्द, किसी array के elements। **GIN** (Generalized Inverted Index) हर element को उन rows से map करता है जिनमें वह मौजूद है, बिल्कुल किसी search engine के inverted index की तरह।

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

(`jsonb_path_ops` छोटा और तेज़ है, लेकिन सिर्फ containment `@>` और jsonpath operators support करता है। Default `jsonb_ops` key-exists operators जैसे `?` भी support करता है।)

| Index type | किसके लिए अच्छा है |
|---|---|
| B-tree (default) | equality, ranges, sorting, prefix LIKE: लगभग सब कुछ |
| Hash | सिर्फ equality; B-tree से बेहतर शायद ही कभी होता है |
| GIN | JSONB containment, full-text search, arrays, trigram substring search |
| GiST | geometric data, ranges, exclusion constraints (overlapping bookings नहीं) |
| BRIN | बहुत बड़ी append-only tables जहाँ values insert order follow करती हैं (time के हिसाब से event logs); बहुत छोटा index |
| HNSW / IVFFlat (pgvector) | embeddings पर approximate nearest-neighbour search; देखिए [Data modeling, NoSQL और pgvector](lesson:db-modeling-nosql) |

## Index कब use नहीं होता

Interviewers को यह list बहुत पसंद है। हर case का fix पता होना चाहिए।

1. **Indexed column पर function या cast।** Index `applied_at` store करता है, `applied_at::date` नहीं।

   ```sql
   WHERE applied_at::date = '2026-11-04'                              -- can't use index on applied_at
   WHERE applied_at >= '2026-11-04' AND applied_at < '2026-11-05'     -- can ("sargable")
   ```
   दूसरा fix है ठीक उसी expression पर expression index बनाना।

2. **Leading wildcard।** `email LIKE '%@gmail.com'` में कोई known prefix नहीं है जिस पर seek किया जा सके। Trigram GIN index use कीजिए, या domain को उसके अपने column में store कीजिए। (Prefix `LIKE 'asha%'` B-tree use कर सकता है जब index C collation या `text_pattern_ops` use करता हो।)

3. **Low selectivity।** अगर `status = 'applied'` 60% rows से match करता है, तो हर row के लिए index और heap के बीच कूदना (random I/O) table को sequentially पढ़ने से धीमा है। Planner सही तरीके से Seq Scan चुनता है। Indexes का फायदा तब होता है जब query rows का **छोटा हिस्सा** fetch करती है।

4. **Type mismatch।** `bigint` column को `numeric` value से compare करने पर (`WHERE id = 42.0`) Postgres *column* को numeric में cast करता है, इसलिए bigint index use नहीं हो पाता। जो ORMs और drivers parameters गलत type के साथ भेजते हैं, उनसे भी यही होता है। MySQL में इसका मशहूर version है string column को number से compare करना।

5. **अलग-अलग columns पर OR।** `WHERE candidate_id = 1 OR job_id = 10` के लिए *हर* column पर index चाहिए, जिन्हें Postgres **BitmapOr** से combine कर सकता है। वरना वह Seq Scan पर वापस चला जाता है। दो indexed queries के `UNION` के रूप में rewrite करना एक और option है।

6. **Composite index जिसका leading column use नहीं हुआ** (ऊपर वाला leftmost-prefix rule)।

7. **पुरानी (stale) statistics।** Planner row counts का अंदाज़ा `ANALYZE` से इकट्ठा की गई statistics से लगाता है (autovacuum इसे चलाता है)। Bulk load के बाद ये estimates बुरी तरह गलत हो सकते हैं और गलत choices की वजह बनते हैं। `ANALYZE table_name` चलाइए।

8. **बहुत छोटी tables।** 50 rows की table एक page में आ जाती है, और Seq Scan ही सबसे तेज़ plan है। 10 rows वाले dev database में Seq Scan दिखना आपको कुछ नहीं बताता।

9. **Negation।** `<>` और `NOT IN` आमतौर पर table के ज़्यादातर हिस्से से match करते हैं, इसलिए index use करने का कोई मतलब नहीं।

:::warning[हर column को index क्यों न करें?]
हर index एक extra structure है जिसे **हर INSERT, हर DELETE, और हर उस UPDATE पर जो किसी indexed column को छूता है** update करना पड़ता है। यह disk और memory (cache) भी लेता है। Postgres में किसी भी indexed column को update करने से "HOT" updates भी रुक जाते हैं, जो एक optimization है जिसमें indexes को छूना ही नहीं पड़ता। Event logs और webhook inbox tables जैसी write-heavy tables पर सिर्फ वही indexes होने चाहिए जिनकी उनकी queries को सच में ज़रूरत है। Unused indexes `SELECT relname, indexrelname, idx_scan FROM pg_stat_user_indexes ORDER BY idx_scan;` से ढूँढिए, और live tables पर नए indexes `CREATE INDEX CONCURRENTLY` से बनाइए ताकि build के दौरान writes block न हों।
:::

## EXPLAIN और EXPLAIN ANALYZE पढ़ना

- `EXPLAIN query` वह plan दिखाता है जो optimizer ने **चुना**, estimates के साथ। यह query को चलाता नहीं है।
- `EXPLAIN ANALYZE query` उसे **चलाता** है और actual times और row counts जोड़ता है।
- `EXPLAIN (ANALYZE, BUFFERS) query` यह भी दिखाता है कि कितने pages cache से (`shared hit`) पढ़े गए और कितने disk से (`read`)।

:::warning[EXPLAIN ANALYZE statement को execute करता है]
`EXPLAIN ANALYZE DELETE FROM ...` सच में delete कर देता है। Writes के लिए इसे transaction में wrap कीजिए और rollback कीजिए: `BEGIN; EXPLAIN ANALYZE UPDATE ...; ROLLBACK;`
:::

100k rows वाली `applications` table पर index से पहले और बाद (numbers सिर्फ उदाहरण के लिए हैं):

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

एक line कैसे पढ़ें:
- `cost=0.00..1887.00`: planner का estimate, arbitrary units में, **startup cost..total cost** के रूप में। यह सिर्फ plans को आपस में compare करने के काम आता है।
- `rows=2`: **estimated** rows। `actual ... rows=2`: असल में क्या हुआ। **सबसे पहले इन दोनों को compare कीजिए।**
- `actual time=0.015..8.912`: पहली row तक..आखिरी row तक milliseconds, **per loop**।
- `loops=1`: यह node कितनी बार चला। Nested loop के अंदर inner node हज़ारों बार चल सकता है, इसलिए time को loops से multiply कीजिए।
- `Rows Removed by Filter: 99998`: यही असली सबूत है। आपने 2 rows रखने के लिए 100k rows पढ़ीं।

Join plan एक tree की तरह पढ़ा जाता है। **Indented children पहले चलते हैं**, और उनका output parent को जाता है:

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

इसे नीचे से ऊपर पढ़िए: `candidates` scan करो, Pune वाले 402 रखो, उन पर hash table बनाओ, फिर पूरी `applications` को stream करो और hash table में probe करो। Estimates (400, 20000) actuals (402, 20112) के करीब हैं, इसलिए statistics ठीक हैं। `Batches: 1` का मतलब है कि hash memory में आ गया। एक से ज़्यादा batch का मतलब है कि वह disk पर spill हुआ, और `work_mem` बढ़ाने से मदद मिलेगी।

### Plan nodes जिन्हें आपको पहचानना चाहिए

| Node | मतलब | आम वजह |
|---|---|---|
| Seq Scan | पूरी table पढ़ो | कोई usable index नहीं, low selectivity, बहुत छोटी table |
| Index Scan | index पर चलो, हर matching row heap से fetch करो | indexed column पर selective filter |
| Index Only Scan | सिर्फ index से जवाब दो (`Heap Fetches` पर नज़र रखिए) | covering index और अच्छी तरह vacuum हुई table |
| Bitmap Index Scan + Bitmap Heap Scan | एक या ज़्यादा indexes से matching row locations इकट्ठा करो, फिर heap pages physical order में पढ़ो | medium selectivity, या indexes को combine करना (BitmapAnd/BitmapOr) |
| Nested Loop | हर outer row के लिए inner side में lookup करो | छोटा outer input, indexed inner side |
| Hash Join | छोटे input को hash करो, बड़े से probe करो | बड़े equality joins |
| Merge Join | दो sorted inputs पर साथ-साथ चलो | inputs पहले से key पर sorted हों |
| Sort | rows sort करो; `external merge Disk` का मतलब disk पर spill हुआ | ORDER BY, merge joins, window functions जिनके लिए matching index नहीं है |
| HashAggregate / GroupAggregate | GROUP BY | aggregation |

### जब estimates और actuals मेल नहीं खाते

```text
Nested Loop  (cost=0.71..16.76 rows=1 width=24) (actual time=0.051..412.330 rows=48211 loops=1)
```

Planner ने **1 row** की उम्मीद की थी और मिलीं **48,211**। उसने nested loop चुना क्योंकि एक row के लिए वह ideal है, और फिर उसे 48k बार चलाया। गलत estimates ही ज़्यादातर खराब plans की जड़ होते हैं। Fixes: tables को `ANALYZE` कीजिए, skewed column पर statistics target बढ़ाइए, जब columns correlated हों (जैसे `city` और `country`) तो **extended statistics** (`CREATE STATISTICS`) जोड़िए, या उन predicates को rewrite कीजिए जिनका planner अंदाज़ा नहीं लगा सकता (columns पर functions)।

::video{id="P7EUFtjeAmI" title="Postgres Explain Explained — Hussein Nasser"}

## Playbook: "यह query slow है, आप क्या करेंगे?"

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

1. **उसे ढूँढिए और measure कीजिए।** अंदाज़ा मत लगाइए। `pg_stat_statements` queries को total time के हिसाब से rank करता है:

   ```sql
   SELECT query, calls,
          round(mean_exec_time::numeric, 2)  AS mean_ms,
          round(total_exec_time::numeric)    AS total_ms
   FROM pg_stat_statements
   ORDER BY total_exec_time DESC
   LIMIT 10;
   ```
   दिन में 20 लाख बार call होने वाली 5 ms की query एक 3-second वाली report से ज़्यादा मायने रख सकती है। Slow query log (`log_min_duration_statement`) और APM traces भी देखिए। Baseline record कीजिए: p50 और p95 latency।
2. **Reproduce कीजिए** असली parameters के साथ, realistic data volume पर। 100 rows वाले dev database पर plans का कोई मतलब नहीं।
3. **`EXPLAIN (ANALYZE, BUFFERS)`** चलाइए और वह node ढूँढिए जहाँ time जा रहा है।
4. **Diagnose कीजिए**: filter से हटाई गई rows, estimate और actual का mismatch, disk sorts, ज़्यादा loop counts, बहुत सारे heap fetches।
5. **Cause को ठीक कीजिए**: index जोड़िए या उसकी shape बदलिए (पहले WHERE, फिर JOIN, फिर ORDER BY से match करें; column order का ध्यान रखें; काम का हो तो partial या covering), predicates को sargable बनाइए, कम columns select कीजिए, app में N+1 ठीक कीजिए, ANALYZE चलाइए।
6. **फिर से measure कीजिए** और numbers संभाल कर रखिए: "(job_id, status, applied_at) पर composite index के बाद p95 1.8 s से 40 ms पर आ गया।" Interviewers को यही sentence याद रहता है।
7. अगर फिर भी काफी नहीं है: result को cache कीजिए, उसे पहले से compute कीजिए (materialized view या summary table), reporting के लिए read replica जोड़िए, या बहुत बड़ी table को time के हिसाब से partition कीजिए।

:::interview[यह query slow है। आप क्या करेंगे?]
"सबसे पहले मैं अंदाज़ा लगाने की बजाय measure करता हूँ: pg_stat_statements या हमारे traces में query ढूँढता हूँ और उसका p95 और वह कितनी बार चलती है, note करता हूँ। फिर production-size data पर असली parameters के साथ उसे reproduce करता हूँ और EXPLAIN ANALYZE with BUFFERS चलाता हूँ। मैं वह node ढूँढता हूँ जहाँ time जा रहा है: ज़्यादातर rows हटाने वाला sequential scan, estimated rows का actual से बहुत अलग होना, disk पर spill होता sort, या बहुत ज़्यादा loop counts वाला nested loop। Fix इसी से निकलता है। आमतौर पर यह एक ऐसा index होता है जो WHERE, join और ORDER BY columns से सही order में match करे, या किसी predicate को rewrite करना ताकि वह index use कर सके, जैसे timestamp पर लगे cast को range में बदलना। कभी-कभी वजह stale statistics होती है, और कभी असली problem application में N+1 pattern होता है। फिर मैं दोबारा measure करता हूँ और before और after numbers record करता हूँ। अगर यह काफी नहीं होता, तभी मैं caching, materialized view या partitioning की तरफ जाता हूँ।"
:::

## N+1 query problem

ORM code में सबसे common performance bug कोई slow query नहीं होता। वह होता है **बहुत सारी fast queries**: list load करने के लिए 1 query, फिर कुछ related load करने के लिए **हर item पर** 1 और query।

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

`include` के साथ Prisma related candidates को एक batched query (`WHERE id IN (...)`) में load करता है, या अपनी `join` relation-load strategy के साथ एक ही SQL query में। दोनों तरह से 501 की जगह 1–2 queries होती हैं।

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

- `joinedload` relation को उसी query में JOIN के साथ fetch करता है। Many-to-one के लिए यह अच्छा है (हर application का एक candidate)।
- `selectinload` एक दूसरी `IN (...)` query चलाता है। **One-to-many collections** के लिए इसे prefer कीजिए, क्योंकि JOIN हर child के लिए parent row को repeat करेगा ([SQL joins](lesson:sql-joins) वाला fan-out)।
- `raiseload('*')` किसी भी गलती से हुए lazy load पर error raise करता है, जो tests में बहुत काम का है।

**N+1 कैसे पकड़ें:** SQL logging चालू कीजिए (SQLAlchemy में `echo=True`, Prisma में `log: ['query']`) और देखिए कि क्या एक ही query अलग-अलग ids के साथ बार-बार चल रही है। Tests में हर request की queries गिनिए, या traces में "500 identical spans" ढूँढिए। GraphQL में standard fix एक DataLoader है जो हर request के lookups को batch करता है।

## Pagination: OFFSET vs keyset

```sql
-- OFFSET pagination: page 501 of 20 rows
SELECT id, candidate_id, applied_at
FROM applications
ORDER BY applied_at DESC, id DESC
LIMIT 20 OFFSET 10000;
```

20 rows return करने के लिए database को **10,000 rows बनाकर फेंकनी** पड़ती हैं, इसलिए हर page पिछले से धीमा होता है। User के page करते समय insert हुई rows भी सब कुछ खिसका देती हैं, जिससे उसे duplicates दिखते हैं या rows छूट जाती हैं।

```sql
-- Keyset (seek / cursor) pagination: continue after the last row the client saw
SELECT id, candidate_id, applied_at
FROM applications
WHERE (applied_at, id) < ($1, $2)          -- applied_at and id of the previous page's last row
ORDER BY applied_at DESC, id DESC
LIMIT 20;

CREATE INDEX idx_apps_applied_at_id ON applications (applied_at, id);
```

Index सीधे उस position पर seek करता है और 20 entries पढ़ता है, इसलिए page 1 और page 50,000 की cost बराबर होती है।

| | OFFSET / LIMIT | Keyset (cursor) |
|---|---|---|
| गहरे pages की cost | offset के साथ बढ़ती है | constant |
| Inserts के दौरान consistency | rows खिसकती हैं: duplicates या skips | stable |
| Page 37 पर सीधे jump | आसान | संभव नहीं (सिर्फ next और previous) |
| ज़रूरतें | कुछ नहीं | एक unique, indexed sort key (tiebreaker के रूप में `id` जोड़िए) |
| किसके लिए सही | admin tables, छोटे datasets | infinite scroll, APIs, बड़ी tables |

API में आखिरी row का `(applied_at, id)` एक opaque `next_cursor` string के रूप में return कीजिए (उदाहरण के लिए base64-encoded JSON)।

::video{id="WDJRRNCGIRs" title="dont use offset in your SQL — Hussein Nasser"}

:::yourwork[आपका "PostgreSQL optimisation" वाला bullet]
आपके project-defense notes Conciselabs वाले PostgreSQL optimisation bullet के लिए पूछते हैं: कौन सी query slow थी, आपने उसे कैसे ढूँढा, आपने क्या बदला, और before और after numbers क्या थे। इस lesson का playbook ही उस जवाब का structure है। अगर आपको query याद है, तो story को ऐसे दोबारा बनाइए: पहले measure, फिर plan, फिर cause, फिर fix, फिर numbers। अगर याद नहीं है, तो ईमानदार कदम है bullet को reword करना या हटा देना, और उसकी जगह Week 3 Saturday build की story सुनाना: "मैंने 100k rows seed कीं, EXPLAIN ANALYZE before और after capture किया, और composite index ने p95 को X से Y पर ला दिया।" जो story आप तीन follow-up सवालों तक defend कर सकें, वह किसी vague claim से बेहतर है।

यही ideas आपके MongoDB काम पर भी लागू होते हैं। Compound index भी वही prefix rule follow करता है (MongoDB का guideline है **ESR**: पहले Equality fields, फिर Sort, फिर Range), और `explain("executionStats")` MongoDB का `EXPLAIN ANALYZE` है, जहाँ `COLLSCAN` का मतलब Seq Scan और `IXSCAN` का मतलब Index Scan है।
:::

## खुद को जाँचें

:::question[Index क्या है, और यह lookups को तेज़ क्यों बनाता है?]
यह एक अलग structure है, आमतौर पर B-tree, जो column values को sorted रखता है और साथ में rows के pointers। हर page scan करने (O(n)) की बजाय database एक कम गहरे tree पर कुछ page reads में चलता है (O(log n))। क्योंकि हर page में सैकड़ों keys होती हैं, 10 करोड़ rows भी सिर्फ 3–4 levels गहरी होती हैं। Linked leaves की वजह से range scans और ORDER BY भी सस्ते हो जाते हैं।
:::

:::question[Leftmost-prefix rule को एक example के साथ समझाइए।]
(job_id, status, applied_at) पर एक composite index पहले job_id से sorted है, फिर status से, फिर applied_at से, जैसे phone book पहले last name और फिर first name से sorted होती है। यह उन queries की मदद करता है जो job_id पर, या job_id और status पर, या तीनों पर filter करती हैं, और उनके अंदर rows को applied_at से पहले ही sorted return कर सकता है। सिर्फ status पर query आमतौर पर इसे use नहीं कर पाती, ठीक वैसे जैसे phone book Rahul नाम वाले सभी लोगों को जल्दी नहीं ढूँढ सकती। मैं equality columns पहले रखता हूँ और range या sort column आखिर में।
:::

:::question[Index use न होने की पाँच वजहें बताइए।]
Column पर function या cast (`applied_at::date = ...`), leading wildcard वाला LIKE, low selectivity (query table का बड़ा हिस्सा return करती है, इसलिए sequential scan सस्ता है), type mismatch जो column को cast कर देता है, अलग-अलग columns पर OR जब हर column पर index न हो, composite index जिसका leading column constrained नहीं है, stale statistics, या बहुत छोटी table।
:::

:::question[Index Scan vs Index Only Scan vs Bitmap Heap Scan?]
Index Scan index पर चलता है और हर matching row को heap से fetch करता है। Index Only Scan पूरा जवाब index से ही दे देता है क्योंकि सारे ज़रूरी columns उसमें हैं (covering index, शायद INCLUDE के साथ), बशर्ते visibility map दिखाए कि pages all-visible हैं। Bitmap Index Scan पहले matching row locations इकट्ठा करता है, फिर Bitmap Heap Scan उन pages को physical order में पढ़ता है। इसका use medium selectivity में या कई indexes को combine करने में होता है।
:::

:::question[EXPLAIN और EXPLAIN ANALYZE में क्या फर्क है, और खतरा क्या है?]
EXPLAIN planner के estimates के साथ चुना गया plan दिखाता है और query को चलाता नहीं। EXPLAIN ANALYZE उसे सच में execute करता है और असली timings, row counts और loops जोड़ता है, ताकि आप estimated और actual rows compare कर सकें। खतरा यह है कि यह writes को सच में execute करता है, इसलिए मैं UPDATE या DELETE को BEGIN ... ROLLBACK में wrap करता हूँ।
:::

:::question[Plan 1 row का estimate करता है लेकिन actual 48,000 है। इससे आपको क्या पता चलता है?]
Planner की statistics गलत हैं या वह predicate का अंदाज़ा नहीं लगा पा रहा, इसलिए उसने शायद गलत plan चुना, आमतौर पर एक nested loop जो 1 row के लिए बढ़िया है और 48,000 के लिए बेहद खराब। मैं ANALYZE चलाऊँगा, correlated columns check करूँगा जिन्हें extended statistics चाहिए, skewed columns पर statistics target बढ़ाऊँगा, या columns को functions में wrap करने वाले predicates rewrite करूँगा।
:::

:::question[N+1 problem क्या है और आप उसे कैसे ठीक करते हैं?]
एक query से list load करना और फिर relation fetch करने के लिए हर item पर एक और query चलाना: 1 + N queries, हर एक fast, लेकिन round trips की वजह से मिलकर slow। यह आमतौर पर ORM lazy loading से आता है। Fix है eager loading: Prisma `include`, SQLAlchemy `selectinload` (collections के लिए सबसे अच्छा) या `joinedload` (many-to-one के लिए अच्छा), या हाथ से लिखी JOIN या IN query। मैं इसे SQL logging और हर request की query counts से पकड़ता हूँ।
:::

:::question[OFFSET vs keyset pagination?]
OFFSET में database को skip की गई सारी rows बनाकर फेंकनी पड़ती हैं, इसलिए गहरे pages धीमे होते जाते हैं, और concurrent inserts से duplicates या छूटी हुई rows आती हैं। Keyset pagination आखिरी देखी गई sort key पर filter करता है, जैसे `WHERE (applied_at, id) < (last_applied_at, last_id)`, उन columns पर index के साथ, इसलिए हर page की cost बराबर रहती है और results stable रहते हैं। Trade-off यह है कि random page jumps नहीं होते और एक unique sort key चाहिए।
:::

:::question[हर column को index क्यों न करें? क्या Postgres foreign keys को अपने आप index करता है?]
हर index हर insert और delete को धीमा करता है, और हर उस update को जो उसके columns को छूता है। यह disk और cache भी लेता है, और Postgres में HOT updates को रोक सकता है। इसलिए मैं असली query patterns के लिए index बनाता हूँ और pg_stat_user_indexes से मिले unused indexes drop कर देता हूँ। Postgres primary keys और unique constraints को अपने आप index करता है, लेकिन foreign key columns को नहीं, इसलिए मैं आमतौर पर उन्हें खुद जोड़ता हूँ क्योंकि joins और cascading deletes को उनकी ज़रूरत होती है।
:::

:::question[Slow query के लिए आपका step-by-step approach क्या है?]
पहले measure: उसे pg_stat_statements या traces में ढूँढो और p50/p95 और call count record करो। असली parameters और data volume के साथ reproduce करो। EXPLAIN (ANALYZE, BUFFERS) चलाओ और महंगा node ढूँढो। Cause ठीक करो: index या sargable rewrite, statistics, app में N+1। फिर दोबारा measure करो और before और after report करो। Caching, materialized views या partitioning इसके बाद ही आते हैं।
:::

## बोलकर बताइए

1. एक B-tree बनाइए और 60 seconds में समझाइए कि 10 करोड़ rows पर एक lookup में लगभग 4 page reads क्यों लगते हैं।
2. Playbook use करके "यह query slow है, आप क्या करेंगे?" का जवाब दीजिए, और आखिर में एक before और after number बताइए।
3. Prisma वाले example से N+1 समझाइए, और बताइए कि one-to-many collections के लिए `selectinload` `joinedload` से बेहतर क्यों है।
