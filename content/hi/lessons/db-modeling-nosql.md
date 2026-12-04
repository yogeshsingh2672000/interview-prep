---
title: Data Modeling, SQL vs NoSQL, और pgvector
summary: किसी schema को 3NF तक normalize कीजिए और जानिए कब denormalize करना है, invariants को बचाने के लिए keys और constraints use कीजिए, one-to-many और many-to-many relationships model कीजिए, Postgres और MongoDB (और embed vs reference) में से साफ वजहों के साथ चुनिए, और pgvector के साथ filtered vector search चलाइए।
week: 3
order: 4
minutes: 32
tags: [databases, postgres, mongodb, nosql, pgvector, modeling]
source_hash: fc1a9dadc966
---

Data modeling के सवाल दो रूपों में आते हैं। Fundamentals rounds में: "इसे normalize कीजिए", "many-to-many को कैसे model करेंगे?", "SQL या NoSQL, और क्यों?"। System design rounds में: 12वें minute पर "आपका data model क्या है?"। दोनों एक ही चीज़ test करते हैं: क्या आप structures **वजहों** (access patterns, integrity, scale) के आधार पर चुनते हैं और उन वजहों को एक sentence में बता सकते हैं। यह lesson interview platform का schema ठीक से बनाता है, फिर उसकी तुलना एक document model से करता है और vector search जोड़ता है।

## गड़बड़ से शुरू करें: normalize क्यों करें?

मान लीजिए platform की शुरुआत एक spreadsheet export से हुई थी, हर interview की एक row:

| interview_id | candidate | candidate_email | job_title | team | team_lead | skills |
|---|---|---|---|---|---|---|
| 1000 | Asha | asha@mail.com | AI Engineer | Platform | Ravi | python:7, sql:4 |
| 1001 | Ben | ben@mail.com | AI Engineer | Platform | Ravi | python:9, sql:8 |
| 1002 | Ben | ben@mail.com | AI Engineer | Platform | Ravi | system_design:9 |

यह तब तक चलता है जब तक data बदलता नहीं। तीन **anomalies** सामने आती हैं:

- **Update anomaly:** Ben अपना email बदलता है, जो 2 rows (या 200) में stored है। एक भी छूट गई तो data खुद से ही contradict करने लगता है।
- **Insert anomaly:** आप नई "ML Researcher" job तब तक record नहीं कर सकते जब तक किसी ने उसके लिए interview न दिया हो।
- **Delete anomaly:** Asha का इकलौता interview delete कीजिए और यह जानकारी ही खो जाती है कि Asha exist करती है।

**Normalization** redundancy हटाता है ताकि हर fact ठीक एक ही जगह stored हो। Interviews में पहले तीन normal forms के बारे में ही पूछा जाता है।

### 1NF: atomic values, कोई repeating groups नहीं

हर cell में एक ही value होती है। `"python:7, sql:4"` एक string में छिपी list है: आप उसे index नहीं कर सकते, उस पर constraint नहीं लगा सकते, उस पर join नहीं कर सकते। उसे rows में तोड़िए:

| interview_id | skill | score | candidate | candidate_email | job_title | team | team_lead |
|---|---|---|---|---|---|---|---|
| 1000 | python | 7 | Asha | asha@mail.com | AI Engineer | Platform | Ravi |
| 1000 | sql | 4 | Asha | asha@mail.com | AI Engineer | Platform | Ravi |
| ... | | | | | | | |

अब key `(interview_id, skill)` है।

### 2NF: कोई partial dependencies नहीं

हर non-key column को **पूरी** key पर depend करना चाहिए। `score` `(interview_id, skill)` पर depend करता है, लेकिन `candidate`, `job_title` और बाकी सिर्फ `interview_id` पर depend करते हैं, जो key का *हिस्सा* है। उन्हें अलग कीजिए:

- `skills_scores(interview_id, skill, score)`
- `interviews(interview_id, candidate, candidate_email, job_title, team, team_lead)`

### 3NF: कोई transitive dependencies नहीं

Non-key columns को key पर **सीधे** depend करना चाहिए, किसी दूसरे non-key column के ज़रिए नहीं। `interviews` में `candidate_email` candidate पर depend करता है, interview पर नहीं, और `team_lead` team पर depend करता है, job पर नहीं। ऐसी हर chain अपनी अलग table बन जाती है:

- `candidates(id, name, email, city)`
- `teams(name, lead)`
- `jobs(id, title, team)`
- `applications(id, candidate_id, job_id, status, applied_at)`: candidate–job link
- `interviews(id, application_id, scheduled_at, duration_min, ai_score)`
- `skills_scores(interview_id, skill, score)`

