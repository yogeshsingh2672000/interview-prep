---
title: Transactions, Isolation और Locking
summary: ACID को ठोस failures के साथ समझाइए, Python और TypeScript में सही transactions लिखिए, हर isolation anomaly को two-session timeline के रूप में समझाइए, बताइए कि Postgres का हर isolation level असल में क्या रोकता है, और row locks, optimistic locking, retries और idempotency keys में से सही चुनिए।
week: 3
order: 3
minutes: 32
tags: [sql, databases, postgres, transactions, concurrency]
source_hash: 489bd9d075d1
---

इस lesson के ज़्यादातर bugs आपके laptop पर कभी दिखते ही नहीं। उनके लिए **दो चीज़ों का एक साथ होना** ज़रूरी है: दो workers एक ही webhook process कर रहे हों, दो recruiters एक ही slot book कर रहे हों, या कोई multi-step write बीच में crash हो जाए। इसीलिए interviewers इनके बारे में पूछते हैं: जवाबों से पता चलता है कि आपने production के बारे में सोचा है या नहीं। Goal यह है कि आप हर anomaly के लिए two-session timeline बना सकें और उसका fix बता सकें।

## Transaction क्या होता है

एक **transaction** कई statements को काम की एक unit में group करता है: या तो वे **सभी** लागू होते हैं, या **कोई भी** नहीं।

```sql
BEGIN;
INSERT INTO interviews (application_id, scheduled_at, duration_min)
VALUES (100, '2026-11-20 10:00+00', 30);
UPDATE applications SET status = 'interviewing' WHERE id = 100;
COMMIT;      -- or ROLLBACK; to undo everything since BEGIN
```

Explicit `BEGIN` के बाहर Postgres हर statement को उसके अपने छोटे से transaction के रूप में चलाता है (**autocommit**)।

`SAVEPOINT name` / `ROLLBACK TO SAVEPOINT name` से आप transaction का एक हिस्सा undo कर सकते हैं। यह तब काम आता है जब कोई optional step fail हो सकता है और आप बाकी काम छोड़ना नहीं चाहते।

## ACID, हर letter के लिए एक failure के साथ

| Letter | Guarantee | इसके बिना क्या गलत होता है (interview platform) | Postgres इसे कैसे देता है |
|---|---|---|---|
| **A**tomicity | सब कुछ या कुछ नहीं | Interview insert करने के बाद लेकिन application update करने से पहले server crash हो जाता है, और ऐसी application के लिए interview बचा रह जाता है जो अब भी "applied" marked है | Uncommitted changes कभी visible नहीं होते; crash या ROLLBACK पर उन्हें बस फेंक दिया जाता है |
| **C**onsistency | हर transaction DB को एक valid state से दूसरी valid state में ले जाता है; constraints हमेशा लागू रहते हैं | कोई bug `ai_score = 140` लिख देता है, या application 999 के लिए interview जो exist ही नहीं करती | Constraints (`CHECK`, `FOREIGN KEY`, `UNIQUE`, `NOT NULL`) statement को reject करते हैं और transaction fail हो जाता है |
| **I**solation | concurrent transactions एक-दूसरे का अधूरा काम नहीं देखते (configurable degree तक) | Dashboard ऐसा score पढ़ लेता है जो बाद में rollback हो जाता है; दो workers दोनों आखिरी credit खर्च कर देते हैं | MVCC snapshots और row locks; strength isolation level पर depend करती है |
| **D**urability | COMMIT return होने के बाद change crash में भी बचा रहता है | Candidate को बताया जाता है "interview booked", DB crash होता है, और booking गायब | Change COMMIT return होने *से पहले* **write-ahead log (WAL)** में लिखा जाता है और disk पर flush होता है |

Interview में बोलने लायक दो nuances:
- **C बाकियों से अलग है।** Database सिर्फ वही rules enforce करता है जो आप declare करते हैं। "एक candidate की एक ही job के लिए दो open applications नहीं हो सकतीं" तभी consistent है जब आप इसके लिए unique constraint जोड़ें। Invariants को constraints में डालिए, ताकि buggy या LLM-generated code उन्हें तोड़ न सके।
- **D के trade-offs tune किए जा सकते हैं।** `synchronous_commit = off` WAL flush से पहले return कर देता है (तेज़, लेकिन crash होने पर आखिरी कुछ सौ milliseconds के commits खो सकते हैं)। *Disk* खोने के खिलाफ durability के लिए replicas या backups चाहिए।

