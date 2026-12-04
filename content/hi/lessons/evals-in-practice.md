---
title: "Evals II: LLM Judges, Eval-Driven Development और आपकी 58% → 93% वाली Story"
summary: Evals वैसे चलाइए जैसे मज़बूत teams चलाती हैं (पहले error analysis, calibrated LLM judges, CI में regression tests, held-out sets, online signals), और Tern वाली story ऐसे सुनाइए कि वह हर follow-up सवाल झेल सके।
week: 8
order: 2
minutes: 45
tags: [evals, llm-as-judge, ci, ab-testing, behavioral]
source_hash: b472c3e22661
---

[Evals I](lesson:evals-metrics) ने आपको metrics दिए। यह lesson workflow के बारे में है: evals कहाँ से आते हैं, LLM judge पर भरोसा कैसे करें, regressions कैसे रोकें, और offline numbers को असली users से कैसे जोड़ें। यह आपके interview loop के सबसे ज़रूरी तीन minutes पर ख़त्म होता है: 58% → 93% वाली story।

## Eval-driven development loop

```mermaid
flowchart TD
    A["Collect traces: inputs, retrieved context, outputs"] --> B["Read 50-100 traces, noting the first failure in each"]
    B --> C["Group the notes into failure categories and count them"]
    C --> D["Write evals per category: code checks first, LLM judge where needed"]
    D --> E["Change one thing: prompt, retrieval, model, validation"]
    E --> F["Run evals on the dev split and compare with the baseline"]
    F -->|worse or flat| E
    F -->|better| G["Confirm on the held-out split, then ship"]
    G --> H["Monitor online signals and sample production traces"]
    H --> A
```

Order मायने रखता है। **Error analysis metrics से पहले आता है।** जो teams generic metrics चुनकर शुरू करती हैं (library से "helpfulness", "coherence"), वे आख़िर में उन चीज़ों को measure करती रहती हैं जो fail ही नहीं होतीं, जबकि उनके असली failures बिना measure हुए रह जाते हैं।

## पहले error analysis

1. **Summaries नहीं, traces पढ़िए।** 50–100 असली examples के लिए input, retrieved context, tool calls (अगर हैं), और output देखिए।
2. **एक छोटा free-text note लिखिए** कि हर example में *पहली* गलत चीज़ क्या हुई ("follow-up rewrite किया लेकिन post का नाम छूट गया"; "2023 amendment की जगह 2019 rules cite किए")। अभी categories मत बनाइए।
3. **जब patterns दिखने लगें, तब notes को categories में group कीजिए**, फिर उन्हें गिनिए।
4. **Frequency × impact से प्राथमिकता तय कीजिए।** सबसे बड़ा bucket पहले ठीक कीजिए, और ऐसा eval लिखिए जो उसी bucket को target करे।

:::example[Failure tally कैसी दिखती है (सिर्फ़ उदाहरण के लिए)]
| Failure category | Count (80 traces में से) | कौन-सा eval लिखें |
|---|---|---|
| Follow-up query में topic खो गया | 17 | Multi-turn cases पर retrieval recall |
| जवाब में पुराने rule version को cite किया | 11 | Code check: cited document latest version है |
| Out-of-scope सवालों पर "not found" नहीं कहा | 9 | Unanswerable cases पर abstention correctness |
| JSON output validate नहीं हुआ | 6 | Schema validation (code) |
| Official replies के लिए tone बहुत informal | 3 | LLM judge, binary, rubric के साथ |

Judge का rubric इसी analysis *से निकलता* है। Data देखने से पहले आप अच्छा rubric नहीं लिख सकते।
:::

::video{id="BsWxPI9UM4c" title="Why AI evals are the hottest new skill for product builders — Hamel Husain and Shreya Shankar, Lenny's Podcast"}

## LLM-as-judge, सही तरीके से

