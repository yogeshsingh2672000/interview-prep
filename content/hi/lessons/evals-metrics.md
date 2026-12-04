---
title: "Evals I: Datasets और Metrics"
summary: एक golden dataset बनाइए, वे metrics जो interviewers expect करते हैं (retrieval, classification और generation) हाथ से और code में निकालिए, और जानिए कि किसी claimed improvement के लिए असल में कितने examples चाहिए।
week: 8
order: 1
minutes: 45
tags: [evals, metrics, precision-recall, retrieval-metrics, statistics]
source_hash: 25bdcf3c079e
---

Evals आपका सबसे मज़बूत area है: 58% → 93% वाली story आपके resume की सबसे अच्छी line है। यह lesson foundations को पक्का करता है, ताकि आप whiteboard पर हिसाब लगा सकें और समझा सकें कि कोई metric सही *क्यों* है। Workflow, यानी LLM judges, CI और online signals, [Evals in Practice](lesson:evals-in-practice) में है।

## Evals क्यों

LLM systems ऐसे तरीकों से fail होते हैं जिन्हें normal tests नहीं पकड़ते। एक ही input अलग-अलग outputs देता है, एक case के लिए किया गया prompt fix चुपचाप तीन और cases तोड़ देता है, और "यह बेहतर लग रहा है" सिर्फ़ एक राय है। Evals रायों को ऐसे numbers में बदलते हैं जिनकी तुलना हो सके:

- **Regression safety:** हर prompt, model, chunking या retrieval change उन्हीं cases पर check होता है।
- **फ़ैसले:** "क्या हम सस्ते model पर switch कर सकते हैं?" एक measurable सवाल बन जाता है।
- **Credibility:** आपके resume के हर number के पीछे एक dataset, एक metric और एक method होना चाहिए। देखें [Honest Metrics](lesson:honest-metrics)।

## Offline बनाम online evals

| | Offline | Online |
|---|---|---|
| Data | एक fixed, labelled dataset | Live production traffic |
| कब | Ship करने से पहले, हर change पर, CI में | Ship करने के बाद, लगातार |
| ताकत | Reproducible, comparable, iterate करना सस्ता | असली users, असली distribution, असली outcomes |
| कमज़ोरी | बस उतना ही अच्छा जितना dataset; धीरे-धीरे reality से दूर drift होता है | Noisy, देर से मिलता है, आमतौर पर ground truth नहीं |
| उदाहरण | 100 golden queries पर Recall@5; judge-scored faithfulness | Thumbs up/down, edit rate, escalations, A/B tests |

आपको दोनों चाहिए: offline evals changes को gate करते हैं, online signals बताते हैं कि offline evals क्या miss कर रहे हैं, और production failures वापस dataset में जाते हैं।

## Golden dataset बनाना

### Sources, सबसे अच्छे पहले

1. **असली production inputs**, segments (languages, user types, intents) के हिसाब से sample किए गए और de-identified। Users असल में किन शब्दों में पूछते हैं, यह और कुछ नहीं पकड़ता।
2. **Known failures:** bug reports, thumbs-down responses, escalations।
3. **Experts के लिखे cases:** domain experts सवाल और सही जवाब लिखते हैं।
4. **Synthetic cases:** एक LLM आपके documents से सवाल generate करता है। Coverage के लिए यह useful है, लेकिन **हर एक को किसी इंसान को review करना चाहिए**, क्योंकि synthetic सवाल असली सवालों से आसान और ज़्यादा literal होते हैं।
5. **Adversarial cases:** prompt injection, out-of-scope सवाल, abuse, खाली और बहुत बड़े inputs।

### Size

- **20–50 examples** failure modes *ढूँढने* और iterate करने के लिए काफ़ी हैं।
- Variants के बीच ठीक-ठाक confidence के साथ *फ़ैसला करने* के लिए **100–300 या ज़्यादा** चाहिए (नीचे statistics वाला section देखें)।
- असल बात है **हर segment में** कितने examples हैं। अगर आपके पास 200 examples हैं लेकिन उनमें से सिर्फ़ 12 हिंदी में हैं, तो आप हिंदी के बारे में बहुत कम जानते हैं।

