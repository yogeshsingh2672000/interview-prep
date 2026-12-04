---
title: अपने काम को ईमानदारी से measure करना
summary: Claims को defensible numbers में बदलें। जल्दी से एक labelled sample बनाएँ, precision, recall और F1 निकालें, latency, cost, बचा हुआ समय और extraction quality measure करें, फिर ऐसे resume bullets और interview answers लिखें जो "आपने यह कैसे measure किया?" वाले सवाल पर टिके रहें।
week: 1
order: 1
minutes: 30
tags: [metrics, evals, resume, precision-recall, latency, career]
source_hash: 7fa3c6085029
---

आपके resume का हर number एक वादा है: *"मुझसे पूछिए कि यह कैसे आया, और मैं बताऊँगा।"* AI roles के interviewers इसे शब्दशः लेते हैं। "98% accuracy" पर पहला follow-up होता है "किस data पर, कैसे measure किया, और precision और recall कितना है?" यह lesson आपको इसका जवाब देने के tools देता है, और उन numbers को, जिन्हें आप defend नहीं कर सकते, ऐसे numbers से बदलने के tools देता है जिन्हें कर सकते हैं।

यह week 1 में जान-बूझकर है: नीचे वाले measurements के लिए काम पर कुछ हफ़्ते logging और labelling लगती है, तो अभी शुरू करें। Evals में और गहराई से आप [Evals: metrics](lesson:evals-metrics) और [Evals in practice](lesson:evals-in-practice) में जाएँगे।

## हर number का एक source होना चाहिए

एक defensible number के पाँच हिस्से होते हैं। Number कहीं भी जाने से पहले इन्हें एक **number card** के रूप में लिख लें:

| हिस्सा | यह किस सवाल का जवाब देता है | Example |
|---|---|---|
| **Metric** | ठीक-ठीक क्या measure किया गया? | Anomaly flag का recall |
| **Data** | किस पर, और उसे कैसे चुना गया? | 150 rules, 2024 batch से randomly sample किए गए, हाथ से labelled |
| **Method** | कैसे निकाला गया, किसने? | Validator output vs मेरे labels; 30 को एक colleague ने double-label किया |
| **Baseline** | किसके मुकाबले? | Manual review में X मिले; पिछले prompt का score Y था |
| **Caveats** | क्या चीज़ इसे ग़लत बना सकती है? | छोटा sample; ज़्यादातर items का एक ही labeller |

अगर आप card नहीं भर सकते, तो वो number अभी आपके resume के लायक नहीं है।

### Baselines

Baseline के बिना number का मतलब बहुत कम है। "93% accuracy" impressive है अगर पिछले version का score 58% था, जैसा आपके Tern वाले assessment काम में था, और मामूली है अगर हमेशा majority class predict करने से ही 92% आ जाता है। काम के baselines:

- आपके system का **पिछला version** (before/after);
- वो **manual process** जिसकी जगह इसने ली (समय, error rate);
- एक **trivial baseline**: हमेशा सबसे common class predict करना, एक keyword rule, एक छोटा model।

## जल्दी से एक labelled sample बनाना

आपको हज़ारों labels नहीं चाहिए। आपको एक **representative** sample, **साफ़ guidelines**, और इस बात का कुछ सबूत चाहिए कि labels consistent हैं।

```mermaid
flowchart LR
    A["Define the metric"] --> B["Sample real items"]
    B --> C["Write labelling guidelines"]
    C --> D["Label, double-label 20 to 30 percent"]
    D --> E["Run the system on the same items"]
    E --> F["Compute metric and margin"]
    F --> G["Write the number card"]
```

**1. असली data से randomly sample करें।** वो examples नहीं जो आपको याद हैं, वो नहीं जो काम कर गए। एक fixed seed इस्तेमाल करें (`random.Random(42).sample(items, 150)`) ताकि आप इसे reproduce कर सकें। अगर positives rare हैं (anomalies, harmful queries), तो आपको **stratified** sampling चाहिए होगी। इस पर नीचे और बात है।

**2. जानें कि sample size से आपको क्या मिलता है।** *n* items पर measure किए गए एक proportion के लिए, 95% margin of error लगभग ±1.96·√(p(1−p)/n) होता है। n = 100 पर यह **±10 points** तक है; n = 400 पर **±5**। तो "100 examples पर 87%" का असली मतलब है "लगभग 77–97%"। n हमेशा बोलकर बताएँ।