यही schema हर SQL lesson में use होता है। Classic one-line summary: हर non-key attribute को **"the key, the whole key, and nothing but the key"** के बारे में बताना चाहिए। (BCNF, 3NF का थोड़ा ज़्यादा strict version है; इसके नाम से आगे इसके बारे में शायद ही पूछा जाता है।)

```mermaid
flowchart LR
  T["teams"] -- "1 to many" --> J["jobs"]
  C["candidates"] -- "1 to many" --> A["applications"]
  J -- "1 to many" --> A
  A -- "1 to many" --> I["interviews"]
  I -- "1 to many" --> S["skills_scores"]
```

::video{id="GFQaEYEc8_8" title="Learn Database Normalization - 1NF, 2NF, 3NF, 4NF, 5NF — Decomplexify"}

## Keys और constraints: खराब data को नामुमकिन बनाइए

```sql
CREATE TABLE candidates (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        text        NOT NULL,
  email       text        UNIQUE,
  city        text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE jobs (
  id     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title  text NOT NULL,
  team   text NOT NULL
);

CREATE TABLE applications (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  candidate_id  bigint NOT NULL REFERENCES candidates (id) ON DELETE CASCADE,
  job_id        bigint NOT NULL REFERENCES jobs (id) ON DELETE RESTRICT,
  status        text   NOT NULL DEFAULT 'applied'
                CHECK (status IN ('applied', 'interviewing', 'rejected', 'hired')),
  applied_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (candidate_id, job_id)
);
CREATE INDEX ON applications (job_id);    -- the UNIQUE above already covers candidate_id lookups

CREATE TABLE interviews (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  application_id  bigint      NOT NULL REFERENCES applications (id) ON DELETE CASCADE,
  scheduled_at    timestamptz NOT NULL,
  duration_min    integer     NOT NULL CHECK (duration_min > 0),
  ai_score        integer     CHECK (ai_score BETWEEN 0 AND 100)    -- NULL until scored
);
CREATE INDEX ON interviews (application_id);

CREATE TABLE skills_scores (
  interview_id  bigint   NOT NULL REFERENCES interviews (id) ON DELETE CASCADE,
  skill         text     NOT NULL,
  score         smallint NOT NULL CHECK (score BETWEEN 0 AND 10),
  PRIMARY KEY (interview_id, skill)
);
```

ये decisions आपको defend करने आने चाहिए:

- **Surrogate vs natural keys।** *Natural* key असली दुनिया की कोई value होती है (जैसे email address)। *Surrogate* key एक generated id होती है जिसका कोई मतलब नहीं होता। Emails बदलते हैं और missing भी हो सकते हैं, इसलिए वे खराब primary key हैं। Surrogate `id` use कीजिए और natural uniqueness को अलग से `UNIQUE` से enforce कीजिए।
- **bigint identity vs UUID।** `bigint` छोटा है (8 bytes) और उसके sequential inserts B-tree को compact रखते हैं। Random **UUIDv4** keys (16 bytes) inserts को पूरे index में बिखेर देती हैं, जिससे scale पर cache locality बिगड़ती है, लेकिन उन्हें कहीं भी generate किया जा सकता है और वे row counts reveal नहीं करतीं। **UUIDv7** time-ordered है, जिससे आपको दोनों के ज़्यादातर फायदे मिलते हैं, और Postgres 18 में built-in `uuidv7()` है।
- `skills_scores` पर **composite primary key**: एक skill score *की पहचान ही* (interview, skill) से होती है, और key "हर interview में हर skill का एक score" को मुफ्त में enforce कर देती है।
- **ON DELETE behaviour** एक product decision है। Candidate को delete करने पर उसकी applications भी cascade होकर delete होती हैं (GDPR erasure), जबकि जिस job पर applications हैं उसे delete करना block होता है (`RESTRICT`)।
- **Foreign key columns को अपने indexes चाहिए।** Postgres उन्हें नहीं बनाता (देखिए [Indexes और query plans](lesson:db-indexes-query-plans))।
- **`UNIQUE` default रूप से कई NULLs allow करता है**, इसलिए बिना email वाले कई candidates ठीक हैं। (अगर आपको उल्टा चाहिए, तो Postgres 15 में `UNIQUE NULLS NOT DISTINCT` आया है।)

Constraints ACID का "C" हैं ([Transactions और isolation](lesson:db-transactions-isolation))। Database से enforce होने वाला हर rule एक ऐसा rule है जिसे कोई buggy endpoint, migration script या LLM-generated query नहीं तोड़ सकती।