::video{id="GAe5oB742dw" title="ACID Properties in Databases With Examples — ByteByteGo"}

## Application code में transactions

सबसे common असली bug SQL में नहीं होता। वह होता है **एक transaction के statements को अलग-अलग connections पर चलाना**।

**Python (psycopg 3):**

```python
import psycopg

with psycopg.connect("dbname=interviews") as conn:
    with conn.transaction():
        conn.execute(
            "INSERT INTO interviews (application_id, scheduled_at, duration_min) "
            "VALUES (%s, %s, %s)",
            (100, "2026-11-20 10:00+00", 30),
        )
        conn.execute(
            "UPDATE applications SET status = 'interviewing' WHERE id = %s",
            (100,),
        )
    # Leaving the block normally commits; an exception inside rolls back and re-raises.
```

**TypeScript (node-postgres):**

```ts
import { Pool } from "pg";

const pool = new Pool();

export async function scheduleInterview(applicationId: number, when: Date) {
  const client = await pool.connect();          // ONE connection for the whole transaction
  try {
    await client.query("BEGIN");
    await client.query(
      "INSERT INTO interviews (application_id, scheduled_at, duration_min) VALUES ($1, $2, 30)",
      [applicationId, when],
    );
    await client.query("UPDATE applications SET status = 'interviewing' WHERE id = $1", [applicationId]);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();                             // always return the connection to the pool
  }
}
```

अगर आप `pool.query("BEGIN")` और फिर `pool.query(...)` call करते, तो हर call **अलग pooled connection** use कर सकती थी। आपका `BEGIN` एक connection पर लागू होता और आपका `UPDATE` दूसरे पर autocommit हो जाता। देखने में transaction लगता है, पर होता नहीं।

**Prisma** यह सब आपके लिए wrap कर देता है:

```ts
await prisma.$transaction(async (tx) => {
  const company = await tx.company.update({
    where: { id: 7 },
    data: { interviewCredits: { decrement: 1 } },
  });
  if (company.interviewCredits < 0) throw new Error("No credits left");   // throwing rolls back
  await tx.interview.create({
    data: { applicationId: 100, scheduledAt: new Date(), durationMin: 30 },
  });
});
```

:::warning[Database transaction के अंदर कभी LLM call मत कीजिए]
OpenAI या ElevenLabs की call में कई seconds लग सकते हैं। Transaction के अंदर वह एक pooled connection, आपके लिए गए सारे row locks, और एक पुराना MVCC snapshot पकड़े रहती है जो VACUUM को dead rows साफ करने से रोकता है। Load में 20 connections का pool ऐसे ही खत्म होता है। Slow external काम transaction से **पहले** या **बाद में** कीजिए, और transactions को milliseconds में रखिए।
:::

## Isolation anomalies: पाँच timelines

नीचे हर timeline में दो sessions, A और B, एक साथ चल रहे हैं। ऊपर से नीचे पढ़िए।

### 1. Dirty read: uncommitted data देख लेना

| Step | Session A | Session B |
|---|---|---|
| 1 | `BEGIN; UPDATE interviews SET ai_score = 95 WHERE id = 1000;` | |
| 2 | | `SELECT ai_score FROM interviews WHERE id = 1000;` अगर dirty reads allowed होते तो **95** दिखता |
| 3 | `ROLLBACK;` | |
| 4 | | B पहले ही candidate को email कर चुका है "आपका score 95 है", एक ऐसा score जो कभी था ही नहीं |

**Postgres किसी भी level पर dirty reads allow नहीं करता।** Step 2 पर B को 72 दिखता है।

### 2. Non-repeatable read: आपके नीचे वही row बदल जाती है

| Step | Session A (report बना रहा है) | Session B |
|---|---|---|
| 1 | `BEGIN; SELECT ai_score FROM interviews WHERE id = 1000;` से **72** मिलता है | |
| 2 | | `UPDATE interviews SET ai_score = 80 WHERE id = 1000;` (autocommit) |
| 3 | `SELECT ai_score FROM interviews WHERE id = 1000;` से **80** मिलता है | |
| 4 | `COMMIT;` | |

Report का summary 72 बताता है और detail section 80। **Read Committed** में, जो Postgres का default है, यह allowed है, क्योंकि हर *statement* latest committed data देखता है।

### 3. Phantom read: दोबारा चलाई query में नई rows आ जाती हैं

