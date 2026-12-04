---
title: Measuring Your Work Honestly
summary: Turn claims into defensible numbers. Build a labelled sample fast, compute precision, recall and F1, measure latency, cost, time saved and extraction quality, then write resume bullets and interview answers that survive "how did you measure that?"
week: 1
order: 1
minutes: 30
tags: [metrics, evals, resume, precision-recall, latency, career]
---

Every number on your resume is a promise: *"Ask me how I got this, and I'll tell you."* Interviewers for AI roles take that literally. The first follow-up to "98% accuracy" is "on what data, measured how, and what's the precision and recall?" This lesson gives you the tools to answer, and to replace numbers you can't defend with ones you can.

It's week 1 for a reason: the measurements below take a few weeks of logging and labelling at work, so start now. You'll go deeper into evals in [Evals: metrics](lesson:evals-metrics) and [Evals in practice](lesson:evals-in-practice).

## Every number needs a source

A defensible number has five parts. Write them down as a **number card** before the number goes anywhere:

| Part | Question it answers | Example |
|---|---|---|
| **Metric** | What exactly was measured? | Recall of the anomaly flag |
| **Data** | On what, and how was it chosen? | 150 rules, randomly sampled from the 2024 batch, hand-labelled |
| **Method** | How was it computed, by whom? | Validator output vs my labels; 30 double-labelled by a colleague |
| **Baseline** | Compared with what? | Manual review found X; previous prompt scored Y |
| **Caveats** | What could make it wrong? | Small sample; one labeller for most items |

If you can't fill in a card, the number isn't ready for your resume.

### Baselines

A number without a baseline means little. "93% accuracy" is impressive if the previous version scored 58%, as your Tern assessment work did, and unremarkable if always predicting the majority class gets 92%. Useful baselines:

- the **previous version** of your system (before/after);
- the **manual process** it replaced (time, error rate);
- a **trivial baseline**: always predict the most common class, a keyword rule, a smaller model.

## Building a labelled sample, fast

You don't need thousands of labels. You need a **representative** sample, **clear guidelines**, and some evidence the labels are consistent.

```mermaid
flowchart LR
    A["Define the metric"] --> B["Sample real items"]
    B --> C["Write labelling guidelines"]
    C --> D["Label, double-label 20 to 30 percent"]
    D --> E["Run the system on the same items"]
    E --> F["Compute metric and margin"]
    F --> G["Write the number card"]
```

**1. Sample randomly from real data.** Not the examples you remember, not the ones that worked. Use a fixed seed (`random.Random(42).sample(items, 150)`) so you can reproduce it. If positives are rare (anomalies, harmful queries), you'll need **stratified** sampling. More on that below.

**2. Know what a sample size buys you.** For a proportion measured on *n* items, the rough 95% margin of error is ±1.96·√(p(1−p)/n). At n = 100 that's up to **±10 points**; at n = 400, **±5**. So "87% on 100 examples" really means "roughly 77–97%". Say the n out loud.

**3. Write labelling guidelines before labelling.** One page: the definition of each label, 2–3 examples of each, the tricky edge cases and how to decide them, and an "unsure" option. Without guidelines you'll drift: item 140 gets judged differently from item 10.

**4. Label blind.** Label *before* looking at the system's output, or you'll anchor on it.

**5. Double-label a subset.** Have a colleague label 20–30% of items independently. Compute agreement, and **Cohen's kappa**, which corrects for agreement by chance. Above roughly 0.6 is workable; below that, your guidelines are ambiguous, so fix them before labelling more.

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

**6. Freeze it.** Once you tune prompts against a set, it stops being an honest test. Keep a **dev** set for iterating and a **test** set you only score at the end.

## Precision, recall and F1 in ten minutes

For a detector (anomaly or not), every item lands in one of four cells:

| | Actually anomalous | Actually fine |
|---|---|---|
| **Flagged** | True positive (TP) | False positive (FP) |
| **Not flagged** | False negative (FN) | True negative (TN) |

