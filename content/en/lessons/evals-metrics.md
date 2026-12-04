---
title: "Evals I: Datasets and Metrics"
summary: Build a golden dataset and compute the metrics interviewers expect (retrieval, classification and generation) by hand and in code, and know how many examples a claimed improvement really needs.
week: 8
order: 1
minutes: 45
tags: [evals, metrics, precision-recall, retrieval-metrics, statistics]
---

Evals are your strongest area: the 58% → 93% story is the best line on your resume. This lesson makes the foundations bulletproof, so you can do the arithmetic on a whiteboard and explain *why* a metric is the right one. [Evals in Practice](lesson:evals-in-practice) covers the workflow: LLM judges, CI and online signals.

## Why evals

LLM systems fail in ways normal tests don't catch. The same input gives different outputs, a prompt fix for one case quietly breaks three others, and "it looks better" is an opinion. Evals turn opinions into numbers you can compare:

- **Regression safety:** every prompt, model, chunking or retrieval change gets checked against the same cases.
- **Decisions:** "Can we switch to the cheaper model?" becomes a measurable question.
- **Credibility:** every number on your resume needs a dataset, a metric and a method behind it. See [Honest Metrics](lesson:honest-metrics).

## Offline vs online evals

| | Offline | Online |
|---|---|---|
| Data | A fixed, labelled dataset | Live production traffic |
| When | Before shipping, on every change, in CI | After shipping, continuously |
| Strengths | Reproducible, comparable, cheap to iterate on | Real users, real distribution, real outcomes |
| Weaknesses | Only as good as the dataset; drifts away from reality | Noisy, delayed, usually no ground truth |
| Examples | Recall@5 on 100 golden queries; judge-scored faithfulness | Thumbs up/down, edit rate, escalations, A/B tests |

You need both: offline evals gate changes, online signals tell you what offline evals are missing, and production failures feed back into the dataset.

## Building a golden dataset

### Sources, best first

1. **Real production inputs**, sampled across segments (languages, user types, intents) and de-identified. Nothing else captures how users actually phrase things.
2. **Known failures:** bug reports, thumbs-down responses, escalations.
3. **Expert-written cases:** domain experts write questions and the correct answers.
4. **Synthetic cases:** an LLM generates questions from your documents. This is useful for coverage, but **a human must review every one**, because synthetic questions tend to be easier and more literal than real ones.
5. **Adversarial cases:** prompt injection, out-of-scope questions, abuse, empty and huge inputs.

### Size

- **20–50 examples** is enough to *find* failure modes and iterate.
- **100–300 or more** is needed to *decide* between variants with reasonable confidence (see the statistics section below).
- What matters is examples **per segment**. If you have 200 examples but only 12 are in Hindi, you know very little about Hindi.

### Labelling guidelines

Write them down before labelling, or two labellers will disagree and you won't know whether the model or the labels are wrong:

- A **definition** of each label, with 2–3 examples of each, including borderline ones.
- **Edge-case rules**: "if a rule is ambiguous but not contradictory, label it *not anomalous*".
- **Double-label a subset** (say 20%) with two people and measure agreement with Cohen's kappa. Low agreement means the task definition is unclear, which is worth knowing before blaming the model.
- **Version the dataset.** Never silently edit labels; log what changed and why.

### Coverage checklist

- Every intent or category, in realistic proportions **plus** oversampled rare but important cases.
- Easy, medium and hard examples.
- Every language and input format (Hindi, English, mixed, scanned).
- **Unanswerable questions**, where the right behaviour is to abstain.
- Multi-turn conversations, if the product is a chat.
- Adversarial inputs.

```json
{"id": "q-041", "input": "and for SC candidates?",
 "history": [{"role": "user", "content": "What is the age limit for the ASO post?"}],
 "expected_answer": "The upper age limit is relaxed by 5 years for SC candidates.",
 "relevant_sources": [{"doc_id": "rr-2019-aso", "section": "Schedule col. 5"}],
 "tags": ["multi-turn", "english", "eligibility"], "source": "prod-sample-2026-12", "notes": ""}
```

## Retrieval metrics, with worked numbers

Take one query whose relevant documents are **R = {d2, d5, d9}**. The retriever returns the top 5: **[d7, d2, d4, d5, d1]**. So the relevant documents sit at ranks 2 and 4, and d9 was missed.

**Precision@k:** what fraction of the top k is relevant?
P@5 = 2/5 = **0.40**, and P@1 = 0/1 = **0**.

**Recall@k:** what fraction of all relevant documents appears in the top k?
R@5 = 2/3 = **0.67**.