## Relationships

| Relationship | Example | Model कैसे करें |
|---|---|---|
| One-to-one | candidate और उसकी private profile (salary expectations) | दूसरी table जिसकी primary key ही foreign key भी है: `candidate_profiles(candidate_id PRIMARY KEY REFERENCES candidates)`। अक्सर आप बस columns जोड़ देते हैं |
| One-to-many | एक application के कई interviews | "many" वाली तरफ foreign key: `interviews.application_id` |
| Many-to-many | candidates और jobs | दो foreign keys वाली एक **junction table**: `applications(candidate_id, job_id)` |

ध्यान दीजिए कि `applications` एक junction table है जिसके **अपने attributes** हैं (status, applied_at)। यह आम बात है: relationship खुद एक business entity होती है। एक और example है `job_skills(job_id, skill, weight)`, जहाँ हर job को कई skills चाहिए, हर skill कई jobs में आती है, और weight उस जोड़ी का होता है।

## कब denormalize करें

Normalization **सही writes** के लिए optimize करता है। Denormalization जानबूझकर data duplicate करता है ताकि **कुछ खास reads** सस्ते हो जाएँ। इसे किसी measured वजह से कीजिए, default के तौर पर नहीं।

| Technique | Example | कीमत क्या चुकानी पड़ती है |
|---|---|---|
| Cached aggregate | job board listing के लिए `jobs.applications_count` | इसे sync में रखना (trigger या app code) और hot rows पर write contention |
| Copied attribute | dashboard के लिए हर interview पर stored `candidate_name` | कई जगह updates; एक भी छूटी तो drift |
| Materialized view | हर 5 minute में refresh होने वाला `job_funnel` | staleness; refresh की cost |
| Read-optimized document | UI के लिए हर interview का एक JSON blob | truth के दो sources |
| Analytics star schema | interview events की fact table और dimension tables | ETL pipeline; यह एक warehouse में रहता है |

```sql
CREATE MATERIALIZED VIEW job_funnel AS
SELECT j.id AS job_id, j.title,
       COUNT(a.id) AS apps,
       COUNT(a.id) FILTER (WHERE a.status = 'hired') AS hires
FROM jobs j
LEFT JOIN applications a ON a.job_id = j.id
GROUP BY j.id, j.title;

CREATE UNIQUE INDEX ON job_funnel (job_id);            -- required for CONCURRENTLY
REFRESH MATERIALIZED VIEW CONCURRENTLY job_funnel;      -- readers aren't blocked during refresh
```

:::tip[History denormalization नहीं है]
`job_title_at_application` या scoring में use हुआ `prompt_version` **जानबूझकर** store करना, क्योंकि आपको value *जैसी तब थी* वैसी चाहिए, duplication नहीं है। यह एक अलग fact है। खासकर eval और audit data में use हुआ model, prompt version और rubric record होना चाहिए, भले ही "current prompt" कहीं और रहता हो।
:::

## SQL vs NoSQL

"NoSQL" में कई अलग-अलग families आती हैं:

| Family | Examples | Model | सबसे सही use |
|---|---|---|---|
| Document | MongoDB, Firestore | nesting वाले JSON जैसे documents | हर entity के aggregates जो साथ पढ़े जाते हैं, बदलती shape |
| Key-value | Redis, DynamoDB | key से lookup होने वाली value | caching, sessions, rate limits, simple access पर extreme scale |
| Wide-column | Cassandra, ScyllaDB | partitioned rows, चौड़े sparse columns | बहुत बड़े write volumes, time series |
| Graph | Neo4j | nodes और edges | कई hops वाली relationship queries |
| Search | Elasticsearch, OpenSearch | inverted index | full-text और faceted search |
| Vector | Pinecone, Qdrant, Weaviate (या pgvector) | embeddings और ANN index | RAG के लिए semantic retrieval |

Relational vs document, वह comparison जो सबसे ज़्यादा पूछा जाता है:

| Dimension | Relational (Postgres) | Document (MongoDB) |
|---|---|---|
| Schema | write पर enforce होता है; बदलाव migrations से | हर document के लिए flexible; optional `$jsonSchema` validation |
| Relationships | joins general हैं और indexes के साथ सस्ते | embedding को prefer करें; `$lookup` है लेकिन कम use होता है |
| Transactions | default रूप से multi-row, multi-table ACID | single-document operations atomic हैं; multi-document transactions हैं (4.0 से) लेकिन महंगे |
| Queries | किसी भी columns पर ad hoc queries; reporting के लिए मज़बूत | सबसे अच्छा तब जब access patterns पहले से पता हों; aggregation pipeline |
| Writes को scale करना | पहले vertical, फिर read replicas; extensions (Citus) या app से sharding | built-in horizontal sharding |
| Integrity | foreign keys, CHECK, UNIQUE, exclusion constraints | unique indexes और validation; referential integrity आपकी ज़िम्मेदारी |