**3. Labelling से पहले labelling guidelines लिखें।** एक page: हर label की definition, हर एक के 2–3 examples, tricky edge cases और उन पर फ़ैसला कैसे करें, और एक "unsure" option। Guidelines के बिना आप भटक जाएँगे: item 140 को item 10 से अलग तरह से judge किया जाएगा।

**4. Blind label करें।** System का output देखने से *पहले* label करें, वरना आप उसी पर anchor हो जाएँगे।

**5. एक subset को double-label करें।** किसी colleague से 20–30% items अलग से label करवाएँ। Agreement निकालें, और **Cohen's kappa** भी, जो संयोग से होने वाले agreement को correct करता है। लगभग 0.6 से ऊपर काम चलाऊ है; उससे नीचे का मतलब है आपकी guidelines ambiguous हैं, तो और label करने से पहले उन्हें ठीक करें।

```python
def cohens_kappa(a: list[str], b: list[str]) -> float:
    n = len(a)
    p_observed = sum(x == y for x, y in zip(a, b)) / n
    p_chance = sum((a.count(l) / n) * (b.count(l) / n) for l in set(a) | set(b))
    return (p_observed - p_chance) / (1 - p_chance) if p_chance < 1 else 1.0

a = ["anomaly"] * 8 + ["ok"] * 32                         # labeller 1
b = ["anomaly"] * 6 + ["ok"] * 2 + ["anomaly"] * 2 + ["ok"] * 30   # labeller 2
print(cohens_kappa(a, b))   # 0.69, though raw agreement is 90%
```

**6. इसे freeze करें।** एक बार जब आप किसी set के against prompts tune कर लेते हैं, तो वो ईमानदार test नहीं रहता। Iterate करने के लिए एक **dev** set रखें और एक **test** set जिसे आप सिर्फ़ आख़िर में score करें।

## दस मिनट में precision, recall और F1

एक detector (anomaly है या नहीं) के लिए हर item चार cells में से किसी एक में आता है:

| | असल में anomalous | असल में ठीक |
|---|---|---|
| **Flagged** | True positive (TP) | False positive (FP) |
| **Flag नहीं हुआ** | False negative (FN) | True negative (TN) |

- **Precision** = TP / (TP + FP): *मैंने जो flag किया, उसमें से कितना असली था?* Low precision reviewers का समय बर्बाद करता है।
- **Recall** = TP / (TP + FN): *जो असल में था, उसमें से मैंने कितना पकड़ा?* Low recall का मतलब है anomalies बच निकलती हैं।
- **F1** = 2·P·R / (P + R): एक number जो तभी high होता है जब दोनों high हों।
- **Accuracy** = (TP + TN) / all, जो **तब बेमानी है जब एक class rare हो।**

:::example[किसी anomaly detector के लिए "98% accuracy" कुछ नहीं बताती, क्यों]
1,000 rules, जिनमें से 20 सच में anomalous हैं।

- **Detector A कभी कुछ flag नहीं करता।** TP = 0, FP = 0, FN = 20, TN = 980। Accuracy = **98%**। Recall = **0%**। यह बेकार है।
- **Detector B 30 rules flag करता है, 15 सही।** TP = 15, FP = 15, FN = 5, TN = 965। Accuracy = **98%**। Precision = **50%**, recall = **75%**, F1 = **0.60**।

Accuracy एक जैसी, systems बिल्कुल अलग। 2% positives के साथ accuracy पर आसान "ठीक" वाले cases हावी रहते हैं। इसीलिए anomaly detection के लिए "98% accuracy" सुनते ही interviewer तुरंत precision और recall पूछता है।
:::