### Labelling guidelines

इन्हें labelling से पहले लिख लीजिए, वरना दो labellers असहमत होंगे और आपको पता नहीं चलेगा कि गलत model है या labels:

- हर label की एक **definition**, हर एक के 2–3 examples के साथ, borderline वाले भी।
- **Edge-case rules**: "अगर कोई rule ambiguous है लेकिन contradictory नहीं, तो उसे *not anomalous* label कीजिए"।
- **एक subset को double-label कीजिए** (मान लीजिए 20%) दो लोगों से, और Cohen's kappa से agreement measure कीजिए। कम agreement का मतलब है कि task की definition साफ़ नहीं है, और model को दोष देने से पहले यह जानना ज़रूरी है।
- **Dataset को version कीजिए।** Labels को कभी चुपचाप edit मत कीजिए; क्या बदला और क्यों, यह log कीजिए।

### Coverage checklist

- हर intent या category, realistic proportions में, **साथ में** rare लेकिन ज़रूरी cases ज़्यादा मात्रा में (oversampled)।
- आसान, medium और मुश्किल examples।
- हर language और input format (हिंदी, अंग्रेज़ी, mixed, scanned)।
- **Unanswerable सवाल**, जहाँ सही behaviour है abstain करना।
- Multi-turn conversations, अगर product एक chat है।
- Adversarial inputs।

```json
{"id": "q-041", "input": "and for SC candidates?",
 "history": [{"role": "user", "content": "What is the age limit for the ASO post?"}],
 "expected_answer": "The upper age limit is relaxed by 5 years for SC candidates.",
 "relevant_sources": [{"doc_id": "rr-2019-aso", "section": "Schedule col. 5"}],
 "tags": ["multi-turn", "english", "eligibility"], "source": "prod-sample-2026-12", "notes": ""}
```

## Retrieval metrics, worked numbers के साथ

एक query लीजिए जिसके relevant documents हैं **R = {d2, d5, d9}**। Retriever top 5 return करता है: **[d7, d2, d4, d5, d1]**। यानी relevant documents ranks 2 और 4 पर हैं, और d9 छूट गया।

**Precision@k:** top k का कितना हिस्सा relevant है?
P@5 = 2/5 = **0.40**, और P@1 = 0/1 = **0**।

**Recall@k:** सभी relevant documents का कितना हिस्सा top k में आया?
R@5 = 2/3 = **0.67**।

**Hit rate@k** (या success@k): क्या top k में *कम से कम एक* relevant document है? (1 या 0, फिर queries पर average।)
Hit@5 = **1**, और Hit@1 = **0**।

**Reciprocal rank (RR):** 1 / (*पहले* relevant document का rank)। यहाँ वह rank 2 है, तो RR = **0.5**। **MRR** queries पर RR का average है: तीन queries जिनके RR 0.5, 1 और 0 हैं, उनका MRR = **0.5**।

**nDCG@k** (normalised discounted cumulative gain) relevant documents को *ऊपर* रखने पर reward देता है, और graded relevance को support करता है:

- DCG@k = Σ over positions i of rel_i / log2(i + 1), जहाँ positions 1 से शुरू होती हैं।
- nDCG = DCG / IDCG, जहाँ IDCG ideal ordering का DCG है।

Binary relevance के साथ:
DCG = 1/log2(3) + 1/log2(5) = 0.631 + 0.431 = 1.062।
Ideal ordering तीनों relevant documents को positions 1–3 पर रखती है: IDCG = 1 + 0.631 + 0.5 = 2.131।
**nDCG@5 = 1.062 / 2.131 = 0.498।**