| Step | Session A | Session B |
|---|---|---|
| 1 | `BEGIN; SELECT COUNT(*) FROM interviews WHERE application_id = 102;` से **2** मिलता है | |
| 2 | | `INSERT INTO interviews (application_id, scheduled_at, duration_min) VALUES (102, '2026-11-20 10:00+00', 30);` (autocommit) |
| 3 | वही `SELECT COUNT(*)` अब **3** देता है | |

Non-repeatable read में कोई *existing* row बदलती है। Phantom में किसी condition से match होने वाली rows का *set* बदल जाता है। Postgres के **Repeatable Read** में step 3 अब भी 2 return करता है।

### 4. Lost update: दो read-modify-write cycles एक-दूसरे को overwrite कर देते हैं

Client companies interview credits खरीदती हैं: `companies(id, interview_credits)`। Company 7 के पास 10 credits हैं, और दो interviews एक ही पल में शुरू होते हैं। Code value पढ़ता है, application में 1 घटाता है, और वापस लिख देता है:

| Step | Session A | Session B |
|---|---|---|
| 1 | `BEGIN; SELECT interview_credits FROM companies WHERE id = 7;` से 10 मिलता है | |
| 2 | | `BEGIN; SELECT interview_credits FROM companies WHERE id = 7;` से 10 मिलता है |
| 3 | `UPDATE companies SET interview_credits = 9 WHERE id = 7; COMMIT;` | |
| 4 | | `UPDATE companies SET interview_credits = 9 WHERE id = 7; COMMIT;` |

Final value 9 है, लेकिन दो interviews चले, तो 8 होना चाहिए था। एक update **खो** गया। Read Committed में यह चुपचाप succeed हो जाता है। Fixes, सबसे आसान से शुरू करके:

1. **Arithmetic database में atomically कीजिए:**
   ```sql
   UPDATE companies
   SET interview_credits = interview_credits - 1
   WHERE id = 7 AND interview_credits > 0
   RETURNING interview_credits;      -- no row returned = no credits left
   ```
   दूसरे session का `UPDATE` पहले वाले के row lock का इंतज़ार करता है, फिर *नई* value दोबारा पढ़ता है। यह Read Committed में भी सही है।
2. **पढ़ते समय row lock कीजिए** `SELECT ... FOR UPDATE` से (pessimistic locking, नीचे देखिए)।
3. **Repeatable Read**: step 4 पर B का update `could not serialize access due to concurrent update` के साथ fail होता है, और app retry करता है।
4. **Optimistic locking** एक version column के साथ (नीचे देखिए)।

### 5. Write skew: दो valid decisions जो साथ मिलकर invalid हैं

Rule: किसी interviewer की double-booking नहीं हो सकती। Booking code पहले check करता है, फिर insert:

| Step | Session A (application 100 book करता है) | Session B (application 104 book करता है) |
|---|---|---|
| 1 | `BEGIN ISOLATION LEVEL REPEATABLE READ;` | `BEGIN ISOLATION LEVEL REPEATABLE READ;` |
| 2 | `SELECT COUNT(*) FROM bookings WHERE interviewer_id = 3 AND slot_start = '2026-11-20 10:00+00';` से 0 मिलता है | वही query 0 देती है |
| 3 | `INSERT INTO bookings (interviewer_id, slot_start, application_id) VALUES (3, '2026-11-20 10:00+00', 100);` | `INSERT ... VALUES (3, '2026-11-20 10:00+00', 104);` |
| 4 | `COMMIT;` succeed होता है | `COMMIT;` succeed होता है |

अब interviewer के पास 10:00 बजे दो candidates हैं। हर transaction ने एक consistent snapshot पढ़ा और ऐसा decision लिया जो *उसके snapshot पर* valid था, लेकिन उन्होंने **अलग-अलग rows** लिखीं, इसलिए कोई conflict नहीं हुआ। (Textbook version में दो on-call doctors हैं जिनमें से हर एक देखता है कि "दूसरा on call है" और दोनों off call चले जाते हैं।) **Repeatable Read write skew को नहीं रोकता।** Fixes:

- **एक constraint**, सबसे अच्छा option जब rule को constraint के रूप में लिखा जा सके:
  ```sql
  ALTER TABLE bookings ADD CONSTRAINT one_booking_per_slot UNIQUE (interviewer_id, slot_start);

  -- For overlapping time ranges rather than exact slots: an exclusion constraint
  CREATE EXTENSION IF NOT EXISTS btree_gist;
  ALTER TABLE bookings ADD CONSTRAINT no_overlap
    EXCLUDE USING gist (interviewer_id WITH =, during WITH &&);   -- during is a tstzrange
  ```