```python
def confusion(y_true: list[bool], y_pred: list[bool]) -> dict[str, int]:
    pairs = list(zip(y_true, y_pred))
    return {
        "tp": sum(t and p for t, p in pairs),
        "fp": sum(p and not t for t, p in pairs),
        "fn": sum(t and not p for t, p in pairs),
        "tn": sum(not t and not p for t, p in pairs),
    }

def scores(c: dict[str, int]) -> dict[str, float]:
    precision = c["tp"] / (c["tp"] + c["fp"]) if c["tp"] + c["fp"] else 0.0
    recall = c["tp"] / (c["tp"] + c["fn"]) if c["tp"] + c["fn"] else 0.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    accuracy = (c["tp"] + c["tn"]) / sum(c.values())
    return {"accuracy": accuracy, "precision": precision, "recall": recall, "f1": f1}

truth = [True] * 20 + [False] * 980
detector_b = [True] * 15 + [False] * 5 + [True] * 15 + [False] * 965
print(scores(confusion(truth, detector_b)))
# {'accuracy': 0.98, 'precision': 0.5, 'recall': 0.75, 'f1': 0.6}
```

**कौन सा ज़्यादा मायने रखता है?** यह हर error की cost पर निर्भर करता है। अगर rules publish होने से पहले validator ही *एकमात्र* check है, तो छूटी हुई anomaly (FN) महँगी है, तो recall को priority दें। अगर हर flag किसी busy reviewer के पास जाता है, तो false alarms (FP) समय खाते हैं, तो precision पर नज़र रखें। बताइए कि आपने कौन सा trade-off चुना और क्यों; यही एक engineer को किसी number रटने वाले से अलग करता है।

::video{id="Kdsp6soqA7o" title="Machine Learning Fundamentals: The Confusion Matrix — StatQuest with Josh Starmer"}

:::warning[वो traps जिन पर interviewers कुरेदते हैं]
- **Spot-checks precision measure करते हैं, accuracy नहीं।** अगर आपने सिर्फ़ उन items को देखा जिन्हें system ने *flag* किया और पाया कि लगभग आधे सही थे, तो वो precision का एक rough estimate है। यह recall के बारे में कुछ नहीं बताता: आपने कभी देखा ही नहीं कि क्या छूट गया।
- **Recall के लिए positives चाहिए।** Recall सिर्फ़ असली anomalies पर निकाला जाता है। 20 positives के साथ 75% recall का margin लगभग ±19 points है।
- **Per-class numbers।** Multi-class systems (anomaly types, router classes) के लिए per-class precision और recall report करें। Average उस class को छिपा देता है जो fail हो रही है।
:::

**Rare positives: stratified shortcut।** अगर 2% rules anomalous हैं, तो random 150 में लगभग 3 anomalies होंगी, recall measure करने के लिए बहुत कम। इसकी जगह दोनों groups को अलग-अलग sample करें:

1. **Flagged** items label करें (सारे, या एक random sample) → precision, और TP का एक estimate।
2. **Unflagged** items का एक random sample label करें → miss rate, और FN का एक estimate।
3. Recall ≈ TP_est / (TP_est + FN_est)।

Example: validator 1,000 में से 60 rules flag करता है। आप सारे 60 label करते हैं और 30 असली पाते हैं, तो TP_est = 30। आप 150 random unflagged rules label करते हैं और 3 anomalies (2%) पाते हैं, तो FN_est = 0.02 × 940 ≈ 19। Recall ≈ 30 / 49 ≈ **61%**। तीन anomalies एक छोटी गिनती है, तो इसे wide margin वाले estimate के रूप में report करें, और हो सके तो और unflagged items label करें।

::video{id="vP06aMoz4v8" title="Machine Learning Fundamentals: Sensitivity and Specificity (sensitivity = recall) — StatQuest with Josh Starmer"}

## बाकी चीज़ें measure करना जिनका आप claim करते हैं

### Latency

हर stage का और end to end wall-clock time record करें, फिर **n के साथ p50 और p95** report करें। Averages slow tail को छिपा देते हैं (देखें [LLM apps in production](lesson:llm-production))। Streamed answers के लिए **TTFT** (time to first token) को total time से अलग measure करें।