Graded relevance के साथ (d5 = 3 यानी highly relevant, d9 = 2, d2 = 1):
DCG = 1/log2(3) + 3/log2(5) = 1.923। IDCG = 3 + 2/log2(3) + 1/2 = 4.762।
**nDCG@5 = 0.404।** यह कम है, क्योंकि *सबसे* relevant document rank 4 पर है, rank 1 पर नहीं। (कुछ definitions gain के रूप में 2^rel − 1 use करती हैं। बताइए कि आप कौन-सी use कर रहे हैं।)

| Metric | किस सवाल का जवाब देता है | कब use करें |
|---|---|---|
| Recall@k | क्या evidence context तक पहुँचा? | RAG retrieval का main metric; k = जितने chunks आप भेजते हैं |
| Precision@k | Context में कितना noise है? | Context budget tight है, या distractors जवाबों को नुकसान पहुँचाते हैं |
| Hit rate@k | क्या कम से कम एक useful chunk मिला? | हर सवाल का एक ही relevant source है |
| MRR | पहला अच्छा result कितना ऊपर है? | एक अच्छा result काफ़ी है; rerankers evaluate करते समय |
| nDCG@k | क्या पूरी ranking अच्छी है, graded relevance समेत? | Order मायने रखता है (lost in the middle); graded labels मौजूद हैं |

:::warning[Retrieval metrics के traps, जिन्हें interviewers टटोलते हैं]
- **Precision@k की एक ceiling होती है।** अगर किसी query का सिर्फ़ एक relevant document है, तो सबसे अच्छा possible P@5 0.2 है। अलग-अलग संख्या में relevant documents वाली queries पर P@5 का average निकालने से ये ceilings आपस में मिल जाती हैं, इसलिए RAG में recall@k और MRR को आगे रखिए।
- **जो relevant है उसे गिनिए, जो retrieve हुआ उसे नहीं।** अगर तीन overlapping chunks एक ही gold passage को cover करते हैं, तो यह एक relevant item मिला, तीन नहीं। वरना recall 1 से ज़्यादा हो सकता है, और overlapping chunkers असल से बेहतर दिखते हैं।
- **बताइए कौन-सा k।** k के बिना "Recall 0.9" का कोई मतलब नहीं। वही k use कीजिए जो आप असल में prompt में डालते हैं।
:::

## Classification metrics: जहाँ accuracy झूठ बोलती है

किसी भी yes/no classifier (anomaly detector, router की कोई class, LLM judge) के लिए चार outcomes गिनिए:

| | Predicted positive | Predicted negative |
|---|---|---|
| **असल में positive** | True positive (TP) | False negative (FN), यानी miss |
| **असल में negative** | False positive (FP), यानी false alarm | True negative (TN) |

- **Precision** = TP / (TP + FP): जब यह कुछ flag करता है, तो कितनी बार सही होता है?
- **Recall** (sensitivity) = TP / (TP + FN): असली positives में से कितने इसने पकड़े?
- **F1** = 2 × P × R / (P + R): harmonic mean, जो तब कम होता है जब इनमें से *कोई भी एक* कम हो।
- **Accuracy** = (TP + TN) / total: और trap यहीं है।

::video{id="Kdsp6soqA7o" title="Machine Learning Fundamentals: The Confusion Matrix — StatQuest with Josh Starmer"}

:::example[DoPT validator और 98% वाला trap]
मान लीजिए 1,000 Recruitment Rules documents हैं, जिनमें से **2% (20) में असल में anomaly है**।

**Validator A हमेशा कहता है "no anomaly":** TP = 0, FP = 0, FN = 20, TN = 980।
Accuracy = **98%**। Recall = **0%**। यह बेकार है, और फिर भी 98% score करता है।

**Validator B** 40 documents flag करता है, जिनमें से 15 असली anomalies हैं: TP = 15, FP = 25, FN = 5, TN = 955।
Accuracy = 970 / 1,000 = **97%**, यानी बेकार वाले से भी *कम*।
Precision = 15 / 40 = **37.5%**। Recall = 15 / 20 = **75%**। F1 = **0.50**।