LLM judge उन properties के लिए use कीजिए जिन्हें code check नहीं कर सकता: faithfulness, relevance, tone, कोई rubric criterion पूरा हुआ या नहीं। Judge को oracle मत मानिए, बल्कि **एक classifier मानिए जिसे validate करना ज़रूरी है**।

### Judge लिखना

- **हर judge के लिए एक criterion।** "क्या यह faithful है?" और "क्या यह polite है?" अलग-अलग calls हैं। इन्हें एक "quality score" में बाँधने से result को debug करना नामुमकिन हो जाता है।
- **Default में binary pass/fail।** 1–10 scales drift करते हैं, कोई इस पर सहमत नहीं होता कि 6 का मतलब क्या है, और 6 पर आप कोई action नहीं ले सकते। अगर scale चाहिए ही, तो हर point को examples के साथ define कीजिए।
- **Definitions और examples**, pass और fail दोनों के, borderline cases समेत, जो आपके error analysis से लिए गए हों।
- **Verdict से पहले critique।** पहले छोटी reasoning माँगिए, फिर label, structured output में।
- **उसे वह सब दीजिए जो उसे चाहिए:** सवाल, retrieved context, जवाब, और अगर हो तो reference answer।

```text
You are checking whether an answer is FAITHFUL to the provided sources.

FAITHFUL means every factual claim in the answer is directly supported by the sources.
Claims from general knowledge that the sources do not contain count as UNSUPPORTED.
Saying "I could not find this in the provided documents" is FAITHFUL.

<sources>{numbered_sources}</sources>
<question>{question}</question>
<answer>{answer}</answer>

List each factual claim in the answer and whether a source supports it.
Then return JSON: {"critique": "<one or two sentences>", "verdict": "PASS" | "FAIL"}
FAIL if any claim is unsupported.
```

### Pointwise, pairwise या reference-based

| Mode | सवाल | किसके लिए अच्छा | किस बात का ध्यान रखें |
|---|---|---|---|
| **Pointwise** | "क्या यह output criterion X पास करता है?" | समय के साथ absolute quality track करना; CI thresholds | Scale drift; साफ़ rubric चाहिए |
| **Pairwise** | "X पर A और B में से कौन बेहतर है?" | दो prompt या model variants की तुलना; relative judgements आसान और ज़्यादा भरोसेमंद होते हैं | Position bias; variants की संख्या के साथ comparisons quadratically बढ़ते हैं; absolute score नहीं मिलता |
| **Reference-based** | "क्या यह reference answer के key facts से match करता है?" | जब gold answers मौजूद हों, तब correctness | अलग शब्दों में लिखे सही जवाबों को penalise करता है, जब तक rubric "key facts" न कहे |

### Judges के जाने-पहचाने biases

| Bias | क्या होता है | Mitigation |
|---|---|---|
| **Position bias** | Pairwise mode में judge उस जवाब को पसंद करता है जो पहले (या दूसरे नंबर पर) आता है | दोनों orders में चलाइए; सिर्फ़ consistent verdicts गिनिए, flips को tie मानिए |
| **Verbosity bias** | लंबे जवाबों को ज़्यादा rating मिलती है | Rubric में लिखिए कि length का मतलब quality नहीं; check कीजिए कि scores का length से कितना correlation है |
| **Self-preference** | Model अपनी ही family के outputs को ज़्यादा rating देता है | किसी दूसरी model family का judge use कीजिए, या इंसानों के ख़िलाफ़ calibrate कीजिए |
| **Leniency** | Judge लगभग सब कुछ pass कर देता है | असली failures पर calibrate कीजिए; explicit fail conditions के साथ binary verdicts use कीजिए |
| **Prompt sensitivity** | Wording में छोटे बदलाव verdicts पलट देते हैं | Judge prompt को freeze और version कीजिए; किसी भी बदलाव के बाद re-validate कीजिए |