```python
import asyncio, functools, statistics, time
from collections import defaultdict

TIMINGS: dict[str, list[float]] = defaultdict(list)

def timed(fn):
    """Record wall-clock seconds for every call, sync or async."""
    if asyncio.iscoroutinefunction(fn):
        @functools.wraps(fn)
        async def async_wrapper(*args, **kwargs):
            start = time.perf_counter()
            try:
                return await fn(*args, **kwargs)
            finally:
                TIMINGS[fn.__name__].append(time.perf_counter() - start)
        return async_wrapper

    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        start = time.perf_counter()
        try:
            return fn(*args, **kwargs)
        finally:
            TIMINGS[fn.__name__].append(time.perf_counter() - start)
    return wrapper

def report() -> None:
    for name, xs in TIMINGS.items():
        qs = statistics.quantiles(xs, n=100, method="inclusive")
        print(f"{name}: n={len(xs)} p50={qs[49]:.3f}s p95={qs[94]:.3f}s")

async def time_stream(stream) -> tuple[str, float, float]:
    """(text, ttft, total). Create the stream right before calling this so the clock
    includes sending the request."""
    start = time.perf_counter()
    ttft, parts = None, []
    async for chunk in stream:
        if ttft is None:
            ttft = time.perf_counter() - start
        parts.append(chunk)
    return "".join(parts), ttft, time.perf_counter() - start
```

`retrieve`, `rerank`, `generate` और अपने request handler को decorate करें, एक fixed query set चलाएँ, `report()` call करें। साफ़ बताएँ कि आपने **कहाँ** measure किया: server-side TTFT में user का network शामिल नहीं होता; client-side वो है जो user असल में महसूस करता है।

### Cost per request

Providers हर response पर token counts लौटाते हैं। हर call के input, output और cached tokens log करें, price से multiply करें, और **एक user request की सारी calls को जोड़ें** (router + rewrite + answer)। Per request cost और असली traffic पर एक monthly projection report करें, और जिस price list version का इस्तेमाल किया वो रखें।

### Throughput

**एक बताई गई concurrency पर** requests per minute या documents per hour, जो load test से या किसी बताई गई अवधि के production logs से measure किया गया हो। Note करें कि limit किस चीज़ से आई: rate limits, CPU, database।

### इंसानों का बचा हुआ समय

एक छोटी **time-and-motion study**: 5–10 असली tasks पुराने तरीके से और 5–10 नए तरीके से time करें, stopwatch या screen recording से, और बेहतर है कि एक से ज़्यादा लोग करें। Median और **unit** report करें: "per candidate" और "per batch" बिल्कुल अलग claims हैं। नए process में भी जो human time लगता है वो शामिल करें, जैसे AI के output को review करना।

### Extraction accuracy, field by field

Document extraction के लिए score को **per field** define करें, क्योंकि "document सही से extract हुआ" यह छिपा देता है कि कौन से fields fail होते हैं। Document में मौजूद हर field के लिए extraction या तो **correct** है, **wrong** है या **missing** है। "Data loss" एक vague term है; *missing-field rate* measure किया जा सकता है।

```python
def normalise(value) -> str | None:
    if value is None or str(value).strip() == "":
        return None
    return " ".join(str(value).lower().split())

def field_report(gold: list[dict], pred: list[dict], fields: list[str]) -> None:
    stats = {f: {"correct": 0, "wrong": 0, "missing": 0} for f in fields}
    for g, p in zip(gold, pred):
        for f in fields:
            truth = normalise(g.get(f))
            if truth is None:
                continue                      # field not in this document: not scored
            got = normalise(p.get(f))
            key = "missing" if got is None else "correct" if got == truth else "wrong"
            stats[f][key] += 1
    totals = {k: sum(s[k] for s in stats.values()) for k in ("correct", "wrong", "missing")}
    n = sum(totals.values())
    print(f"field accuracy {totals['correct'] / n:.1%} | missing {totals['missing'] / n:.1%} "
          f"| wrong {totals['wrong'] / n:.1%} | n={n} fields")
    for f, s in stats.items():
        print(f"  {f}: {s['correct']}/{sum(s.values())} correct, {s['missing']} missing, {s['wrong']} wrong")
```

Normalisation rules (dates, case, whitespace, "Level 7" vs "7") method का हिस्सा हैं; उन्हें लिख लें। उन values को भी गिनें जो system ने ऐसे fields के लिए निकालीं जो document में *हैं ही नहीं*, क्योंकि गढ़ी हुई values missing values से बदतर हैं।

### Router impact

एक router की value है **short-circuit हुआ हिस्सा × जिस pipeline को यह skip करता है उसकी cost − हर query पर इसकी अपनी cost**। इसका risk misroute rate है, ख़ासकर वो असली questions जिन्हें canned reply मिल गया।