- **Precision** = TP / (TP + FP): *of what I flagged, how much was real?* Low precision wastes reviewers' time.
- **Recall** = TP / (TP + FN): *of what was really there, how much did I catch?* Low recall means anomalies slip through.
- **F1** = 2·P·R / (P + R): one number that's high only when both are.
- **Accuracy** = (TP + TN) / all, which is **meaningless when one class is rare.**

:::example[Why "98% accuracy" says nothing about an anomaly detector]
1,000 rules, 20 of them truly anomalous.

- **Detector A never flags anything.** TP = 0, FP = 0, FN = 20, TN = 980. Accuracy = **98%**. Recall = **0%**. It's useless.
- **Detector B flags 30 rules, 15 correctly.** TP = 15, FP = 15, FN = 5, TN = 965. Accuracy = **98%**. Precision = **50%**, recall = **75%**, F1 = **0.60**.

Same accuracy, completely different systems. With 2% positives, accuracy is dominated by the easy "fine" cases. That's why an interviewer hearing "98% accuracy" for anomaly detection asks for precision and recall immediately.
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

**Which one matters more?** It depends on the cost of each error. If the validator is the *only* check before rules are published, a missed anomaly (FN) is expensive, so prioritise recall. If every flag goes to a busy reviewer, false alarms (FP) cost time, so watch precision. Say which trade-off you chose and why; that's what separates an engineer from someone quoting a number.

::video{id="Kdsp6soqA7o" title="Machine Learning Fundamentals: The Confusion Matrix — StatQuest with Josh Starmer"}

:::warning[Traps interviewers probe]
- **Spot-checks measure precision, not accuracy.** If you looked only at items the system *flagged* and found about half were right, that's a rough precision estimate. It says nothing about recall: you never looked at what it missed.
- **Recall needs positives.** Recall is computed only over real anomalies. With 20 positives, a 75% recall has a margin of about ±19 points.
- **Per-class numbers.** For multi-class systems (anomaly types, router classes), report per-class precision and recall. An average hides the class that fails.
:::

**Rare positives: the stratified shortcut.** If 2% of rules are anomalous, a random 150 contains about 3 anomalies, too few to measure recall. Sample the two groups separately instead:

1. Label **flagged** items (all of them, or a random sample) → precision, and an estimate of TP.
2. Label a random sample of **unflagged** items → the miss rate, and an estimate of FN.
3. Recall ≈ TP_est / (TP_est + FN_est).

Example: the validator flags 60 of 1,000 rules. You label all 60 and find 30 real, so TP_est = 30. You label 150 random unflagged rules and find 3 anomalies (2%), so FN_est = 0.02 × 940 ≈ 19. Recall ≈ 30 / 49 ≈ **61%**. Three anomalies is a small count, so report it as an estimate with a wide margin, and label more unflagged items if you can.

::video{id="vP06aMoz4v8" title="Machine Learning Fundamentals: Sensitivity and Specificity (sensitivity = recall) — StatQuest with Josh Starmer"}

## Measuring the other things you claim

### Latency

Record wall-clock time per stage and end to end, then report **p50 and p95 with n**. Averages hide the slow tail (see [LLM apps in production](lesson:llm-production)). For streamed answers, measure **TTFT** (time to first token) separately from total time.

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

Decorate `retrieve`, `rerank`, `generate` and your request handler, run a fixed query set, call `report()`. Be clear about **where** you measured: server-side TTFT excludes the user's network; client-side is what they actually feel.

### Cost per request

Providers return token counts on every response. Log input, output and cached tokens per call, multiply by the price, and **sum over all calls in one user request** (router + rewrite + answer). Report cost per request and a monthly projection at real traffic, and keep the price list version you used.

### Throughput

Requests per minute or documents per hour **at a stated concurrency**, measured with a load test or from production logs over a stated period. Note what limited it: rate limits, CPU, the database.

### Time saved for humans

A quick **time-and-motion study**: time 5–10 real tasks done the old way and 5–10 the new way, with a stopwatch or screen recording, ideally by more than one person. Report the median and **the unit**: "per candidate" and "per batch" are very different claims. Include the human time the new process still needs, like reviewing the AI's output.

### Extraction accuracy, field by field