```python
def pairwise_judge(judge_fn, question: str, answer_a: str, answer_b: str) -> str:
    """judge_fn(question, first, second) returns "first" or "second". Returns "A", "B" or "tie"."""
    v1 = judge_fn(question, answer_a, answer_b)     # A shown first
    v2 = judge_fn(question, answer_b, answer_a)     # B shown first
    a_wins_1, a_wins_2 = v1 == "first", v2 == "second"
    if a_wins_1 and a_wins_2:
        return "A"
    if not a_wins_1 and not a_wins_2:
        return "B"
    return "tie"                                     # the verdict flipped with position: don't trust it
```

### इंसानों के ख़िलाफ़ judge को calibrate करना

"आपको कैसे पता कि आपका judge सही है?" यह follow-up आपसे *ज़रूर* पूछा जाएगा। जवाब:

1. **एक domain expert से 100–200 outputs label करवाइए**, उसी rubric (pass या fail) के साथ, judge से independently।
2. **Labels को बाँटिए:** एक dev set (judge prompt tune करने के लिए) और एक test set (agreement report करने के लिए), ताकि आप judge को भी overfit न कर दें।
3. **Judge को human labels के ख़िलाफ़ एक classifier की तरह measure कीजिए:**
   - **TPR**: जिन outputs को इंसानों ने pass किया, उनमें से judge ने कितने pass किए?
   - **TNR**: जिन outputs को इंसानों ने fail किया, उनमें से judge ने कितने fail किए? आमतौर पर यही कमज़ोर जगह होती है। Lenient judge का agreement ज़्यादा और TNR कम होता है, इसलिए वह उन्हीं failures को miss कर देता है जिनकी आपको परवाह है।
   - **Cohen's kappa**: chance के लिए corrected agreement, κ = (p_observed − p_expected) / (1 − p_expected)। जब ज़्यादातर outputs pass होते हैं, तो raw agreement judge को असल से बेहतर दिखाता है।
4. **Dev-set की असहमतियों के आधार पर judge prompt पर iterate कीजिए**, जब तक वह लगभग उतना ही agree न करे जितना दो इंसान आपस में करते हैं।
5. **Re-validate कीजिए** जब भी judge model, judge prompt या product बदले।

```python
def judge_agreement(human: list[bool], judge: list[bool]) -> dict:
    """True = PASS. Treats the judge as a classifier of the human labels."""
    n = len(human)
    observed = sum(h == j for h, j in zip(human, judge)) / n
    p_h, p_j = sum(human) / n, sum(judge) / n
    expected = p_h * p_j + (1 - p_h) * (1 - p_j)              # agreement expected by chance
    kappa = (observed - expected) / (1 - expected) if expected < 1 else 1.0
    tpr = sum(h and j for h, j in zip(human, judge)) / sum(human)
    tnr = sum((not h) and (not j) for h, j in zip(human, judge)) / (n - sum(human))
    return {"agreement": observed, "kappa": kappa, "tpr": tpr, "tnr": tnr}

def corrected_pass_rate(observed_pass_rate: float, tpr: float, tnr: float) -> float:
    """Estimate the true pass rate from a judge's pass rate and its known error rates."""
    est = (observed_pass_rate + tnr - 1) / (tpr + tnr - 1)
    return min(1.0, max(0.0, est))

human = [True] * 80 + [False] * 20
judge = [True] * 76 + [False] * 4 + [True] * 8 + [False] * 12
print(judge_agreement(human, judge))
# agreement 0.88, kappa 0.595, tpr 0.95, tnr 0.60: the judge misses 40% of real failures
print(corrected_pass_rate(0.84, tpr=0.95, tnr=0.60))    # the judge says 84% pass; the truth is about 80%
```

यह example दिखाता है कि "88% agreement" पर कहानी ख़त्म क्यों नहीं होती: यह judge 20 असली failures में से 8 को निकल जाने देता है। Correction formula (जो observed rate = TPR × true + (1 − TNR) × (1 − true) से आता है) की मदद से, judge के error rates पता होने पर, आप एक adjusted pass rate report कर सकते हैं।