```python
from collections import Counter

def router_report(y_true: list[str], y_pred: list[str]) -> None:
    pairs = Counter(zip(y_true, y_pred))
    for label in sorted(set(y_true) | set(y_pred)):
        tp = pairs[(label, label)]
        predicted = sum(v for (t, p), v in pairs.items() if p == label)
        actual = sum(v for (t, p), v in pairs.items() if t == label)
        print(f"{label:9} precision {tp / predicted if predicted else 0:.0%}  "
              f"recall {tp / actual if actual else 0:.0%}  (n={actual})")
    print("real questions given a canned reply:",
          pairs[("question", "greeting")] + pairs[("question", "harmful")])

def router_savings(class_counts: dict[str, int], pipeline_cost: float,
                   router_cost: float, monthly_queries: int) -> None:
    total = sum(class_counts.values())
    skipped = (total - class_counts["question"]) / total
    per_query = skipped * pipeline_cost - router_cost
    print(f"short-circuited {skipped:.1%} | net ${per_query:.5f}/query "
          f"| ~${per_query * monthly_queries:,.0f}/month")

# Made-up demo numbers. Use your own logs.
router_savings({"question": 8_120, "greeting": 3_410, "harmful": 270},
               pipeline_cost=0.014, router_cost=0.00008, monthly_queries=100_000)
```

## MeitY में आपका measurement plan

ये [resume review](guide:resume-review) (section 6) वाले पाँच measurements हैं। Logging इसी हफ़्ते शुरू करें; labelling 30-30 मिनट के blocks में हो सकती है।

| Measurement | Data | Output |
|---|---|---|
| DoPT validator quality | 100–200 rules, flagged/unflagged से stratified | Precision, recall, F1, per anomaly type |
| Intent router impact | 2 हफ़्ते के logged router decisions + token costs | % short-circuited, हर महीने बचाई गई net cost |
| Router accuracy | 100+ असली queries, हाथ से labelled | Per-class precision और recall; misroute हुए questions |
| OCR extraction quality | 30–50 documents, key fields हाथ से checked | Field accuracy, missing-field rate, before/after |
| Time to first token | Fixed query set, logged timings, किसी change से पहले और बाद में | n के साथ p50 और p95 TTFT |

**1. DoPT validator।** हर anomaly type की examples के साथ एक page की definition लिखें। Flagged और unflagged rules को अलग-अलग sample करें (seeded)। Validator का output देखे बिना label करें; किसी colleague से लगभग 30 double-label करवाएँ और kappa निकालें। `confusion` और `scores` को overall और per anomaly type चलाएँ। तय करें, और लिख लें, कि tool जिस तरह असल में इस्तेमाल होता है उसके हिसाब से recall ज़्यादा मायने रखता है या precision।

**2. Intent router impact।** दो हफ़्ते तक हर routing decision (class, timestamp, request ID) और हर pipeline call के token counts log करें। Short-circuit हुआ हिस्सा और average pipeline cost निकालें, फिर `router_savings`। अवधि और n report करें।

**3. Router accuracy।** 100+ logged queries randomly sample करें, उन्हें खुद (blind) label करें, `router_report` चलाएँ। Interviewer के लिए headline number है **कितने असली questions को canned reply मिला**।

**4. OCR extraction quality।** 30–50 documents चुनें जो आपके असली formats cover करें (scans, digital PDFs, tables)। Key fields हाथ से एक gold file में भरें। `field_report` चलाएँ। अगर आप कुछ बदलते हैं (OCR engine, preprocessing, prompt), तो **उन्हीं** documents पर दोबारा चलाएँ और before → after report करें।

**5. TTFT।** 30–50 representative queries का एक set fix करें। `time_stream` से हर query का TTFT और total time log करें। एक change करें, मिलती-जुलती conditions में वही set फिर से चलाएँ, और पहले और बाद का p50 और p95 report करें।