- **Serializable** isolation: Postgres खतरनाक pattern पकड़ लेता है और एक transaction को serialization failure के साथ abort कर देता है, और आप retry करते हैं।
- पहले **एक common row lock कीजिए** (उदाहरण के लिए `SELECT ... FROM interviewers WHERE id = 3 FOR UPDATE`), ताकि दोनों bookings बारी-बारी से हों।

## Isolation levels: standard vs Postgres असल में क्या करता है

SQL standard चार levels define करता है, इस आधार पर कि उन्हें कौन सी anomalies रोकनी हैं। Postgres इन्हें MVCC snapshots से implement करता है, और कुछ जगहों पर standard की ज़रूरत से **ज़्यादा मज़बूत** है:

| Level (Postgres का behaviour) | Dirty read | Non-repeatable read | Phantom | Lost update | Write skew |
|---|---|---|---|---|---|
| Read Uncommitted (Read Committed की तरह behave करता है) | नहीं | संभव | संभव | संभव | संभव |
| **Read Committed** (default) | नहीं | संभव | संभव | app-side read-modify-write के साथ संभव | संभव |
| **Repeatable Read** (snapshot isolation) | नहीं | नहीं | **नहीं** (standard इसे allow करता है) | नहीं: error raise होती है, तो retry कीजिए | संभव |
| **Serializable** (SSI) | नहीं | नहीं | नहीं | नहीं | नहीं: error raise होती है, तो retry कीजिए |

- **Read Committed**: हर **statement** को committed data का fresh snapshot मिलता है।
- **Repeatable Read**: पूरा **transaction** एक ही snapshot use करता है, जो उसके पहले statement पर लिया जाता है। अगर आप ऐसी row update करने की कोशिश करते हैं जिसे आपके snapshot के बाद किसी और ने बदल दिया, तो आपको SQLSTATE `40001` (serialization failure) मिलता है।
- **Serializable**: Postgres का *Serializable Snapshot Isolation* concurrent transactions के बीच read/write dependencies track करता है और अगर outcome किसी भी serial order में संभव नहीं हो सकता था, तो एक को abort कर देता है। यह ज़्यादा block नहीं करता, यह **ज़्यादा abort करता है**, इसलिए application को `40001` पर **retry करना ही होगा**।

```sql
BEGIN ISOLATION LEVEL SERIALIZABLE;
-- ...
COMMIT;
```

Comparison के लिए: MySQL InnoDB का default Repeatable Read है (index ranges पर locks use करके, जिन्हें gap locks कहते हैं), जबकि Postgres, Oracle और SQL Server का default Read Committed है। "आपके database का default isolation level क्या है?" एक common screening सवाल है।

## MVCC: readers और writers एक-दूसरे को block क्यों नहीं करते

Postgres **Multi-Version Concurrency Control** use करता है। `UPDATE` row को उसी जगह overwrite नहीं करता। वह एक **नया version** लिखता है और पुराने को expired mark कर देता है। हर version record करता है कि किस transaction ने उसे बनाया (`xmin`) और किसने expire किया (`xmax`)।

Transaction 502 के `UPDATE interviews SET ai_score = 80 WHERE id = 1000` चलाने के बाद:

| Version | ai_score | xmin (किसने बनाया) | xmax (किसने expire किया) |
|---|---|---|---|
| पुराना | 72 | 480 | 502 |
| नया | 80 | 502 | कोई नहीं |

एक **snapshot** record करता है कि उसे लेने के पल तक कौन से transactions commit हो चुके थे। जिस transaction का snapshot 502 के commit से पहले का है, उसे 72 दिखता है। बाद के snapshots को 80 दिखता है। इसके नतीजे:

- **Readers कभी writers को block नहीं करते, और writers कभी readers को block नहीं करते।** हर reader बस वह version उठाता है जिसकी उसका snapshot इजाज़त देता है।
- **एक ही row पर writers writers को block करते हैं।** दूसरा `UPDATE` पहले के commit या rollback होने का इंतज़ार करता है।
- पुराने versions कचरा ("dead tuples") बन जाते हैं। **VACUUM** (आमतौर पर autovacuum) उन्हें तब reclaim करता है जब कोई snapshot उन्हें देख नहीं सकता। लंबे चलने वाला या idle-in-transaction session एक पुराना snapshot ज़िंदा रखता है और cleanup को block करता है, जिससे tables **bloat** होती हैं। LLM calls के आसपास transactions खुले न रखने की यह एक और वजह है।