ईमानदार modern view: **पुरानी बहसें जितना बताती हैं, फर्क उससे कम है।** Postgres में flexible fields के लिए GIN indexes के साथ `jsonb` है, और MongoDB में transactions और joins हैं। असली फर्क यह है कि **default रूप से क्या सस्ता है**। Postgres relationships, integrity और ad hoc queries को सस्ता बनाता है। MongoDB "एक self-contained aggregate को पढ़ना या लिखना" और horizontal scaling को सस्ता बनाता है। Distributed stores के CAP-theorem trade-offs [System design building blocks](lesson:sd-building-blocks) में cover किए गए हैं।

::video{id="W2Z7fbCLSTw" title="7 Database Paradigms — Fireship"}

:::interview[SQL या NoSQL: आप कैसे चुनते हैं?]
"मैं brand से नहीं, data की shape और access patterns से शुरू करता हूँ। अगर data relational है, entities एक-दूसरे को reference करती हैं, मुझे multi-row transactions चाहिए, या मुझे ad hoc queries और reporting की ज़रूरत पड़ेगी, तो मैं default रूप से Postgres लेता हूँ। इसमें ज़्यादातर product backends आ जाते हैं, जैसे candidates, jobs, applications और interviews, जहाँ integrity मायने रखती है और analysts नए सवाल पूछेंगे। मैं MongoDB जैसा document store तब चुनूँगा जब हर record एक self-contained aggregate हो जो पूरा का पूरा पढ़ा और लिखा जाता है, उसकी shape बदलती हो या तेज़ी से evolve होती हो, और मुझे access patterns पता हों, जैसे हर user की conversation history या provider-specific metadata वाले raw LLM outputs, खासकर अगर मुझे sharding की उम्मीद हो। Postgres का jsonb भी 'flexible fields' वाला काफी case cover कर लेता है, इसलिए सिर्फ 'schema flexibility' switch करने की वजह नहीं है। और यह either/or नहीं है: कई systems core entities Postgres में रखते हैं और caching के लिए Redis या retrieval के लिए vector index use करते हैं।"
:::

## MongoDB modeling: embed करें या reference?

MongoDB का guiding rule: **जो data साथ access होता है, उसे साथ store करना चाहिए।** पहले normalize करने की बजाय आप अपनी queries के हिसाब से design करते हैं।

**Embed** कीजिए जब child data:
- parent का हो और अकेले शायद ही query होता हो
- size में **bounded** हो (documents की 16 MB limit है, और बड़े documents को rewrite करना धीमा है)
- लगभग हर बार parent के साथ ही पढ़ा जाता हो

**Reference** (एक id store) कीजिए जब child data:
- बिना limit के बढ़ता हो (conversation में messages, events)
- कई parents में shared हो (कई interviews से referenced एक candidate), या relationship many-to-many हो
- अलग से और अक्सर query या update होता हो

एक interview document: skill scores embedded हैं (bounded, हमेशा साथ पढ़े जाते हैं)। Candidate और job **referenced** हैं, साथ में उन कुछ fields की copy जो UI दिखाता है (*extended reference* pattern, एक जानबूझकर किया गया छोटा denormalization):

```json
{
  "_id": "int_1000",
  "applicationId": "app_100",
  "candidate": { "id": "cand_1", "name": "Asha" },
  "job": { "id": "job_10", "title": "AI Engineer" },
  "scheduledAt": "2026-11-08T10:00:00Z",
  "durationMin": 30,
  "aiScore": 72,
  "skills": [
    { "skill": "python", "score": 7 },
    { "skill": "sql", "score": 4 }
  ]
}
```

एक conversational assistant (जैसे MeitY में आपका बनाया multi-turn RAG assistant) उल्टा case है। Messages बिना limit के बढ़ते हैं, इसलिए हर message अपना अलग document है जो conversation को **reference** करता है:

```js
// conversations
{ _id: ObjectId("..."), userId: "u_42", title: "Leave rules", createdAt: ISODate("2026-11-02T10:00:00Z") }

// messages: one document per turn
{ _id: ObjectId("..."), conversationId: ObjectId("..."), role: "user",
  content: "How many casual leaves can I carry forward?", intent: "question",
  createdAt: ISODate("2026-11-02T10:00:05Z") }

db.messages.createIndex({ conversationId: 1, createdAt: 1 })
db.messages.find({ conversationId: convId }).sort({ createdAt: -1 }).limit(10)   // last 10 turns
```