For document extraction, define the score **per field**, because "the document was extracted correctly" hides which fields fail. For each field that exists in the document, the extraction is **correct**, **wrong** or **missing**. "Data loss" is a vague term; *missing-field rate* is a measurable one.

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

Normalisation rules (dates, case, whitespace, "Level 7" vs "7") are part of the method; write them down. Also count values the system extracted for fields that *aren't* in the document, since invented values are worse than missing ones.

### Router impact

A router's value is **share short-circuited × cost of the pipeline it skips − its own cost on every query**. Its risk is the misroute rate, especially real questions that got a canned reply.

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

## Your measurement plan at MeitY

These are the five measurements from [the resume review](guide:resume-review) (section 6). Start the logging this week; labelling can happen in 30-minute blocks.

| Measurement | Data | Output |
|---|---|---|
| DoPT validator quality | 100–200 rules, stratified by flagged/unflagged | Precision, recall, F1, per anomaly type |
| Intent router impact | 2 weeks of logged router decisions + token costs | % short-circuited, net cost saved per month |
| Router accuracy | 100+ real queries, hand-labelled | Per-class precision and recall; questions misrouted |
| OCR extraction quality | 30–50 documents, key fields hand-checked | Field accuracy, missing-field rate, before/after |
| Time to first token | Fixed query set, logged timings, before and after a change | p50 and p95 TTFT with n |

**1. DoPT validator.** Write a one-page definition of each anomaly type with examples. Sample flagged and unflagged rules separately (seeded). Label without looking at the validator's output; have a colleague double-label about 30 and compute kappa. Run `confusion` and `scores` overall and per anomaly type. Decide, and write down, whether recall or precision matters more for how the tool is actually used.

**2. Intent router impact.** Log every routing decision (class, timestamp, request ID) and the token counts of each pipeline call for two weeks. Compute the short-circuited share and the average pipeline cost, then `router_savings`. Report the period and n.

**3. Router accuracy.** Randomly sample 100+ logged queries, label them yourself (blind), run `router_report`. The headline number for an interviewer is **how many real questions got a canned reply**.

**4. OCR extraction quality.** Pick 30–50 documents covering your real formats (scans, digital PDFs, tables). Hand-fill the key fields into a gold file. Run `field_report`. If you change something (OCR engine, preprocessing, prompt), re-run on the **same** documents and report before → after.

**5. TTFT.** Fix a set of 30–50 representative queries. Log TTFT and total time per query with `time_stream`. Make one change, run the same set again under similar conditions, and report p50 and p95 before and after.

:::yourwork[What this replaces on your resume]
The 98% anomaly figure and the "40% less data loss" claim are off the resume until measurements 1 and 4 give you real numbers. If the validator comes out at, say, 60% precision and 70% recall, that's a **good** interview story: a hard problem, honestly measured, with a clear next step. Your strongest line already follows these rules: 58% → 93% assessment accuracy with Braintrust evals. Fill in its number card too (eval-set size, what "accuracy" meant, scorer type), because it will be the first thing interviewers dig into ([project defense](guide:project-defense), Part C).
:::

## From measurement to resume bullet

**Formula:** strong verb + what you built + how + measured result + context (data, baseline).

| Weak | Strong (fill in your real numbers) |
|---|---|
| Improved anomaly detection accuracy to 98% | Built an LLM validator that flags anomalies in DoPT Recruitment Rules; on [N] hand-labelled rules it reached [P]% precision and [R]% recall |
| Optimised RAG costs | Added an intent router to a conversational RAG assistant that answered [S]% of messages without retrieval, cutting estimated LLM spend by [X]% over [N] queries |
| Made responses faster | Cut p50 time-to-first-token from [A] s to [B] s (p95 [C] → [D] s, n = [N]) by streaming responses and running [which] LLM calls in parallel |

If a bracket stays empty, the bullet doesn't ship.

## Answering "how did you measure that?"

Use the number card as your structure: **definition → data → method → result → caveat.** Thirty seconds, no hedging, no inflation.