::video{id="pomxJOFVcQs" title="Relational Database ACID Transactions (Explained by Example) — Hussein Nasser"}

## Locking: pessimistic और optimistic

### Pessimistic: पढ़ते समय ही row lock कर दीजिए

```sql
BEGIN;
SELECT interview_credits FROM companies WHERE id = 7 FOR UPDATE;   -- B blocks here until A finishes
-- application checks the value is > 0
UPDATE companies SET interview_credits = interview_credits - 1 WHERE id = 7;
COMMIT;                                                            -- lock released
```

Row locks **transaction खत्म होने तक** रहते हैं। Variants:
- `FOR UPDATE NOWAIT`: इंतज़ार करने की बजाय तुरंत fail हो जाओ।
- `FOR UPDATE SKIP LOCKED`: उन rows को skip करो जिन्हें किसी और ने lock किया है। **Postgres में job queue** बनाने का यही standard तरीका है, जहाँ कई workers हर एक अलग job उठाते हैं और कभी एक-दूसरे का इंतज़ार नहीं करते:

```sql
UPDATE resume_jobs
SET status = 'processing', started_at = now()
WHERE id = (
  SELECT id FROM resume_jobs
  WHERE status = 'pending'
  ORDER BY created_at
  LIMIT 1
  FOR UPDATE SKIP LOCKED
)
RETURNING id;
```

- `FOR SHARE`: दूसरे भी read-lock ले सकते हैं, लेकिन कोई update नहीं कर सकता।
- `ALTER TABLE` जैसा DDL table-level locks लेता है जो पूरा traffic block कर सकते हैं। Busy tables पर schema migrations में सावधानी चाहिए (`CREATE INDEX CONCURRENTLY`, छोटा `lock_timeout`)।

### Optimistic: conflicts को write के समय पकड़िए

एक `version` column जोड़िए और सिर्फ तभी update कीजिए जब आपके पढ़ने के बाद किसी ने row न बदली हो:

```sql
-- Read: SELECT id, notes, version FROM candidates WHERE id = 1;   gives version = 4
UPDATE candidates
SET notes = $1, version = version + 1
WHERE id = $2 AND version = $3;      -- $3 = 4, the version we read
-- 1 row updated: success. 0 rows: someone saved first, so reload, merge, or return HTTP 409
```

| | Pessimistic (`FOR UPDATE`) | Optimistic (version column) |
|---|---|---|
| मानकर चलता है | conflicts होने की संभावना ज़्यादा है | conflicts कम होते हैं |
| Cost | इंतज़ार; deadlocks का risk; locks पकड़े रहता है | conflict पर बेकार गया काम और retries |
| HTTP requests / user के सोचने के समय के पार काम करता है | नहीं: जब user form edit कर रहा हो तब आप lock पकड़े नहीं रह सकते | हाँ |
| किसके लिए अच्छा | contention वाले छोटे critical sections: credits, inventory, job queues | user edits जैसे recruiter notes और candidate profiles; APIs (ETag / If-Match) |

## Deadlocks

दो transactions में से हर एक के पास वह lock है जो दूसरे को चाहिए:

```mermaid
sequenceDiagram
  participant A as Session A
  participant DB as Postgres
  participant B as Session B
  A->>DB: UPDATE interviews WHERE id = 1000
  DB-->>A: row 1000 locked by A
  B->>DB: UPDATE interviews WHERE id = 1001
  DB-->>B: row 1001 locked by B
  A->>DB: UPDATE interviews WHERE id = 1001
  Note over A,DB: A waits for B
  B->>DB: UPDATE interviews WHERE id = 1000
  Note over DB: B waits for A, a cycle
  DB-->>B: ERROR deadlock detected, B is rolled back
  DB-->>A: lock granted, A continues
```

Postgres `deadlock_timeout` (default 1 second) के बाद cycles check करता है, एक transaction को SQLSTATE `40P01` के साथ abort करता है, और दूसरे को चलने देता है। एक realistic वजह: एक batch re-scoring job interviews को एक order में update करता है जबकि एक API request उन्हीं rows को दूसरे order में update करती है। बचाव:

- **एक consistent order में lock कीजिए**, उदाहरण के लिए rows को हमेशा id से sorted करके update कीजिए (`... WHERE id = ANY($1) ORDER BY id FOR UPDATE`)।
- Transactions **छोटे** रखिए, और जो locks चाहिए वे शुरू में ही ले लीजिए।
- Abort हुए transaction को **retry** कीजिए। Deadlocks को कम किया जा सकता है, पूरी तरह खत्म नहीं।

## Retries और idempotency

इस lesson की कई चीज़ें "retry" पर खत्म होती हैं: serialization failures (`40001`), deadlocks (`40P01`), और network errors जहाँ आपको पता नहीं कि COMMIT हुआ या नहीं। **पूरे transaction** को retry करना safe है, क्योंकि fail हुई attempt पूरी तरह rollback हो चुकी है:

```python
import time
import psycopg
from psycopg import errors

RETRYABLE = (errors.SerializationFailure, errors.DeadlockDetected)

def consume_credit(conn: psycopg.Connection, company_id: int) -> int:
    for attempt in range(5):
        try:
            with conn.transaction():
                conn.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ")
                (credits,) = conn.execute(
                    "SELECT interview_credits FROM companies WHERE id = %s", (company_id,)
                ).fetchone()
                if credits <= 0:
                    raise ValueError("no credits left")
                conn.execute(
                    "UPDATE companies SET interview_credits = %s WHERE id = %s",
                    (credits - 1, company_id),
                )
                return credits - 1
        except RETRYABLE:
            time.sleep(0.05 * 2 ** attempt)    # back off, then rerun the whole transaction
    raise RuntimeError("gave up after 5 attempts")
```

(पहले वाला atomic `UPDATE ... SET interview_credits = interview_credits - 1` ज़्यादा आसान है। यह version वह retry pattern दिखाता है जो तब चाहिए जब logic को पढ़ना, decide करना, फिर लिखना हो।)

Retries एक नई problem पैदा करते हैं: **database के बाहर की कोई भी चीज़ rollback नहीं हो सकती।** अगर transaction succeed हो गया लेकिन response खो गया, तो retry दूसरा interview book कर सकता है, दूसरा email भेज सकता है, या दूसरा ElevenLabs session शुरू कर सकता है। इसका fix है **idempotency**: किसी operation को दो बार करने का असर वही हो जो एक बार करने का।

- **Idempotency keys।** Client हर logical operation के लिए एक unique key भेजता है, और server उसे काम वाले उसी transaction में record करता है:
  ```sql
  CREATE TABLE idempotency_keys (
    key         text PRIMARY KEY,
    response    jsonb,
    created_at  timestamptz NOT NULL DEFAULT now()
  );
  -- In the request's transaction:
  INSERT INTO idempotency_keys (key) VALUES ($1)
  ON CONFLICT (key) DO NOTHING
  RETURNING key;   -- no row returned: duplicate request, so return the stored response
  ```
- **Natural unique constraints।** `UNIQUE (interviewer_id, slot_start)` double-booking को नामुमकिन बना देता है, चाहे कितने भी retries हों।
- **At-least-once events को deduplicate करना।** Webhooks दोबारा deliver होते हैं, इसलिए provider का event id unique constraint के साथ store कीजिए और `ON CONFLICT (event_id) DO NOTHING` use कीजिए।
- Side effects के लिए **outbox pattern**: business change वाले उसी transaction में एक `outbox` table में row insert कीजिए ("candidate 1 को booking email भेजो")। एक अलग worker उसे भेजता है और done mark करता है। Rare cases में email फिर भी दो बार जा सकता है, इसलिए downstream call में भी idempotency key शामिल कीजिए।

:::interview[किसी operation को retry के लिए safe कैसे बनाते हैं?]
"मैं दोनों problems को अलग करता हूँ। Database के अंदर, मैं transaction को खुद retryable बनाता हूँ: उसे छोटा रखता हूँ, serialization failures और deadlocks catch करता हूँ, और backoff के साथ पूरा transaction दोबारा चलाता हूँ, क्योंकि fail हुई attempt पूरी तरह rollback हो जाती है। Network के पार, मैं operation को idempotent बनाता हूँ: client एक idempotency key भेजता है, मैं उसे काम वाले उसी transaction में unique constraint के नीचे insert करता हूँ, और duplicate request को काम दोबारा करने की बजाय stored result मिलता है। जहाँ business rule इजाज़त देता है, मैं natural unique constraints भी use करता हूँ, जैसे हर interviewer के हर slot पर एक booking, और emails या third-party API calls जैसे side effects के लिए outbox table use करता हूँ ताकि वे सिर्फ committed data से trigger हों।"
:::