::video{id="tqUDjc1HzO4" title="How to Automate AI Evals (Correctly) — Hamel Husain"}

## CI में prompts की regression testing

Prompts code हैं। उनके साथ वैसा ही बर्ताव कीजिए:

- **Prompts को repository में version कीजिए**, किसी ऐसे dashboard में नहीं जिसे कोई review नहीं करता।
- **हर उस pull request पर evals चलाइए** जो prompts, model settings, retrieval config या parsing को छूता हो।
- **दो तरह के checks use कीजिए:**
  - **Must-pass cases:** critical behaviours, जिनमें से कोई भी fail हो तो build fail होता है ("documents खाली हों तो कभी जवाब मत दो"; "harmful input कभी pipeline तक route नहीं होता")।
  - **Aggregate thresholds:** "*question* पर router recall ≥ 0.98" और "faithfulness pass rate main से 2 points से ज़्यादा नहीं गिरता"।
- **Main के baseline से compare कीजिए**, महीनों पहले के किसी fixed number से नहीं।
- **Cost और noise को control कीजिए:** model outputs को (prompt version, input, model) key से cache कीजिए, पूरा suite हर रात (nightly) और हर PR पर एक तेज़ subset चलाइए, और ऐसी tolerances रखिए जो eval के sampling noise को ध्यान में रखें।

```python
# tests/test_router_eval.py, run with: pytest -q
import json
from pathlib import Path

from app.router import classify_intent   # your function under test

CASES = [json.loads(line) for line in Path("evals/router_cases.jsonl").read_text(encoding="utf-8").splitlines()]
MUST_PASS = [c for c in CASES if "must_pass" in c.get("tags", [])]

def test_must_pass_cases():
    failures = [c["id"] for c in MUST_PASS if classify_intent(c["input"]).label != c["expected"]]
    assert not failures, f"Must-pass cases failed: {failures}"

def test_question_recall_threshold():
    questions = [c for c in CASES if c["expected"] == "question"]
    caught = sum(classify_intent(c["input"]).label == "question" for c in questions)
    recall = caught / len(questions)
    assert recall >= 0.98, f"Recall on 'question' dropped to {recall:.3f}"
```

:::yourwork[Promitly यही है, एक product के रूप में]
Promitly, आपका local-first prompt testing platform जिसमें regression evals, structured-output contracts और CI हैं, ठीक यही practice है जिसे एक tool के रूप में बनाया गया है। Interviews में दोनों को जोड़िए: "Tern में मैंने सीखा कि prompt changes चुपचाप regress करते हैं, इसलिए मैंने Promitly बनाया ताकि हर change पर regression evals चलें।" यह कहने से पहले अपना repo check कीजिए, ताकि आप समझा सकें कि यह pass या fail कैसे तय करता है, non-determinism को कैसे handle करता है, और CI में क्या चलता है।
:::

## Prompt को eval set पर overfit मत कीजिए

जब आप दो हफ़्ते तक उन्हीं 50 examples पर किसी prompt को iterate करते हैं, तो prompt धीरे-धीरे उन्हें रट लेता है। लक्षण: वह अजीब तरह के specific rules से भर जाता है ("अगर सवाल में Form 12 का ज़िक्र हो, तो …"), और उसके scores offline बढ़ते हैं जबकि production में कोई फ़र्क नहीं पड़ता। इसे रोकने के लिए:

- **Data को split कीजिए:** एक **dev** split (मान लीजिए 70%) पर iterate कीजिए, और **held-out test** split (30%) को सिर्फ़ milestones पर देखिए। अगर dev बेहतर होता है और test नहीं, तो आपने overfit कर दिया है।
- **Few-shot examples कभी test split से मत लीजिए।**
- **Test set को regularly refresh कीजिए** नए production samples से; आपका prompt भले न बदले, आपके users बदलते रहते हैं।
- **Case-specific patches की जगह general instructions को प्राथमिकता दीजिए।** अच्छा fix failure की एक *category* को describe करता है।
- **Results हर segment के लिए report कीजिए**, ताकि एक segment का gain दूसरे segment के loss को छिपा न सके।