### Arrays को query करना: $elemMatch वाला जाल

```js
// WRONG: matches if SOME element has skill "sql" and SOME (possibly different) element has score < 5
db.interviews.find({ "skills.skill": "sql", "skills.score": { $lt: 5 } })

// RIGHT: one element must satisfy both conditions
db.interviews.find({ skills: { $elemMatch: { skill: "sql", score: { $lt: 5 } } } })
```

`python: 3` और `sql: 9` वाला interview पहली query से match हो जाता है, जो गलत है। यह join-condition bug का document-model version है।

### MongoDB में GROUP BY

Aggregation pipeline SQL के logical order से साफ-साफ map होती है:

```js
db.interviews.aggregate([
  { $match: { "job.title": "AI Engineer" } },                       // WHERE
  { $unwind: "$skills" },                                          // one document per skill (like joining to skills_scores)
  { $group: { _id: "$skills.skill",                                // GROUP BY skill
              avgScore: { $avg: "$skills.score" },
              n: { $sum: 1 } } },
  { $match: { n: { $gte: 2 } } },                                  // HAVING
  { $sort: { avgScore: -1 } }                                      // ORDER BY
])
// With interviews 1000, 1001 and 1002:
// { _id: "python", avgScore: 8, n: 2 }
// { _id: "sql",    avgScore: 6, n: 2 }      (system_design has n = 1, so it's filtered out)
```

::video{id="TKlSyI_diZI" title="MongoDB Data Modeling: Embedding vs. Referencing Explained — MongoDB for Developers"}

:::yourwork[अपनी MongoDB वाली choice को defend करना]
आप अभी MongoDB use करते हैं, इसलिए "MongoDB क्यों, Postgres क्यों नहीं?" की उम्मीद रखिए। इस lesson की vocabulary से एक सच्चा जवाब तैयार रखिए: main documents कौन से हैं, कौन सा data embedded है और कौन सा referenced और क्यों, कौन से compound indexes हैं, और क्या किसी चीज़ को multi-document transactions की ज़रूरत पड़ी। "Team पहले से इसे use कर रही थी" एक ईमानदार और acceptable जवाब है, *अगर* आप उसके बाद बताएँ कि आप किन चीज़ों पर नज़र रखेंगे, जैसे unbounded arrays, `$elemMatch` वाला जाल, और वह integrity जो database enforce नहीं करता। Conciselabs में अपने NL-to-SQL काम को उल्टी दिशा से जोड़िए: साफ foreign-key names वाले normalized schema को LLM के लिए सही तरह से join करना एक चौड़े, denormalized schema से कहीं आसान है, क्योंकि prompt में दिया schema relationships को *समझा* देता है।
:::

## pgvector: Postgres के अंदर vector search

RAG systems **embeddings** store करते हैं: मान लीजिए 1536 numbers के vectors, जहाँ मिलते-जुलते meanings एक-दूसरे के पास होते हैं ([Chunking और embeddings](lesson:rag-chunking-embeddings) में बताया गया है कि ये कैसे बनते हैं)। **pgvector** एक Postgres extension है जो `vector` column type, distance operators, और approximate nearest-neighbour (ANN) indexes जोड़ता है। आपका Friday project memory के लिए इसे use करता है।

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE resume_chunks (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  candidate_id  bigint NOT NULL REFERENCES candidates (id) ON DELETE CASCADE,
  chunk         text   NOT NULL,
  embedding     vector(1536) NOT NULL           -- dimension must match your embedding model
);
```

### Distance operators

| Operator | Distance | छोटा होने का मतलब | Index operator class |
|---|---|---|---|
| `<->` | Euclidean (L2) | ज़्यादा पास | `vector_l2_ops` |
| `<=>` | cosine distance = 1 − cosine similarity | direction ज़्यादा मिलती-जुलती | `vector_cosine_ops` |
| `<#>` | **negative** inner product | बड़ा dot product | `vector_ip_ops` |

`<#>` *negative* inner product return करता है ताकि हर operator के लिए "छोटा मतलब बेहतर" सही रहे और `ORDER BY ... ASC` indexes के साथ काम करे। Normalized embeddings के लिए (OpenAI के normalized होते हैं) cosine, L2 और inner product सब एक ही ranking देते हैं। Cosine आमतौर पर default होता है।

### इसे काम करते देखिए

3-dimensional vectors वाला एक toy version, ताकि आप numbers check कर सकें:

| id | candidate | chunk | embedding |
|---|---|---|---|
| 1 | Asha (Pune) | Built RAG pipelines with LangChain | [0.9, 0.1, 0.0] |
| 2 | Ben (Berlin) | Kubernetes autoscaling on AWS | [0.1, 0.9, 0.1] |
| 3 | Chen (Pune) | SQL dashboards in Metabase | [0.2, 0.1, 0.9] |
| 4 | Ben (Berlin) | Vector search with pgvector | [0.8, 0.3, 0.1] |

Query "retrieval-augmented generation experience" का embedding `[1, 0, 0]` बनता है:

```sql
SELECT id, chunk, ROUND((embedding <=> '[1,0,0]')::numeric, 4) AS distance
FROM resume_chunks
ORDER BY embedding <=> '[1,0,0]'
LIMIT 3;
```

| id | chunk | distance |
|---|---|---|
| 1 | Built RAG pipelines with LangChain | 0.0061 |
| 4 | Vector search with pgvector | 0.0700 |
| 3 | SQL dashboards in Metabase | 0.7843 |

### Vector search को SQL filters के साथ combine करना

अलग vector database के मुकाबले pgvector का यही सबसे बड़ा फायदा है: similarity search और relational filters **एक query, एक transaction** में।

```sql
SELECT c.name, rc.chunk, ROUND((rc.embedding <=> '[1,0,0]')::numeric, 4) AS distance
FROM resume_chunks rc
JOIN candidates c ON c.id = rc.candidate_id
WHERE c.city = 'Pune'
ORDER BY rc.embedding <=> '[1,0,0]'
LIMIT 2;
```

| name | chunk | distance |
|---|---|---|
| Asha | Built RAG pipelines with LangChain | 0.0061 |
| Chen | SQL dashboards in Metabase | 0.7843 |

Ben का pgvector वाला chunk overall दूसरा सबसे अच्छा match था, लेकिन वह Berlin में है, इसलिए filter ने उसे हटा दिया।

Python से, `pgvector` package के साथ:

```python
import numpy as np
import psycopg
from pgvector.psycopg import register_vector

conn = psycopg.connect("dbname=interviews", autocommit=True)
register_vector(conn)                      # teaches psycopg to send and receive vector values

query_vec = np.array(embed("retrieval-augmented generation experience"))   # your embedding call
rows = conn.execute(
    """
    SELECT c.name, rc.chunk, rc.embedding <=> %(q)s AS distance
    FROM resume_chunks rc
    JOIN candidates c ON c.id = rc.candidate_id
    WHERE c.city = %(city)s
    ORDER BY rc.embedding <=> %(q)s
    LIMIT 5
    """,
    {"q": query_vec, "city": "Pune"},
).fetchall()
```

### Indexes: HNSW और IVFFlat

बिना index के `ORDER BY embedding <=> ...` **हर row** से distance compute करता है। यह exact है, लेकिन O(n)। ANN indexes थोड़ी **recall** (वे कुछ असली nearest neighbours miss कर सकते हैं) के बदले बड़ी speedup देते हैं।

```sql
-- HNSW: a layered proximity graph. Best speed/recall trade-off; no training step;
-- slower to build and uses more memory.
CREATE INDEX ON resume_chunks USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);
SET hnsw.ef_search = 100;          -- candidates explored per query (default 40): higher = better recall, slower

-- IVFFlat: clusters vectors into lists and searches only the nearest lists.
-- Faster to build, less memory; build it AFTER loading data, since it clusters existing rows.
CREATE INDEX ON resume_chunks USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);              -- rule of thumb: rows / 1000 (up to 1M rows)
SET ivfflat.probes = 10;           -- lists searched per query (default 1): higher = better recall, slower
```

| | HNSW | IVFFlat |
|---|---|---|
| Structure | multi-layer graph | k-means clusters ("lists") |
| किसी दिए recall पर query speed | बेहतर | अच्छी |
| Build time और memory | धीमा, ज़्यादा | तेज़, कम |
| Build से पहले data चाहिए | नहीं | हाँ (मौजूदा rows को cluster करता है) |
| Main tuning knob | `hnsw.ef_search` | `ivfflat.probes` |

**Index का operator class query के operator से match होना चाहिए।** `vector_cosine_ops` से बना index उस query में use नहीं होगा जो `<->` से order करती है।