:::yourwork[इसे आपके बनाए interview platform से जोड़ना]
Tern में, एक real-time voice interview platform में इस lesson की हर चीज़ मौजूद है: LiveKit जैसे providers के webhooks जो एक से ज़्यादा बार deliver हो सकते हैं, scheduling जिसमें double-booking हो सकती है, usage या credits जो खोने नहीं चाहिए, और एक resume-processing workflow जहाँ कई workers एक ही job उठा सकते हैं। Interview से पहले check कीजिए कि आपके code ने असल में क्या किया। क्या event ids पर unique constraint था? क्या workers ने `SKIP LOCKED` जैसी किसी चीज़ से jobs claim किए, या SQS जैसी queue service से (जो भी at-least-once है)? अगर code ने इन्हें handle किया था, तो confidently बताइए। अगर नहीं किया था, तो बताइए कि अब आप क्या जोड़ेंगे और क्यों। वह भी एक strong जवाब है।

क्योंकि आप MongoDB use करते हैं: single-document updates atomic होते हैं (credits field पर `$inc`, `SET x = x - 1` के बराबर है), multi-document transactions मौजूद हैं (4.0 से) लेकिन महंगे हैं, और वही idempotency patterns (event id पर unique index) सीधे लागू होते हैं।
:::

## खुद को जाँचें

:::question[ACID को हर property के fail होने के example के साथ समझाइए।]
Atomicity: interview insert करने और application का status update करने के बीच crash होने से आधा change रह जाता, और transactions उसे rollback कर देते हैं। Consistency: CHECK (ai_score BETWEEN 0 AND 100) या foreign keys जैसे constraints invalid states को reject करते हैं। Isolation: concurrent transactions एक-दूसरे का uncommitted काम नहीं देखते, इसलिए dashboard कभी ऐसा score नहीं दिखाता जो rollback हो जाए। Durability: COMMIT return होने के बाद change disk पर write-ahead log में होता है और crash में भी बचा रहता है।
:::

:::question[Dirty read, non-repeatable read और phantom read में क्या फर्क है?]
Dirty read किसी दूसरे transaction का uncommitted change देख लेता है, जो rollback हो सकता है। Postgres इसे कभी allow नहीं करता। Non-repeatable read तब होता है जब एक transaction में वही row दोबारा पढ़ने पर अलग committed value मिलती है। Phantom तब होता है जब condition वाली query दोबारा चलाने पर rows का अलग set मिलता है क्योंकि किसी दूसरे transaction ने matching rows insert या delete कर दीं। Read Committed आखिरी दोनों को allow करता है; Postgres में Repeatable Read दोनों को रोकता है।
:::

:::question[Lost update क्या है, और आप उसे कैसे रोकते हैं?]
दो transactions एक ही value पढ़ते हैं, दोनों application code में नई value compute करते हैं, और दोनों उसे लिख देते हैं, जिससे एक change दूसरे को overwrite कर देता है। उदाहरण के लिए, दो interviews दोनों 10 credits पढ़ते हैं और दोनों 9 लिखते हैं। Fixes: arithmetic को SQL में atomically कीजिए (SET credits = credits - 1), SELECT ... FOR UPDATE से row lock कीजिए, Repeatable Read use कीजिए और serialization errors पर retry कीजिए, या version column के साथ optimistic locking use कीजिए।
:::

:::question[Write skew क्या है, और Repeatable Read इसे क्यों नहीं रोकता?]
दो transactions overlapping data पढ़ते हैं, हर एक ऐसा decision लेता है जो उसके अपने snapshot पर valid है, और हर एक अलग row लिखता है, जिससे दोनों मिलकर कोई rule तोड़ देते हैं। उदाहरण: एक ही interviewer slot के लिए दो bookings, क्योंकि दोनों ने उसे खाली देखा था। Snapshot isolation सिर्फ एक ही rows पर conflicts पकड़ता है, इसलिए उसे यह पता नहीं चलता। इसे constraint (unique या exclusion), retries के साथ Serializable isolation, या पहले एक shared row lock करके रोकिए।
:::