## Online signals

Offline evals बताते हैं कि कोई change safe है या नहीं। Production बताता है कि उससे *फ़र्क पड़ता है* या नहीं।

| Signal | Type | क्या बताता है | सावधानियाँ |
|---|---|---|---|
| Thumbs up/down | Explicit | सीधी satisfaction | Sparse (अक्सर 5% से कम sessions में), तीखी प्रतिक्रियाओं की तरफ़ झुका हुआ |
| AI output में edits | Implicit | Output, user की ज़रूरत से कितना दूर था (edit distance) | Editable UI चाहिए |
| Copy, accept, apply | Implicit | Output काम का था | काम का होना और सही होना एक बात नहीं |
| Regenerate या rephrase | Implicit | पहला जवाब चूक गया ("नहीं, मेरा मतलब था …") | Session analysis चाहिए |
| इंसान तक escalation, ticket filed | Implicit | किसी ज़रूरी चीज़ पर failure | देर से मिलता है; दूसरी वजहें भी हो सकती हैं |
| Task completion, time to resolution | Outcome | Business value | सिर्फ़ model नहीं, हर चीज़ से प्रभावित |
| Live traces पर sampled judge और code checks | Monitoring | Quality drift, safety, format failures | Calibrated judge चाहिए; पैसा लगता है |

Production failures (thumbs-down, escalations, judge failures) को वापस error analysis और golden set में डालिए। इससे ऊपर वाले diagram का loop पूरा होता है।

## A/B tests

जब offline evals किसी सवाल का फ़ैसला नहीं कर पाते (क्या जवाब का नया style users को अपना task पूरा करने में मदद करता है?), तब एक online experiment चलाइए:

1. **पहले offline evals से gate कीजिए।** जो चीज़ आपके regression suite में fail होती है, उसका A/B test कभी मत कीजिए।
2. **Request के हिसाब से नहीं, user के हिसाब से randomise कीजिए**, ताकि हर व्यक्ति को consistent experience मिले और आप एक ही user के sessions को independent samples न गिनें।
3. **शुरू करने से पहले एक primary metric चुनिए** (मान लीजिए task completion) **और साथ में guardrail metrics** (latency p95, cost per session, safety flags, escalations)।
4. **Test का size पहले से तय कीजिए** (देखें [Evals I](lesson:evals-metrics) में sample-size वाला section), पूरे weekly cycles चलाइए, और एक दिन बाद dashboard अच्छा दिखने पर **जल्दी मत रोकिए**। बार-बार झाँकने (peeking) से false positives बढ़ते हैं।
5. Traffic कम हो तो विकल्प: **shadow mode** (नया version चुपचाप चलाइए और उसके outputs offline compare कीजिए) या **canary** (5% traffic भेजिए और guardrails पर नज़र रखिए)।

## Tooling landscape

Concepts हर जगह काम आते हैं, और tools काफ़ी हद तक एक-दूसरे की जगह use हो सकते हैं। Neutral तरीके से:

| Tool | यह क्या है | आम use |
|---|---|---|
| **Braintrust** | Evals और logging के लिए एक hosted platform: datasets, experiments, scorers (code और LLM), prompt playground, CI integration | जो teams managed eval workflow चाहती हैं; Tern में आपने यही use किया |
| **Langfuse** | Open-source LLM observability: tracing, prompt management, datasets और evals; self-host हो सकता है | जब data in-house रखना हो, तब tracing और evals |
| **LangSmith** | Tracing, datasets और evaluation के लिए LangChain का platform; LangChain के बिना भी चलता है | जो teams पहले से LangChain या LangGraph पर हैं |
| **promptfoo** | Prompts और models को test करने के लिए एक open-source CLI, declarative configs, assertions और red-teaming के साथ; CI-friendly | CI में हल्के-फुल्के regression tests |
| **आपका अपना harness** | pytest + JSONL datasets + एक results table | छोटी teams, पूरा control, और सीखने का सबसे अच्छा तरीका (आपके flagship का W8) |