**Hit rate@k** (or success@k): is *at least one* relevant document in the top k? (1 or 0, then averaged over queries.)
Hit@5 = **1**, and Hit@1 = **0**.

**Reciprocal rank (RR):** 1 / (rank of the *first* relevant document). Here that's rank 2, so RR = **0.5**. **MRR** averages RR over queries: with three queries at RR 0.5, 1 and 0, MRR = **0.5**.

**nDCG@k** (normalised discounted cumulative gain) rewards putting relevant documents *higher*, and supports graded relevance:

- DCG@k = Σ over positions i of rel_i / log2(i + 1), with positions starting at 1.
- nDCG = DCG / IDCG, where IDCG is the DCG of the ideal ordering.

With binary relevance:
DCG = 1/log2(3) + 1/log2(5) = 0.631 + 0.431 = 1.062.
The ideal ordering puts all three relevant documents at positions 1–3: IDCG = 1 + 0.631 + 0.5 = 2.131.
**nDCG@5 = 1.062 / 2.131 = 0.498.**

With graded relevance (d5 = 3 highly relevant, d9 = 2, d2 = 1):
DCG = 1/log2(3) + 3/log2(5) = 1.923. IDCG = 3 + 2/log2(3) + 1/2 = 4.762.
**nDCG@5 = 0.404.** It's lower, because the *most* relevant document is at rank 4, not rank 1. (Some definitions use 2^rel − 1 as the gain. Say which one you use.)

| Metric | Answers | Use it when |
|---|---|---|
| Recall@k | Did the evidence make it into the context? | The main RAG retrieval metric; k = how many chunks you send |
| Precision@k | How much noise is in the context? | The context budget is tight, or distractors hurt answers |
| Hit rate@k | Did we get at least one useful chunk? | Each question has a single relevant source |
| MRR | How high is the first good result? | One good result is enough; evaluating rerankers |
| nDCG@k | Is the whole ranking good, including graded relevance? | Order matters (lost in the middle); graded labels exist |

:::warning[Retrieval-metric traps interviewers probe]
- **Precision@k has a ceiling.** If a query has only one relevant document, the best possible P@5 is 0.2. Averaging P@5 over queries with different numbers of relevant documents mixes those ceilings, so for RAG, lead with recall@k and MRR.
- **Count what is relevant, not what was retrieved.** If three overlapping chunks all cover the same gold passage, that's one relevant item found, not three. Otherwise recall can exceed 1, and overlapping chunkers look better than they are.
- **Say which k.** "Recall 0.9" means nothing without k. Use the k you actually put in the prompt.
:::

## Classification metrics: where accuracy lies

For any yes/no classifier (an anomaly detector, a router class, an LLM judge), count four outcomes:

| | Predicted positive | Predicted negative |
|---|---|---|
| **Actually positive** | True positive (TP) | False negative (FN), a miss |
| **Actually negative** | False positive (FP), a false alarm | True negative (TN) |

- **Precision** = TP / (TP + FP): when it flags something, how often is it right?
- **Recall** (sensitivity) = TP / (TP + FN): of the real positives, how many did it catch?
- **F1** = 2 × P × R / (P + R): the harmonic mean, which is low if *either* one is low.
- **Accuracy** = (TP + TN) / total: and here's the trap.

::video{id="Kdsp6soqA7o" title="Machine Learning Fundamentals: The Confusion Matrix — StatQuest with Josh Starmer"}

:::example[The DoPT validator and the 98% trap]
Suppose 1,000 Recruitment Rules documents, of which **2% (20) actually contain an anomaly**.

**Validator A always says "no anomaly":** TP = 0, FP = 0, FN = 20, TN = 980.
Accuracy = **98%**. Recall = **0%**. It's useless, and it scores 98%.

**Validator B** flags 40 documents, of which 15 are real anomalies: TP = 15, FP = 25, FN = 5, TN = 955.
Accuracy = 970 / 1,000 = **97%**, *lower* than the useless one.
Precision = 15 / 40 = **37.5%**. Recall = 15 / 20 = **75%**. F1 = **0.50**.

Validator B is genuinely useful: it catches three out of four anomalies, at the cost of reviewers checking 25 false alarms. Accuracy ranks it *below* a validator that does nothing. **With class imbalance, accuracy measures the class balance, not the model.** This is exactly why the "98% accuracy" on the old resume had to go.
:::

**Which error matters more for the DoPT validator?** Think about the workflow, and confirm it with the people who use it:

- A **false negative** means an anomalous rule goes unflagged. It might get notified with an error, leading to wrong eligibility, legal challenges and rework later. That's expensive.
- A **false positive** means a reviewer spends a few minutes confirming a non-issue. That's cheap, *unless* there are so many that reviewers start ignoring the flags (alert fatigue).