Validator B सच में useful है: यह चार में से तीन anomalies पकड़ता है, जिसकी कीमत यह है कि reviewers को 25 false alarms check करने पड़ते हैं। Accuracy इसे उस validator से भी *नीचे* रखती है जो कुछ करता ही नहीं। **Class imbalance में accuracy model को नहीं, class balance को measure करती है।** यही वजह है कि पुराने resume से "98% accuracy" हटाना पड़ा।
:::

**DoPT validator के लिए कौन-सी error ज़्यादा मायने रखती है?** Workflow के बारे में सोचिए, और उसे use करने वालों से confirm कीजिए:

- **False negative** का मतलब है कि anomaly वाला rule flag नहीं हुआ। वह गलती के साथ notify हो सकता है, जिससे गलत eligibility, legal challenges और बाद में rework होता है। यह महँगा है।
- **False positive** का मतलब है कि reviewer कुछ minutes लगाकर confirm करता है कि कोई issue नहीं है। यह सस्ता है, *जब तक* ये इतने ज़्यादा न हों कि reviewers flags को ignore करने लगें (alert fatigue)।

इसलिए **recall को प्राथमिकता दीजिए**, और precision इतनी ऊँची रखिए कि flags पर भरोसा बना रहे। दोनों numbers report कीजिए, सिर्फ़ accuracy कभी नहीं। अगर एक number चाहिए, तो **F2** use कीजिए, F-beta का एक version जो precision के मुकाबले recall को ज़्यादा वज़न देता है। Threshold या prompt को किसी एक point के बजाय trade-off curve देखकर tune कीजिए।

**Multi-class (intent router)।** Precision और recall *हर class के लिए* निकालिए। **Macro-averaging** classes पर mean लेता है, इसलिए हर class बराबर गिनी जाती है और rare classes भी मायने रखती हैं। **Micro-averaging** सारे decisions को एक साथ pool करता है, इसलिए उस पर common class हावी रहती है। Greeting / harmful / question router के लिए ज़रूरी numbers हैं **"question" पर recall** (असली सवाल को greeting समझकर गलत route किया तो उसे जवाब नहीं मिलता) और **"harmful" पर recall**। इसी वजह से "greeting" पर precision भी मायने रखती है: हर गलत "greeting" का मतलब है किसी user के सवाल को एक canned reply मिलना।

:::yourwork[DoPT validator: measurement का plan]
Resume review कहता है कि 100–200 rules हाथ से label कीजिए और precision, recall और F1 निकालिए। इसे interview-proof बनाइए: पहले labelling guidelines लिखिए (anomaly किसे माना जाएगा, हर type के examples के साथ), agreement check करने के लिए 20–30 rules double-label कीजिए, overall के साथ-साथ हर anomaly type के लिए report कीजिए, और users के साथ पहले से तय कीजिए कि recall ज़्यादा मायने रखता है या precision। तब आप "आपको कैसे पता कि यह काम करता है?" का जवाब एक dataset, एक method और एक trade-off के साथ दे पाएँगे। यह किसी भी अकेले percentage से ज़्यादा कीमती है।
:::

## Generation metrics

| Metric | किस सवाल का जवाब देता है | कैसे निकालें | Reference answer चाहिए? |
|---|---|---|---|
| **Faithfulness / groundedness** | क्या हर claim retrieved context से supported है? | Answer को claims में तोड़िए; हर claim को LLM judge या entailment model से context के ख़िलाफ़ check कीजिए। Score = supported claims / सभी claims | नहीं (context चाहिए) |
| **Answer relevance** | क्या यह असल में सवाल को address करता है? | Rubric के साथ judge | नहीं |
| **Correctness** | क्या यह known सही जवाब से match करता है? | छोटे जवाबों के लिए exact match या token F1; लंबे जवाबों के लिए reference के साथ judge ("key facts शामिल हैं, किसी का खंडन नहीं करता") | हाँ |
| **Context relevance** | क्या retrieved context topic पर था? | हर chunk को judge कीजिए, या retrieval metrics use कीजिए | Optional |
| **Format / schema validity** | क्या यह parse और validate होता है? | Code: JSON parse कीजिए, Pydantic से validate कीजिए, enums और required fields check कीजिए | नहीं |
| **Abstention correctness** | क्या यह ठीक तभी "not found" कहता है जब कहना चाहिए? | Code, unanswerable subset पर | हाँ (एक label) |