:::warning[Tools के नाम जवाब नहीं होते]
"हमने Braintrust use किया" इस सवाल का जवाब नहीं है कि "आपने इसे evaluate कैसे किया?" Interviewers को dataset चाहिए, scorer चाहिए, scorer को कैसे validate किया गया, और नतीजे में क्या बदला। Tool आख़िर में बस एक sentence है।
:::

## आपकी सबसे अच्छी story: Tern में 58% → 93%

यह आपके loop की सबसे ज़रूरी story है। इसे specific, ईमानदार और checkable होना चाहिए। **हर placeholder अपनी याददाश्त या records से भरिए। अगर नहीं भर सकते, तो story use करने से पहले पता कीजिए, या साफ़ कहिए कि आपको नहीं पता।** कोई gap भरने के लिए कभी कोई number मत गढ़िए।

:::interview[कोई ऐसा मौका बताइए जब आपने किसी AI system की quality बेहतर की। (STAR, लगभग 2.5 minutes)]
**Situation.** "Tern Group में हम [what exactly: e.g. candidate answers / interview questions / proficiency reports] के लिए AI assessments generate करते थे। Quality inconsistent थी: हमारे evaluation पर सिर्फ़ 58% outputs [definition of "accurate": e.g. agreed with expert graders / met the rubric] थे। इसका असर [business impact: e.g. recruiters re-checking results by hand] पर पड़ता था।"

**Task.** "Quality को measurable बनाना और फिर उसे बेहतर करना मेरी ज़िम्मेदारी थी, वह भी pipeline को धीमा किए बिना।"

**Action.** "पहले मैंने Braintrust में एक evaluation set बनाया: [N examples], जो [source: e.g. real assessments from production] से लिए गए थे, और जिन्हें [who: e.g. me with a domain expert / the assessment team] ने [how: e.g. a written rubric] के साथ label किया। Scorer था [type: e.g. an LLM judge with a rubric, checked against [M] human labels / exact match on structured fields / both]। इससे हमें 58% का baseline मिला और, इससे भी ज़रूरी, यह breakdown कि outputs *क्यों* fail हो रहे थे: [top failure categories: e.g. format errors, missed criteria, inconsistent scoring]।

फिर मैंने iterate किया, एक बार में एक change, और हर change के बाद eval दोबारा चलाया:
1. [Structured prompts: e.g. split one large prompt into explicit steps with a defined output schema]
2. [Output validation: e.g. Pydantic validation with retries on failure, so malformed outputs never reached users]
3. [Any other change: examples, model change, rubric clarification]

सबसे बड़ी single छलाँग [the change] से आई, जिसने accuracy को [X%] से [Y%] तक पहुँचाया, क्योंकि [the reason, tied to a failure category]।"

**Result.** "उसी evaluation set पर accuracy 58% से 93% हो गई [and on a held-out set, if true]। [Business effect, if measured: e.g. less manual re-checking]। उतनी ही ज़रूरी बात यह थी कि अब हमारे पास एक regression eval था, इसलिए बाद के prompt changes ship होने से पहले check होते थे [if true]।"
:::

**W8 ख़त्म होने से पहले ये facts पक्के कर लीजिए:**

- [ ] ठीक-ठीक किस चीज़ का assessment हो रहा था, और "accuracy" का मतलब क्या है (scorer की definition)?
- [ ] Eval set: कितने examples, कहाँ से आए, किसने label किए, और कैसे।
- [ ] Scorer: code, LLM judge या इंसान? अगर judge था, तो आपने उसे human judgement के ख़िलाफ़ कैसे check किया?
- [ ] Changes की list, order में, और अगर हो तो हर change के बाद का score।
- [ ] **सबसे बड़ा single change** और वह *क्यों* काम किया।
- [ ] 93% उन्हीं examples पर था जिन पर आपने iterate किया, या held-out examples पर।
- [ ] Deployment के बाद क्या हुआ: regression checks, monitoring, या user feedback।