So **prioritise recall**, while keeping precision high enough that flags stay credible. Report both numbers, never accuracy alone. If you need one number, use **F2**, a version of F-beta that weights recall more heavily than precision. Tune the threshold or the prompt by looking at the trade-off curve, not a single point.

**Multi-class (the intent router).** Compute precision and recall *per class*. **Macro-averaging** takes the mean over classes, so each class counts equally and rare classes matter. **Micro-averaging** pools all decisions, so it's dominated by the common class. For the greeting / harmful / question router, the numbers that matter are **recall on "question"** (a real question misrouted as a greeting gets no answer) and **recall on "harmful"**. Precision on "greeting" matters for the same reason: every false "greeting" is a user's question answered with a canned reply.

:::yourwork[DoPT validator: the measurement plan]
The resume review asks you to label 100–200 rules by hand and compute precision, recall and F1. Make that interview-proof: write labelling guidelines first (what counts as an anomaly, with examples of each type), double-label 20–30 rules to check agreement, report per anomaly type as well as overall, and decide in advance, with the users, whether recall or precision matters more. Then you can answer "how do you know it works?" with a dataset, a method and a trade-off. That's worth more than any single percentage.
:::

## Generation metrics

| Metric | Question it answers | How to compute | Needs a reference answer? |
|---|---|---|---|
| **Faithfulness / groundedness** | Is every claim supported by the retrieved context? | Split the answer into claims; check each against the context with an LLM judge or an entailment model. Score = supported claims / all claims | No (needs the context) |
| **Answer relevance** | Does it actually address the question? | Judge with a rubric | No |
| **Correctness** | Does it match the known right answer? | Exact match or token F1 for short answers; a judge with the reference for longer ones ("contains the key facts, contradicts none") | Yes |
| **Context relevance** | Was the retrieved context on-topic? | Judge each chunk, or use retrieval metrics | Optional |
| **Format / schema validity** | Does it parse and validate? | Code: parse JSON, validate with Pydantic, check enums and required fields | No |
| **Abstention correctness** | Does it say "not found" exactly when it should? | Code, on the unanswerable subset | Yes (a label) |

```mermaid
flowchart LR
    Q["Question"] -->|"answer relevance"| A["Answer"]
    C["Retrieved context"] -->|"faithfulness"| A
    Q -->|"context relevance"| C
    R["Reference answer"] -->|"correctness"| A
```

Faithfulness and correctness are different. An answer can be faithful to wrong retrieved context, or correct from the model's memory while unsupported by the context. In RAG, you usually want both.

## Who does the scoring: humans, code or LLM judges

| Scorer | Best for | Strengths | Weaknesses |
|---|---|---|---|
| **Code** | Schema validity, exact match, numeric tolerance, "cites an existing source", SQL results | Free, fast, deterministic; run it on everything | Only works for checkable properties |
| **LLM-as-judge** | Faithfulness, relevance, tone, rubric criteria | Scales, handles open-ended text | Biased; must be calibrated against humans |
| **Humans (experts)** | Ground truth, calibrating judges, high-stakes reviews | The gold standard | Slow, expensive, inconsistent without guidelines |

**Rule: use the cheapest scorer that is valid for the property.** If code can check it, use code. For natural-language-to-SQL (your Conciselabs work), compare the **query results**, not the SQL text: two different SQL strings can both be correct. LLM judges are covered properly in [Evals in Practice](lesson:evals-in-practice).

## How many examples do you need?

A score from n examples is an estimate with sampling error. For a pass rate p, the standard error is about √(p(1 − p) / n), and a 95% interval is about ±1.96 standard errors. The Wilson interval below behaves better for small n and for p near 0 or 1:

| Observed | n | 95% interval (Wilson) |
|---|---|---|
| 80% | 20 | 58% to 92% |
| 80% | 100 | 71% to 87% |
| 80% | 1,000 | 77% to 82% |

**So 20 examples can't show a 3-point gain.** On 20 examples, one example is 5 points, and the interval spans 34 points. Comparing two *independent* samples near 80% would need roughly 2 × 0.16 × (1.96 / 0.03)² ≈ **1,370 examples per variant** to resolve a 3-point difference.

What makes small evals usable:

- **Paired comparisons:** run both variants on the *same* examples and look only at the examples where they disagree. This removes most of the noise. A paired bootstrap (below) gives a confidence interval for the difference.
- **Big effects:** 58% vs 93% on 50 examples is unmistakable. The intervals are roughly 44–71% and 84–98% and don't overlap. Big jumps survive small datasets; small tweaks don't.
- **Report n and the interval** with every number. "93% (n = [N], 95% CI [x–y])" is what senior people say.