```mermaid
flowchart LR
    Q["Question"] -->|"answer relevance"| A["Answer"]
    C["Retrieved context"] -->|"faithfulness"| A
    Q -->|"context relevance"| C
    R["Reference answer"] -->|"correctness"| A
```

Faithfulness और correctness अलग चीज़ें हैं। कोई जवाब गलत retrieved context के प्रति faithful हो सकता है, या model की memory से सही हो सकता है लेकिन context से supported न हो। RAG में आपको आमतौर पर दोनों चाहिए।

## Scoring कौन करे: इंसान, code या LLM judges

| Scorer | किसके लिए सबसे अच्छा | ताकत | कमज़ोरी |
|---|---|---|---|
| **Code** | Schema validity, exact match, numeric tolerance, "किसी मौजूद source को cite करता है", SQL results | Free, तेज़, deterministic; हर चीज़ पर चलाइए | सिर्फ़ checkable properties के लिए काम करता है |
| **LLM-as-judge** | Faithfulness, relevance, tone, rubric criteria | Scale करता है, open-ended text handle करता है | Biased; इंसानों के ख़िलाफ़ calibrate करना ज़रूरी |
| **इंसान (experts)** | Ground truth, judges को calibrate करना, high-stakes reviews | Gold standard | धीमे, महँगे, guidelines के बिना inconsistent |

**Rule: वह सबसे सस्ता scorer use कीजिए जो उस property के लिए valid हो।** अगर code check कर सकता है, तो code use कीजिए। Natural-language-to-SQL (आपका Conciselabs वाला काम) के लिए **query results** compare कीजिए, SQL text नहीं: दो अलग SQL strings दोनों सही हो सकती हैं। LLM judges को [Evals in Practice](lesson:evals-in-practice) में ठीक से cover किया गया है।

## आपको कितने examples चाहिए?

n examples से निकला score, sampling error वाला एक estimate है। Pass rate p के लिए standard error लगभग √(p(1 − p) / n) है, और 95% interval लगभग ±1.96 standard errors है। नीचे दिया Wilson interval छोटे n के लिए, और 0 या 1 के पास वाले p के लिए, बेहतर behave करता है:

| Observed | n | 95% interval (Wilson) |
|---|---|---|
| 80% | 20 | 58% से 92% |
| 80% | 100 | 71% से 87% |
| 80% | 1,000 | 77% से 82% |

**इसलिए 20 examples 3-point gain नहीं दिखा सकते।** 20 examples पर एक example 5 points के बराबर है, और interval 34 points में फैला है। 80% के आसपास दो *independent* samples की तुलना में 3-point का फ़र्क पकड़ने के लिए लगभग 2 × 0.16 × (1.96 / 0.03)² ≈ **हर variant पर 1,370 examples** चाहिए।

छोटे evals को काम का क्या बनाता है:

- **Paired comparisons:** दोनों variants को *एक ही* examples पर चलाइए और सिर्फ़ उन examples को देखिए जहाँ वे असहमत हैं। इससे ज़्यादातर noise हट जाता है। Paired bootstrap (नीचे) difference के लिए confidence interval देता है।
- **बड़े effects:** 50 examples पर 58% बनाम 93% बिल्कुल साफ़ है। Intervals लगभग 44–71% और 84–98% हैं और overlap नहीं करते। बड़ी छलाँगें छोटे datasets पर भी टिकती हैं; छोटे tweaks नहीं।
- **हर number के साथ n और interval report कीजिए।** "93% (n = [N], 95% CI [x–y])" — senior लोग ऐसे बोलते हैं।

## Code: इस lesson का हर metric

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