### Follow-up सवाल जो आपसे पूछे जाएँगे

| Follow-up | मज़बूत जवाब में क्या होता है |
|---|---|
| "कितने examples, और वे कहाँ से आए?" | एक number, एक source, और वह representative क्यों था |
| "उन्हें किसने label किया, और labels कितने consistent थे?" | व्यक्ति या role, एक rubric, और आदर्श रूप से एक double-labelled subset |
| "यहाँ 'accuracy' का ठीक-ठीक मतलब क्या है?" | एक precise definition: क्या सही गिना जाता है, हर output पर या हर field पर |
| "क्या scorer एक LLM था? आपको कैसे पता कि वह सही था?" | एक sample पर human labels से agreement (TPR/TNR या kappa), या ईमानदारी से: "हमने [N] को spot-check किया था; आज मैं इसे ठीक से calibrate करूँगा, ऐसे…" |
| "किस change ने सबसे ज़्यादा फ़र्क डाला, और क्यों?" | एक change, पहले और बाद का हाल, और mechanism |
| "क्या आपने eval set पर overfit किया?" | एक held-out split, नए production samples, या risk के बारे में ईमानदारी और यह कि आज आप उसे कैसे check करेंगे |
| "क्या 93% काफ़ी अच्छा है? बचे हुए 7% में क्या है?" | बची हुई failure categories, और वे मुश्किल क्यों हैं |
| "Launch के बाद regressions कैसे पकड़े?" | Changes पर eval दोबारा चलाना, CI, monitoring, feedback |
| "आप अलग क्या करते?" | कुछ असली: पहले ही held-out set, judge calibration, per-segment reporting |

:::tip[अगर कोई fact धुंधला है, तो साफ़ कहिए]
"मुझे exact count याद नहीं; यह लगभग [N] के आसपास था, और यह ऐसे बना था" कहना ठीक है। जिस चीज़ के बारे में आप पक्के नहीं, उसके बारे में confidently precise बनना ठीक नहीं, क्योंकि अगला follow-up उसे पकड़ लेगा। एक detail के बारे में ईमानदारी आपकी बाकी हर बात को भरोसेमंद बनाती है।
:::

## खुद को जाँचें

:::question[आपको कैसे पता कि आपका LLM judge सही है?]
मैं इसे एक classifier मानता हूँ और validate करता हूँ। एक domain expert उसी rubric से 100 से 200 outputs label करता है; मैं उन labels के एक हिस्से पर judge prompt tune करता हूँ और बाकी पर agreement report करता हूँ। मैं सिर्फ़ raw agreement नहीं, बल्कि true positive और true negative rates और Cohen's kappa देखता हूँ, क्योंकि एक lenient judge 88% बार agree करके भी 40% असली failures miss कर सकता है। जब भी judge model या prompt बदलता है, मैं re-validate करता हूँ।
:::

:::question[LLM judges में कौन-से biases होते हैं, और आप उन्हें कैसे कम करते हैं?]
Pairwise comparisons में position bias: मैं दोनों orders चलाता हूँ और सिर्फ़ consistent verdicts गिनता हूँ। Verbosity bias: rubric कहता है कि length quality नहीं है, और मैं check करता हूँ कि scores का length से कितना correlation है। Self-preference: मैं किसी दूसरी model family का judge use करता हूँ, या इंसानों के ख़िलाफ़ calibrate करता हूँ। Leniency: explicit fail conditions वाले binary verdicts, असली failures पर calibrated। और मैं judge prompt को freeze और version करता हूँ।
:::