:::interview[Model answer: "How did you measure the validator's quality?"]
"I measured precision and recall rather than accuracy, because anomalies are rare: a validator that never flags anything would still score high accuracy. I sampled [N] rules with a fixed seed, separately from the flagged and unflagged sets because positives were rare, and labelled them against a one-page definition of each anomaly type, without looking at the validator's output. A colleague double-labelled [M] of them, and our kappa was [K]. The validator got [P]% precision and [R]% recall. For us recall mattered more, because a missed anomaly goes unreviewed, while a false alarm only costs a reviewer a minute. The main caveat is sample size: recall rests on [number] positives, so it's roughly plus or minus [margin] points. The next step is labelling more unflagged rules."
:::

## Why honesty is also the practical choice

Inflated numbers fail in a predictable way. The interviewer asks one follow-up, you can't answer it, and from that moment they discount **everything** you've said, including your real results. Background checks and reference calls catch the rest. Measured numbers, even modest ones, do the opposite: each follow-up you answer well builds trust. And the act of measuring gives you better interview stories than any made-up number could.

## Check yourself

:::question[Why is accuracy misleading for an anomaly detector?]
When anomalies are rare, accuracy is dominated by the easy negatives. If 2% of items are anomalous, a detector that never flags anything scores 98% accuracy with zero recall. Precision and recall look only at the flagged items and the real anomalies, so they show whether the detector actually works.
:::

:::question[Define precision and recall in plain words.]
Precision: of everything I flagged, how much was really a problem. Recall: of all the real problems, how many I caught. Low precision wastes reviewers' time on false alarms; low recall lets real problems slip through. F1 combines them and is high only when both are.
:::

:::question[You spot-checked flagged items and about half were correct. What did you measure?]
A rough estimate of precision, about 50%, on however many items I checked. It says nothing about recall, because I never looked at what the system didn't flag. To get recall I'd also need to label a random sample of unflagged items and count the anomalies hidden there.
:::

:::question[How big does a labelled sample need to be?]
It depends on the precision I need. For a proportion, the rough 95% margin is ±1.96·√(p(1−p)/n): about ±10 points at 100 items and ±5 at 400. For recall, what matters is the number of real positives, so for rare classes I sample the flagged and unflagged groups separately. I always report n with the number.
:::

:::question[Why double-label, and what is Cohen's kappa?]
Double-labelling checks that the labels themselves are reliable: if two people disagree a lot, the guidelines are ambiguous and any metric built on them is shaky. Cohen's kappa measures agreement after correcting for the agreement you'd get by chance, so it's more honest than raw percent agreement when one label dominates. Above roughly 0.6 is usually workable; below that, I fix the guidelines first.
:::

:::question[How would you measure the cost saving of an intent router?]
I'd log every routing decision and the token cost of each pipeline call over a fixed period. The saving per query is share short-circuited × average pipeline cost, minus the router's own cost, which is paid on every query. I'd also label a sample to measure how often real questions were misrouted, because a saving that drops real questions isn't worth much.
:::

:::question[How do you measure extraction quality for OCR-based extraction?]
Field by field, on a hand-checked sample of real documents. For each field present in a document, the output is correct, wrong or missing. I report overall field accuracy, the missing-field rate, the wrong-value rate and per-field numbers, using documented normalisation rules. For an improvement, I re-run the same documents before and after.
:::

:::question[What makes a resume bullet with a number defensible?]
I can state the metric's definition, the data it was measured on and how that was sampled, the method, the baseline, and the main caveat. The bullet itself follows verb, what, how, measured result, context. If I can't explain any of those in an interview, the number doesn't go on the resume.
:::

:::question[Why report p95 latency and not just the average?]
Latency has a long tail, so the average hides the slow requests users actually complain about. p50 shows the typical experience and p95 shows the bad case. I report both with the sample size, and measure TTFT separately from total time for streamed responses.
:::

## Say it out loud

1. Explain why "98% accuracy" is meaningless for the DoPT validator, using the 1,000-rules example, in under a minute.
2. Answer "how did you measure that?" for the 58% → 93% Tern result using definition → data → method → result → caveat. Where you don't know a detail yet, notice it and go find out.
3. Walk through how you'd estimate recall when only 2% of rules are anomalous.