:::question[Postgres default रूप से कौन सा isolation level use करता है, और Postgres में Repeatable Read का क्या मतलब है?]
Read Committed: हर statement को committed data का fresh snapshot दिखता है। Postgres में Repeatable Read snapshot isolation है: पूरा transaction एक ही snapshot देखता है, इसलिए यह non-repeatable reads को रोकता है और phantoms को भी, जिन्हें SQL standard allow करता। अगर आप ऐसी row update करते हैं जिसे आपके snapshot के बाद किसी और ने बदला, तो serialization error मिलती है और retry करना पड़ता है। Write skew फिर भी संभव है; सिर्फ Serializable उसे रोकता है।
:::

:::question[MVCC readers और writers को एक-दूसरे को block करने से कैसे बचाता है?]
Update overwrite करने की बजाय एक नया row version लिखता है, और हर version उन transactions को record करता है जिन्होंने उसे बनाया और expire किया। हर transaction एक snapshot के ज़रिए पढ़ता है जो तय करता है कि उसे कौन सा version दिखेगा, इसलिए readers कभी writers का इंतज़ार नहीं करते और writers कभी readers का। सिर्फ एक ही row पर दो writers एक-दूसरे को block करते हैं। पुराने versions को VACUUM साफ करता है, और लंबे समय तक खुले transactions उस cleanup में देरी करते हैं और bloat पैदा करते हैं।
:::

:::question[Optimistic vs pessimistic locking: हर एक का use कब करते हैं?]
Pessimistic locking (SELECT ... FOR UPDATE) पढ़ते समय row lock कर देता है, इसलिए दूसरे इंतज़ार करते हैं। यह credits या job queues जैसे छोटे, high-contention critical sections के लिए सही है। Optimistic locking बिना रोक-टोक पढ़ता है और सिर्फ तभी लिखता है जब version column न बदला हो; zero rows updated का मतलब conflict है, तो आप reload या retry करते हैं। यह low-contention cases के लिए और हर उस चीज़ के लिए सही है जो user के सोचने के समय या कई HTTP requests तक फैली हो, जहाँ आप lock पकड़े नहीं रह सकते।
:::

:::question[Deadlock किस वजह से होता है, और आप उसे कैसे handle करते हैं?]
दो transactions में से हर एक के पास वह lock है जो दूसरे को चाहिए, उदाहरण के लिए A ने row 1000 lock की है और उसे 1001 चाहिए, जबकि B के पास 1001 है और उसे 1000 चाहिए। Postgres deadlock_timeout के बाद cycle पकड़ता है और एक को error 40P01 के साथ abort कर देता है। मैं ज़्यादातर deadlocks को एक consistent order (sorted ids) में locks लेकर और transactions छोटे रखकर रोकता हूँ, और फिर भी abort हुए transaction को retry करता हूँ, क्योंकि deadlocks को पूरी तरह खत्म नहीं किया जा सकता।
:::

:::question[Retries को safe कैसे बनाते हैं?]
Serialization failures और deadlocks पर, backoff के साथ, हमेशा पूरे transactions retry कीजिए, कभी अकेले statements नहीं। Fail हुई attempt पूरी तरह rollback हो जाती है, इसलिए यह safe है। Database के बाहर दिखने वाले effects के लिए operation को idempotent बनाइए: काम वाले उसी transaction में unique constraint के नीचे stored idempotency key, natural unique constraints, ON CONFLICT DO NOTHING से webhook event ids को deduplicate करना, और emails और third-party calls के लिए outbox table।
:::

:::question[Database transaction के अंदर LLM API call क्यों नहीं करनी चाहिए?]
Call में कई seconds लग सकते हैं। इस दौरान transaction एक pooled connection, सारे row locks, और एक पुराना MVCC snapshot पकड़े रहता है जो VACUUM को block करता है। Load में इससे connection pool खत्म हो जाता है, दूसरी requests locks पर इंतज़ार करती हैं, और tables bloat होती हैं। External call transaction से पहले या बाद में कीजिए, या intent को outbox में record कीजिए और worker को उसे करने दीजिए।
:::

## बोलकर बताइए

1. Interview credits के लिए lost-update timeline बनाइए, फिर तीन अलग fixes बताइए और यह भी कि आप हर एक को कब चुनेंगे।
2. Double-booked interviewer वाले example से write skew समझाइए, और बताइए कि unique constraint सबसे अच्छा fix क्यों है।
3. 60 seconds से कम में समझाइए कि Postgres का default isolation level क्या guarantee करता है और क्या नहीं।