:::question[Pointwise या pairwise evaluation: कब कौन-सा use करते हैं?]
Pointwise हर output के लिए absolute pass/fail देता है, जो मुझे समय के साथ quality track करने और CI thresholds के लिए चाहिए। Pairwise पूछता है कि दो outputs में से कौन बेहतर है, जो दो variants की तुलना के लिए ज़्यादा भरोसेमंद है क्योंकि relative judgements आसान होते हैं, लेकिन इसमें position bias है, कई variants होने पर यह ठीक से scale नहीं करता, और कोई absolute number नहीं देता। मैं अक्सर variants के बीच चुनने के लिए pairwise और regressions से बचाव के लिए pointwise use करता हूँ।
:::

:::question[Evals लिखने से पहले error analysis क्यों?]
क्योंकि useful evals उन failures को target करते हैं जो असल में होते हैं, और वे सिर्फ़ traces पढ़कर ही मिलते हैं। Library से लिए गए "helpfulness" जैसे generic metrics उन चीज़ों को measure करते हैं जो शायद fail ही नहीं होतीं, और असली problems miss कर देते हैं, जैसे follow-up सवालों में topic का छूट जाना। Error analysis मुझे categories और counts देता है, ताकि मैं सबसे बड़ा bucket पहले ठीक करूँ, और यही मुझे किसी भी judge का rubric देता है।
:::

:::question[CI में prompts की regression testing कैसे करते हैं?]
Prompts repo में versioned होते हैं, और जो भी PR prompts, models या retrieval को छूता है, उस पर एक eval suite चलता है। इसमें must-pass cases होते हैं, जिनमें कोई भी failure merge को रोक देता है, और aggregate thresholds होते हैं जिन्हें main के baseline से compare किया जाता है, ऐसी tolerances के साथ जो sampling noise को ध्यान में रखती हैं। Cost control करने के लिए मैं model outputs cache करता हूँ, हर PR पर एक तेज़ subset चलाता हूँ और पूरा suite हर रात।
:::

:::question[Prompt को eval set पर overfit होने से कैसे बचाते हैं?]
मैं एक dev split पर iterate करता हूँ और held-out test split को सिर्फ़ milestones पर check करता हूँ; अगर dev बेहतर होता है और test नहीं, तो मैंने overfit कर दिया है। Few-shot examples कभी test split से नहीं आते, मैं test set को नए production samples से refresh करता हूँ, और specific cases के patches की जगह ऐसी general instructions को प्राथमिकता देता हूँ जो failure की पूरी category ठीक करें।
:::

:::question[RAG assistant के लिए आप कौन-से online signals track करेंगे?]
Explicit feedback, जैसे thumbs up और down, हालाँकि यह sparse और skewed होता है। Implicit signals: regenerations और rephrasings, जवाब copy करना, इंसान तक escalations। Outcomes: task completion और time to resolution। साथ में continuous monitoring: हर response पर code checks और traces के एक sample पर calibrated judge। Failures वापस golden set में जाते हैं।
:::

:::question[Prompt change के लिए आप A/B test कैसे चलाएँगे?]
सिर्फ़ तब, जब वह offline regression suite पास कर ले। मैं request के हिसाब से नहीं, user के हिसाब से randomise करूँगा, और एक primary metric चुनूँगा, जैसे task completion, साथ में p95 latency, cost और escalation rate जैसे guardrails। मैं test का size पहले से तय करूँगा, पूरे weekly cycles चलाऊँगा, और बीच में झाँकने और जल्दी रोकने से बचूँगा। Traffic कम हो तो मैं इसकी जगह shadow mode या एक छोटा canary use करूँगा।
:::

## बोलकर बताइए

1. 58% → 93% वाली story अपने असली facts भरकर 2.5 minutes में सुनाइए। इसे record कीजिए, फिर किसी से (या Sunday mock में Claude से) follow-up table के सारे सवाल एक के बाद एक पुछवाइए।
2. "आपको कैसे पता कि आपका judge सही है?" का जवाब 60 seconds में दीजिए, TNR और kappa का ज़िक्र करते हुए।
3. उस teammate को error analysis समझाइए जो शुरुआत एक "helpfulness" metric जोड़कर करना चाहता है।