## The code: every metric in this lesson

```python
import math
import random

# ---------- retrieval ----------
def precision_at_k(retrieved: list[str], relevant: set[str], k: int) -> float:
    return sum(d in relevant for d in retrieved[:k]) / k

def recall_at_k(retrieved: list[str], relevant: set[str], k: int) -> float:
    return sum(d in relevant for d in retrieved[:k]) / len(relevant)

def hit_at_k(retrieved: list[str], relevant: set[str], k: int) -> float:
    return float(any(d in relevant for d in retrieved[:k]))

def reciprocal_rank(retrieved: list[str], relevant: set[str]) -> float:
    for rank, d in enumerate(retrieved, start=1):
        if d in relevant:
            return 1.0 / rank
    return 0.0

def ndcg_at_k(retrieved: list[str], relevance: dict[str, float], k: int) -> float:
    """relevance maps doc_id -> graded relevance (0 = not relevant)."""
    dcg = sum(relevance.get(d, 0) / math.log2(i + 2) for i, d in enumerate(retrieved[:k]))
    ideal = sorted(relevance.values(), reverse=True)[:k]
    idcg = sum(r / math.log2(i + 2) for i, r in enumerate(ideal))
    return dcg / idcg if idcg > 0 else 0.0

retrieved, relevant = ["d7", "d2", "d4", "d5", "d1"], {"d2", "d5", "d9"}
print(precision_at_k(retrieved, relevant, 5))                       # 0.4
print(round(recall_at_k(retrieved, relevant, 5), 3))                # 0.667
print(reciprocal_rank(retrieved, relevant))                         # 0.5
print(round(ndcg_at_k(retrieved, {d: 1 for d in relevant}, 5), 3))  # 0.498

# ---------- classification ----------
def classification_report(y_true: list[bool], y_pred: list[bool]) -> dict:
    tp = sum(t and p for t, p in zip(y_true, y_pred))
    fp = sum((not t) and p for t, p in zip(y_true, y_pred))
    fn = sum(t and (not p) for t, p in zip(y_true, y_pred))
    tn = sum((not t) and (not p) for t, p in zip(y_true, y_pred))
    precision = tp / (tp + fp) if tp + fp else float("nan")   # undefined if nothing was flagged
    recall = tp / (tp + fn) if tp + fn else float("nan")
    f1 = 2 * precision * recall / (precision + recall) if tp else 0.0
    return {"tp": tp, "fp": fp, "fn": fn, "tn": tn,
            "accuracy": (tp + tn) / len(y_true), "precision": precision, "recall": recall, "f1": f1}

y_true = [True] * 20 + [False] * 980                                # 2% anomalies
print(classification_report(y_true, [False] * 1000))                # accuracy 0.98, recall 0.0
validator = [True] * 15 + [False] * 5 + [True] * 25 + [False] * 955
print(classification_report(y_true, validator))                    # accuracy 0.97, P 0.375, R 0.75

# ---------- uncertainty ----------
def wilson_interval(successes: int, n: int, z: float = 1.96) -> tuple[float, float]:
    p = successes / n
    denom = 1 + z**2 / n
    centre = (p + z**2 / (2 * n)) / denom
    half = z * math.sqrt(p * (1 - p) / n + z**2 / (4 * n**2)) / denom
    return centre - half, centre + half

def paired_bootstrap(a: list[int], b: list[int], iters: int = 10_000, seed: int = 0) -> tuple[float, float]:
    """a, b: per-example 0/1 scores of variants A and B on the SAME examples. 95% CI of mean(b - a)."""
    rng, n = random.Random(seed), len(a)
    diffs = sorted(
        sum(b[i] - a[i] for i in (rng.randrange(n) for _ in range(n))) / n
        for _ in range(iters)
    )
    return diffs[int(0.025 * iters)], diffs[int(0.975 * iters)]

print(wilson_interval(16, 20))                    # about (0.58, 0.92)
a = [1] * 16 + [0] * 4                            # variant A: 16/20
b = [1] * 17 + [0] * 3                            # variant B fixes one example: 17/20
print(paired_bootstrap(a, b))                     # (0.0, 0.15): "+5 points" might be nothing
```

:::interview[Your anomaly validator reports 98% accuracy. Is that good?]
"I can't tell from accuracy alone, and for an anomaly detector it's usually the wrong metric. If only 2% of documents are anomalous, a validator that never flags anything is 98% accurate and catches nothing. I'd look at the confusion matrix: recall, meaning what share of real anomalies we catch, and precision, meaning what share of our flags are real. For this workflow a missed anomaly can end up in notified rules, while a false alarm costs a reviewer a few minutes, so I'd prioritise recall and keep precision high enough that reviewers trust the flags. That's measured on a hand-labelled set with written guidelines, reported with the sample size and per anomaly type."
:::