:::warning[Filters और ANN indexes मिलकर बहुत कम rows return कर सकते हैं]
HNSW index के साथ Postgres पहले index से लगभग `ef_search` nearest candidates लेता है और **फिर** `WHERE c.city = 'Pune'` लगाता है। अगर 40 candidates में से सिर्फ 3 Pune में हैं, तो आपको 3 rows मिलती हैं, भले ही आपने 5 माँगी थीं। Fixes: pgvector 0.8+ के **iterative index scans** (`SET hnsw.iterative_scan = relaxed_order;`) तब तक search करते रहते हैं जब तक काफी rows filter pass न कर लें; `ef_search` बढ़ाइए; किसी common filter के लिए **partial index** या **partitioning** use कीजिए (हर tenant या language के लिए एक); या जब filter बहुत selective हो, तो Postgres को filter column पर B-tree use करने दीजिए और छोटे subset पर exact distances compute कीजिए।
:::

### pgvector या dedicated vector database?

| pgvector | Dedicated vector DB (Pinecone, Qdrant, Weaviate...) |
|---|---|
| एक ही system: transactions, backups, joins, access control | चलाने, sync करने और secure करने के लिए एक और service |
| Filters आपकी असली tables पर plain SQL हैं | Filters उस metadata पर जो आपने vector store में copy किया |
| एक node पर लाखों vectors तक आराम से | बहुत बड़े scale, sharding, और hybrid search जैसे out-of-the-box features के लिए बना |
| Embeddings और source rows कभी अलग नहीं हो सकते | Sync pipeline चाहिए, इसलिए वे drift हो सकते हैं |

Product team के लिए अच्छा default: **pgvector से शुरू कीजिए** और तभी आगे बढ़िए जब measured scale या features इसकी माँग करें। Retrieval quality (hybrid search, reranking, recall@k) [Retrieval quality](lesson:rag-retrieval-quality) में cover है, और at-scale version [RAG at scale](lesson:sd-llm-rag-at-scale) में।

:::interview[आपने pgvector क्यों use किया?]
"अपने Friday assistant की memory के लिए मैंने pgvector use किया क्योंकि memories Postgres में बाकी data के साथ ही रहती हैं: एक database, transactional writes, और मैं similarity search वाली उसी query में plain SQL से user या time के हिसाब से filter कर सकता हूँ। उस scale पर, यानी हज़ारों से लेकर कुछ लाख vectors तक, cosine distance वाला HNSW index high recall के साथ millisecond queries देता है। अगर हम करोड़ों vectors तक पहुँचते या कई tenants में built-in hybrid search जैसे features चाहिए होते, तो मैं dedicated vector database के बारे में सोचता। तब भी switch करने से पहले मैं अपनी queries पर recall और latency measure करता।"
:::

(यह बोलने से पहले Friday का असली code check कर लीजिए: operator, index type और dimension। मायने जवाब के structure के हैं।)

## खुद को जाँचें

:::question[1NF, 2NF और 3NF को एक-एक line में समझाइए।]
1NF: हर cell में एक atomic value होती है, कोई lists या repeating groups नहीं, इसलिए "python:7, sql:4" rows बन जाता है। 2NF: हर non-key column पूरी primary key पर depend करता है, उसके हिस्से पर नहीं, इसलिए interview details (interview_id, skill) key वाली table से बाहर चली जाती हैं। 3NF: non-key columns सिर्फ key पर depend करते हैं, दूसरे non-key columns पर नहीं, इसलिए team_lead teams table में चला जाता है क्योंकि वह team पर depend करता है, job पर नहीं।
:::

:::question[आप कब denormalize करेंगे, और इसकी कीमत क्या है?]
जब कोई खास, measured read path बहुत धीमा या बहुत complex हो, जैसे job board listing जिसे application count चाहिए, ऐसा dashboard जो पाँच tables join करेगा, या analytics। Options में cached counters, copied attributes, materialized views और read-optimized documents आते हैं। कीमत है copies को sync में रखना (triggers, app code, refresh jobs), extra write work, और यह risk कि copies एक-दूसरे से अलग हो जाएँ।
:::

:::question[Many-to-many relationship को कैसे model करते हैं?]
दो foreign keys वाली एक junction table से, हर तरफ के लिए एक, आमतौर पर उस जोड़ी पर unique constraint या composite primary key के साथ। Interview platform में applications, candidates और jobs के बीच की junction है, और इसके अपने attributes हैं जैसे status और applied_at, जो आम है: relationship खुद एक business entity है।
:::