:::yourwork[यह आपके resume पर किसकी जगह लेता है]
98% anomaly figure और "40% less data loss" वाला claim resume से तब तक बाहर हैं जब तक measurements 1 और 4 से असली numbers न मिलें। अगर validator का नतीजा, मान लीजिए, 60% precision और 70% recall आता है, तो वो एक **अच्छी** interview story है: एक मुश्किल problem, ईमानदारी से measured, और साफ़ next step के साथ। आपकी सबसे मज़बूत line पहले से इन rules को follow करती है: Braintrust evals के साथ 58% → 93% assessment accuracy। उसका number card भी भरें (eval-set size, "accuracy" का मतलब क्या था, scorer type), क्योंकि interviewers सबसे पहले उसी को खोदेंगे ([project defense](guide:project-defense), Part C)।
:::

## Measurement से resume bullet तक

**Formula:** strong verb + आपने क्या बनाया + कैसे + measured result + context (data, baseline)।

| Weak | Strong (अपने असली numbers भरें) |
|---|---|
| Improved anomaly detection accuracy to 98% | Built an LLM validator that flags anomalies in DoPT Recruitment Rules; on [N] hand-labelled rules it reached [P]% precision and [R]% recall |
| Optimised RAG costs | Added an intent router to a conversational RAG assistant that answered [S]% of messages without retrieval, cutting estimated LLM spend by [X]% over [N] queries |
| Made responses faster | Cut p50 time-to-first-token from [A] s to [B] s (p95 [C] → [D] s, n = [N]) by streaming responses and running [which] LLM calls in parallel |

अगर कोई bracket खाली रह जाए, तो वो bullet नहीं जाएगा।

## "आपने यह कैसे measure किया?" का जवाब देना

Number card को अपना structure बनाएँ: **definition → data → method → result → caveat।** तीस seconds, कोई हिचक नहीं, कोई बढ़ा-चढ़ाकर बात नहीं।

:::interview[Model answer: "आपने validator की quality कैसे measure की?"]
"मैंने accuracy की जगह precision और recall measure किए, क्योंकि anomalies rare हैं: एक validator जो कभी कुछ flag नहीं करता, उसकी भी accuracy high आएगी। मैंने एक fixed seed के साथ [N] rules sample किए, flagged और unflagged sets से अलग-अलग क्योंकि positives rare थे, और हर anomaly type की एक page की definition के हिसाब से उन्हें label किया, validator का output देखे बिना। एक colleague ने उनमें से [M] को double-label किया, और हमारा kappa [K] था। Validator को [P]% precision और [R]% recall मिला। हमारे लिए recall ज़्यादा मायने रखता था, क्योंकि छूटी हुई anomaly बिना review के निकल जाती है, जबकि false alarm से reviewer का बस एक मिनट जाता है। मुख्य caveat sample size है: recall [संख्या] positives पर टिका है, तो यह लगभग plus या minus [margin] points है। Next step है और unflagged rules label करना।"
:::

## ईमानदारी practical choice भी क्यों है

बढ़ा-चढ़ाकर बताए गए numbers एक तय तरीके से fail होते हैं। Interviewer एक follow-up पूछता है, आप जवाब नहीं दे पाते, और उसी पल से वो आपकी कही **हर बात** को कम आँकने लगता है, आपके असली results को भी। बाकी background checks और reference calls पकड़ लेते हैं। Measured numbers, चाहे मामूली हों, उल्टा करते हैं: हर follow-up जिसका आप अच्छा जवाब देते हैं, भरोसा बढ़ाता है। और measure करने का काम ही आपको किसी भी गढ़े हुए number से बेहतर interview stories देता है।

## खुद को जाँचें

:::question[किसी anomaly detector के लिए accuracy misleading क्यों है?]
जब anomalies rare होती हैं, तो accuracy पर आसान negatives हावी रहते हैं। अगर 2% items anomalous हैं, तो एक detector जो कभी कुछ flag नहीं करता, zero recall के साथ भी 98% accuracy score करता है। Precision और recall सिर्फ़ flagged items और असली anomalies को देखते हैं, इसलिए वो दिखाते हैं कि detector असल में काम करता है या नहीं।
:::

:::question[Precision और recall को आसान शब्दों में define करें।]
Precision: मैंने जो कुछ flag किया, उसमें से कितना सच में problem था। Recall: सारी असली problems में से मैंने कितनी पकड़ीं। Low precision false alarms पर reviewers का समय बर्बाद करता है; low recall असली problems को निकल जाने देता है। F1 दोनों को combine करता है और तभी high होता है जब दोनों high हों।
:::