:::interview[How would you evaluate a RAG system?]
"In layers. Retrieval first: a golden set of real questions labelled with the source passages that answer them, scored with recall@k at the k we actually send, plus MRR or nDCG when ordering matters. Then generation: faithfulness, meaning every claim is supported by the retrieved context; correctness against a reference answer; answer relevance; and abstention on questions the corpus can't answer. Format checks run in code on everything; faithfulness and correctness use an LLM judge that I've calibrated against human labels. I report results per segment, with sample sizes, and compare variants on the same examples. Then online signals tell me what the offline set is missing."
:::

## Check yourself

:::question[Define precision@k, recall@k and MRR.]
Precision@k is the fraction of the top k results that are relevant. Recall@k is the fraction of all relevant documents that appear in the top k. MRR is the mean, over queries, of 1 divided by the rank of the first relevant result. For RAG, recall@k at the number of chunks I actually send is the headline retrieval metric, and MRR tells me how high the first good chunk lands.
:::

:::question[When would you use nDCG instead of recall@k?]
When the order within the top k matters, or when relevance is graded rather than binary. nDCG discounts relevant results by their position (dividing by log2 of position plus 1) and normalises by the ideal ordering, so putting the best document first scores higher. That fits rerankers, and contexts where lost-in-the-middle makes position matter.
:::

:::question[Why is accuracy misleading for imbalanced problems?]
Because the majority class dominates it. If 2% of documents are anomalous, always predicting "no anomaly" gives 98% accuracy with zero recall, and a genuinely useful detector can score lower on accuracy than that. I report precision and recall per class instead, plus F1 or F-beta if I need a single number.
:::

:::question[For the DoPT validator, which matters more, precision or recall?]
Recall, probably, but I'd confirm with the users. A missed anomaly can reach notified rules and cause legal and administrative rework, while a false positive costs a reviewer a few minutes. But precision can't collapse, because reviewers stop trusting a tool that cries wolf. So I'd optimise for recall at an acceptable precision, maybe report F2, and show the trade-off curve.
:::

:::question[What's the difference between faithfulness and correctness?]
Faithfulness asks whether every claim in the answer is supported by the retrieved context. Correctness asks whether the answer matches the true answer, usually a reference. An answer can be faithful to bad context and still wrong, or correct from the model's memory but unsupported. In RAG I measure both, because unsupported correct answers are luck and won't hold up.
:::

:::question[How big should an eval set be?]
20 to 50 examples is enough to find failure modes and iterate. To make decisions between variants, I want 100 to 300 or more, with enough examples in every segment I care about. The size depends on the effect: with 20 examples the 95% interval around 80% runs from about 58% to 92%, so only large improvements are detectable, and resolving a 3-point difference between independent samples needs well over a thousand examples per variant. Paired comparisons on the same examples help a lot.
:::

:::question[Why can't 20 examples show a 3% improvement?]
On 20 examples a single example is 5 percentage points, so a 3-point change isn't even expressible, and the sampling noise is around plus or minus 17 points. The difference between variants is lost in the noise. I'd need many more examples, or a paired comparison that focuses on the examples where the variants disagree, and I'd report confidence intervals.
:::

:::question[Code, human or LLM-as-judge: how do you choose a scorer?]
I use the cheapest scorer that is valid for the property. Anything checkable, such as schema validity, exact values, citations pointing at real sources, or SQL result equality, gets code, run on everything. Subjective or open-ended criteria like faithfulness or tone get an LLM judge, but only after I've calibrated it against expert human labels. Humans provide ground truth and spot checks, because they're slow and expensive.
:::

:::question[How would you build a golden dataset from scratch?]
Sample real production inputs across segments, add known failures from feedback, and have domain experts write the expected answers, using synthetic generation only for coverage and reviewing every synthetic case. Write labelling guidelines with definitions and edge-case rules, double-label a subset to check agreement, and include unanswerable and adversarial cases. Version the dataset and keep a held-out split so prompts can't be overfitted to it.
:::

## Say it out loud

1. On a whiteboard, compute P@5, R@5, RR and nDCG@5 for: relevant = {d2, d5, d9}, retrieved = [d7, d2, d4, d5, d1]. Then explain what each number tells you.
2. "Our detector is 98% accurate." Respond in 60 seconds the way a senior AI engineer would.
3. Explain to a product manager why the eval needs 200 examples, not 20.