:::question[Surrogate या natural primary key? bigint या UUID?]
मैं surrogate key use करता हूँ क्योंकि emails जैसी natural values बदलती हैं, missing हो सकती हैं, या दोबारा use हो सकती हैं। Natural uniqueness को मैं अलग से UNIQUE constraint से enforce करता हूँ। bigint identity compact है और B-tree में sequentially insert होता है। Random UUIDv4 inserts को पूरे index में फैला देता है लेकिन कहीं भी generate हो सकता है और counts leak नहीं करता। UUIDv7 time-ordered है और दोनों के ज़्यादातर फायदे देता है; Postgres 18 में uuidv7() built-in है।
:::

:::question[Postgres और MongoDB के बीच main trade-offs क्या हैं?]
Postgres schema और integrity enforce करता है, joins और ad hoc queries को सस्ता बनाता है, और default रूप से multi-row ACID transactions देता है; यह writes को पहले vertically scale करता है। MongoDB flexible schema के साथ self-contained documents store करता है, single-aggregate reads और writes को सस्ता बनाता है, और out of the box horizontally shard करता है, लेकिन relationships, integrity और cross-document transactions में ज़्यादा मेहनत लगती है। मैं data shape और access patterns के आधार पर चुनता हूँ, और यह भी ध्यान रखता हूँ कि Postgres jsonb कई "flexible schema" ज़रूरतें पूरी कर देता है।
:::

:::question[MongoDB में कब embed करते हैं और कब reference?]
वह data embed कीजिए जो parent का हो, size में bounded हो और उसके साथ पढ़ा जाता हो, जैसे interview के अंदर skill scores। वह data reference कीजिए जो बिना limit के बढ़ता हो, कई parents में shared हो, many-to-many हो, या अकेले query होता हो, जैसे conversation के messages या कई interviews के पीछे वाला candidate। अक्सर आप reference करते हैं और साथ में कुछ display fields की copy भी रखते हैं (extended reference pattern)। Rule यह है कि जो data साथ access होता है, वह साथ store होता है।
:::

:::question[MongoDB में arrays query करते समय $elemMatch की ज़रूरत क्यों पड़ती है?]
इसके बिना, array fields पर हर condition अलग element से satisfy हो सकती है, इसलिए `{"skills.skill": "sql", "skills.score": {$lt: 5}}` उस interview से match हो जाता है जिसमें python का score कम और sql का score ज़्यादा है। `$elemMatch` के लिए ज़रूरी है कि एक ही array element सारी conditions एक साथ satisfy करे।
:::

:::question[pgvector के तीन distance operators का क्या मतलब है?]
`<->` Euclidean (L2) distance है, `<=>` cosine distance है (1 minus cosine similarity), और `<#>` negative inner product है, जिसे negate किया गया है ताकि छोटा हमेशा ज़्यादा similar का मतलब हो और ascending ORDER BY indexes के साथ काम करे। Normalized embeddings के लिए ये सब results को एक ही तरह rank करते हैं। Index का operator class query में use हुए operator से match होना चाहिए।
:::

:::question[HNSW vs IVFFlat?]
दोनों approximate nearest-neighbour indexes हैं जो speed के बदले थोड़ी recall छोड़ते हैं। HNSW एक layered proximity graph बनाता है और आमतौर पर किसी दिए recall पर बेहतर speed देता है, उसे training data नहीं चाहिए, लेकिन वह धीरे build होता है और ज़्यादा memory लेता है; उसे ef_search से tune करते हैं। IVFFlat vectors को lists में cluster करता है और सबसे पास वाली lists में search करता है। यह तेज़ी से build होता है और कम memory लेता है, लेकिन data load होने के बाद ही build होना चाहिए, और इसे probes से tune करते हैं।
:::

:::question[WHERE filter को vector search के साथ combine करने पर क्या गलत होता है, और इसे कैसे ठीक करते हैं?]
ANN index के साथ Postgres index से सीमित संख्या में nearest candidates लेता है (HNSW में लगभग ef_search) और बाद में filter करता है, इसलिए एक selective filter LIMIT से कम rows छोड़ सकता है। Fixes: pgvector 0.8+ में iterative index scans, ज़्यादा ef_search, हर common filter value के लिए partial indexes या partitions, या बहुत selective filters के लिए filter column पर B-tree और छोटे subset पर exact distance।
:::

## बोलकर बताइए

1. Spreadsheet वाले example को बोलकर 3NF तक normalize कीजिए, और हर step पर बताइए कि वह कौन सी anomaly हटाता है।
2. "AI interview platform के लिए SQL या NoSQL?" का जवाब 90 seconds में दीजिए, जिसमें यह भी हो कि आप हर एक में क्या रखेंगे और क्यों।
3. समझाइए कि pgvector से "Pune के वे candidates ढूँढो जिनके resumes में RAG का ज़िक्र है" कैसे चलाएँगे, index और filter वाली problem समेत।