:::interview[आपका anomaly validator 98% accuracy report करता है। क्या यह अच्छा है?]
"सिर्फ़ accuracy से मैं नहीं बता सकता, और anomaly detector के लिए यह आमतौर पर गलत metric है। अगर सिर्फ़ 2% documents में anomaly है, तो जो validator कभी कुछ flag नहीं करता, वह 98% accurate है और कुछ भी नहीं पकड़ता। मैं confusion matrix देखूँगा: recall, यानी असली anomalies में से कितनी हम पकड़ते हैं, और precision, यानी हमारे flags में से कितने असली हैं। इस workflow में छूटी हुई anomaly notified rules तक पहुँच सकती है, जबकि false alarm की कीमत reviewer के कुछ minutes हैं, इसलिए मैं recall को प्राथमिकता दूँगा और precision इतनी ऊँची रखूँगा कि reviewers flags पर भरोसा करें। यह सब लिखित guidelines वाले एक hand-labelled set पर measure होता है, और sample size के साथ और हर anomaly type के हिसाब से report होता है।"
:::

:::interview[आप RAG system को कैसे evaluate करेंगे?]
"Layers में। पहले retrieval: असली सवालों का एक golden set, जिन पर उन source passages का label हो जो उनका जवाब देते हैं, और उसे उसी k पर recall@k से score करना जो हम असल में भेजते हैं, साथ में MRR या nDCG जब order मायने रखता हो। फिर generation: faithfulness, यानी हर claim retrieved context से supported हो; reference answer के ख़िलाफ़ correctness; answer relevance; और उन सवालों पर abstention जिनका जवाब corpus में नहीं है। Format checks code में हर चीज़ पर चलते हैं; faithfulness और correctness के लिए एक LLM judge है जिसे मैंने human labels के ख़िलाफ़ calibrate किया है। मैं results हर segment के लिए, sample sizes के साथ report करता हूँ, और variants को एक ही examples पर compare करता हूँ। फिर online signals बताते हैं कि offline set क्या miss कर रहा है।"
:::

## खुद को जाँचें

:::question[Precision@k, recall@k और MRR को define कीजिए।]
Precision@k, top k results का वह हिस्सा है जो relevant है। Recall@k, सभी relevant documents का वह हिस्सा है जो top k में आता है। MRR, queries पर, 1 को पहले relevant result के rank से भाग देने का mean है। RAG के लिए headline retrieval metric है उतने chunks पर recall@k जितने मैं असल में भेजता हूँ, और MRR बताता है कि पहला अच्छा chunk कितना ऊपर आता है।
:::

:::question[Recall@k की जगह nDCG कब use करेंगे?]
जब top k के अंदर order मायने रखता हो, या जब relevance binary के बजाय graded हो। nDCG relevant results को उनकी position के हिसाब से discount करता है (position plus 1 के log2 से भाग देकर) और ideal ordering से normalise करता है, इसलिए सबसे अच्छे document को सबसे पहले रखने पर score ज़्यादा आता है। यह rerankers के लिए ठीक बैठता है, और उन contexts के लिए जहाँ lost-in-the-middle की वजह से position मायने रखती है।
:::

:::question[Imbalanced problems में accuracy गुमराह क्यों करती है?]
क्योंकि उस पर majority class हावी रहती है। अगर 2% documents में anomaly है, तो हमेशा "no anomaly" predict करने से zero recall के साथ 98% accuracy मिलती है, और सच में useful detector का accuracy score इससे कम हो सकता है। इसलिए मैं हर class के लिए precision और recall report करता हूँ, और अगर एक number चाहिए तो F1 या F-beta।
:::

:::question[DoPT validator के लिए क्या ज़्यादा मायने रखता है, precision या recall?]
शायद recall, लेकिन मैं users से confirm करूँगा। छूटी हुई anomaly notified rules तक पहुँच सकती है और legal और administrative rework करवा सकती है, जबकि false positive की कीमत reviewer के कुछ minutes हैं। लेकिन precision को गिरने नहीं दिया जा सकता, क्योंकि बार-बार झूठा अलार्म देने वाले tool पर reviewers भरोसा करना छोड़ देते हैं। इसलिए मैं acceptable precision पर recall को optimise करूँगा, शायद F2 report करूँगा, और trade-off curve दिखाऊँगा।
:::