:::question[आपने flagged items spot-check किए और लगभग आधे सही निकले। आपने क्या measure किया?]
Precision का एक rough estimate, लगभग 50%, उतने items पर जितने मैंने check किए। यह recall के बारे में कुछ नहीं बताता, क्योंकि मैंने कभी देखा ही नहीं कि system ने क्या flag नहीं किया। Recall पाने के लिए मुझे unflagged items का एक random sample भी label करना होगा और उनमें छिपी anomalies गिननी होंगी।
:::

:::question[एक labelled sample कितना बड़ा होना चाहिए?]
यह इस पर निर्भर करता है कि मुझे कितनी precision चाहिए। किसी proportion के लिए 95% margin लगभग ±1.96·√(p(1−p)/n) होता है: 100 items पर लगभग ±10 points और 400 पर ±5। Recall के लिए असली positives की संख्या मायने रखती है, इसलिए rare classes के लिए मैं flagged और unflagged groups को अलग-अलग sample करता हूँ। Number के साथ मैं हमेशा n बताता हूँ।
:::

:::question[Double-label क्यों करें, और Cohen's kappa क्या है?]
Double-labelling यह check करता है कि labels खुद भरोसेमंद हैं: अगर दो लोग बहुत असहमत हैं, तो guidelines ambiguous हैं और उन पर बना कोई भी metric कमज़ोर है। Cohen's kappa संयोग से होने वाले agreement को correct करने के बाद agreement measure करता है, इसलिए जब एक label हावी हो तो यह raw percent agreement से ज़्यादा ईमानदार है। लगभग 0.6 से ऊपर आमतौर पर काम चलाऊ है; उससे नीचे, मैं पहले guidelines ठीक करता हूँ।
:::

:::question[आप एक intent router से होने वाली cost saving कैसे measure करेंगे?]
मैं एक fixed अवधि में हर routing decision और हर pipeline call की token cost log करूँगा। Per query saving है short-circuit हुआ हिस्सा × average pipeline cost, minus router की अपनी cost, जो हर query पर लगती है। मैं एक sample label करके यह भी measure करूँगा कि असली questions कितनी बार misroute हुए, क्योंकि ऐसी saving का ज़्यादा मोल नहीं जो असली questions को गिरा दे।
:::

:::question[OCR-based extraction के लिए extraction quality कैसे measure करते हैं?]
Field by field, असली documents के हाथ से checked sample पर। किसी document में मौजूद हर field के लिए output correct, wrong या missing होता है। मैं overall field accuracy, missing-field rate, wrong-value rate और per-field numbers report करता हूँ, documented normalisation rules के साथ। किसी improvement के लिए, मैं उन्हीं documents को पहले और बाद में चलाता हूँ।
:::

:::question[Number वाले resume bullet को defensible क्या बनाता है?]
मैं metric की definition, जिस data पर measure हुआ और उसे कैसे sample किया गया, method, baseline, और मुख्य caveat बता सकूँ। Bullet खुद इस क्रम में होता है: verb, क्या, कैसे, measured result, context। अगर interview में मैं इनमें से कोई भी बात नहीं समझा सकता, तो वो number resume पर नहीं जाता।
:::

:::question[सिर्फ़ average नहीं, p95 latency क्यों report करें?]
Latency की tail लंबी होती है, तो average उन slow requests को छिपा देता है जिनकी users असल में शिकायत करते हैं। p50 typical experience दिखाता है और p95 बुरा case। मैं दोनों sample size के साथ report करता हूँ, और streamed responses के लिए TTFT को total time से अलग measure करता हूँ।
:::

## बोलकर बताइए

1. 1,000-rules वाले example से, एक मिनट से कम में समझाइए कि DoPT validator के लिए "98% accuracy" बेमानी क्यों है।
2. Tern के 58% → 93% result के लिए "आपने यह कैसे measure किया?" का जवाब definition → data → method → result → caveat से दीजिए। जहाँ कोई detail अभी नहीं पता, उसे notice कीजिए और जाकर पता कीजिए।
3. समझाइए कि जब सिर्फ़ 2% rules anomalous हों तो आप recall का estimate कैसे लगाएँगे।