:::question[Faithfulness और correctness में क्या फ़र्क है?]
Faithfulness पूछता है कि क्या जवाब का हर claim retrieved context से supported है। Correctness पूछता है कि क्या जवाब सच्चे जवाब से match करता है, जो आमतौर पर एक reference होता है। कोई जवाब खराब context के प्रति faithful होकर भी गलत हो सकता है, या model की memory से सही होकर भी unsupported हो सकता है। RAG में मैं दोनों measure करता हूँ, क्योंकि unsupported सही जवाब सिर्फ़ किस्मत है और टिकेगा नहीं।
:::

:::question[Eval set कितना बड़ा होना चाहिए?]
Failure modes ढूँढने और iterate करने के लिए 20 से 50 examples काफ़ी हैं। Variants के बीच फ़ैसले के लिए मुझे 100 से 300 या ज़्यादा चाहिए, और हर उस segment में काफ़ी examples जिसकी मुझे परवाह है। Size effect पर निर्भर करता है: 20 examples पर 80% के आसपास 95% interval लगभग 58% से 92% तक जाता है, इसलिए सिर्फ़ बड़े improvements ही पकड़ में आते हैं, और independent samples के बीच 3-point का फ़र्क पकड़ने के लिए हर variant पर हज़ार से कहीं ज़्यादा examples चाहिए। एक ही examples पर paired comparisons बहुत मदद करते हैं।
:::

:::question[20 examples 3% improvement क्यों नहीं दिखा सकते?]
20 examples पर एक अकेला example 5 percentage points के बराबर है, इसलिए 3-point का बदलाव तो express ही नहीं हो सकता, और sampling noise लगभग plus या minus 17 points है। Variants के बीच का फ़र्क noise में खो जाता है। मुझे कहीं ज़्यादा examples चाहिए होंगे, या एक paired comparison जो उन examples पर focus करे जहाँ variants असहमत हैं, और मैं confidence intervals report करूँगा।
:::

:::question[Code, इंसान या LLM-as-judge: आप scorer कैसे चुनते हैं?]
मैं वह सबसे सस्ता scorer use करता हूँ जो उस property के लिए valid हो। जो कुछ भी checkable है, जैसे schema validity, exact values, असली sources की तरफ़ point करती citations, या SQL results की equality, उसके लिए code, जो हर चीज़ पर चलता है। Faithfulness या tone जैसे subjective या open-ended criteria के लिए LLM judge, लेकिन तभी जब मैंने उसे expert human labels के ख़िलाफ़ calibrate कर लिया हो। इंसान ground truth और spot checks देते हैं, क्योंकि वे धीमे और महँगे हैं।
:::

:::question[आप शुरू से golden dataset कैसे बनाएँगे?]
Segments के हिसाब से असली production inputs sample कीजिए, feedback से known failures जोड़िए, और domain experts से expected answers लिखवाइए; synthetic generation सिर्फ़ coverage के लिए use कीजिए और हर synthetic case review कीजिए। Definitions और edge-case rules के साथ labelling guidelines लिखिए, agreement check करने के लिए एक subset double-label कीजिए, और unanswerable और adversarial cases शामिल कीजिए। Dataset को version कीजिए और एक held-out split रखिए, ताकि prompts उस पर overfit न हो सकें।
:::

## बोलकर बताइए

1. Whiteboard पर P@5, R@5, RR और nDCG@5 निकालिए: relevant = {d2, d5, d9}, retrieved = [d7, d2, d4, d5, d1]। फिर बताइए कि हर number क्या कहता है।
2. "हमारा detector 98% accurate है।" 60 seconds में वैसे जवाब दीजिए जैसे एक senior AI engineer देगा।
3. एक product manager को समझाइए कि eval के लिए 20 नहीं, 200 examples क्यों चाहिए।
