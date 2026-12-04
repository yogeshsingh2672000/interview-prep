---
title: "Evals II: LLM Judges, Eval-Driven Development and Your 58% → 93% Story"
summary: Run evals the way strong teams do (error analysis first, calibrated LLM judges, regression tests in CI, held-out sets, online signals) and tell the Tern story so it survives every follow-up question.
week: 8
order: 2
minutes: 45
tags: [evals, llm-as-judge, ci, ab-testing, behavioral]
---

[Evals I](lesson:evals-metrics) gave you the metrics. This lesson is the workflow: where evals come from, how to trust an LLM judge, how to stop regressions, and how to connect offline numbers to real users. It ends with the most important three minutes of your interview loop, the 58% → 93% story.

## The eval-driven development loop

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

The order matters. **Error analysis comes before metrics.** Teams that start by picking generic metrics ("helpfulness", "coherence" from a library) end up measuring things that don't fail, while their real failures go unmeasured.

## Error analysis first

1. **Read traces, not summaries.** For 50–100 real examples, look at the input, the retrieved context, any tool calls, and the output.
2. **Write a short free-text note** about the *first* thing that went wrong in each one ("rewrote the follow-up but dropped the post name"; "cited the 2019 rules instead of the 2023 amendment"). Don't use categories yet.
3. **Group the notes into categories** once patterns appear, then count them.
4. **Prioritise by frequency × impact.** Fix the biggest bucket first, and write an eval that targets that bucket.

:::example[What a failure tally looks like (illustrative)]
| Failure category | Count (of 80 traces) | Eval to write |
|---|---|---|
| Follow-up query lost the topic | 17 | Retrieval recall on multi-turn cases |
| Answer cited an outdated rule version | 11 | Code check: cited document is the latest version |
| Missing "not found" on out-of-scope questions | 9 | Abstention correctness on unanswerable cases |
| JSON output failed to validate | 6 | Schema validation (code) |
| Tone too informal for official replies | 3 | LLM judge, binary, with rubric |

The rubric for the judge comes *out of* this analysis. You can't write a good one before you've looked at the data.
:::

::video{id="BsWxPI9UM4c" title="Why AI evals are the hottest new skill for product builders — Hamel Husain and Shreya Shankar, Lenny's Podcast"}

## LLM-as-judge, done right

Use an LLM judge for properties code can't check: faithfulness, relevance, tone, whether a rubric criterion is met. Treat the judge as **a classifier that has to be validated**, not as an oracle.

### Writing the judge

- **One criterion per judge.** "Is it faithful?" and "Is it polite?" are separate calls. Bundling them into one "quality score" makes the result impossible to debug.
- **Binary pass/fail by default.** 1–10 scales drift, nobody agrees on what a 6 means, and you can't act on a 6. If you need a scale, define every point with examples.
- **Definitions plus examples** of pass and fail, including borderline cases, taken from your error analysis.
- **Critique before verdict.** Ask for a short reasoning first, then the label, in structured output.
- **Give it what it needs:** the question, the retrieved context, the answer, and a reference answer if there is one.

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

### Pointwise, pairwise or reference-based

| Mode | Question | Good for | Watch out for |
|---|---|---|---|
| **Pointwise** | "Does this output pass criterion X?" | Tracking absolute quality over time; CI thresholds | Scale drift; needs a clear rubric |
| **Pairwise** | "Which of A and B is better on X?" | Comparing two prompt or model variants; relative judgements are easier and more reliable | Position bias; comparisons grow quadratically with the number of variants; no absolute score |
| **Reference-based** | "Does this match the reference answer's key facts?" | Correctness when gold answers exist | Penalises correct answers phrased differently, unless the rubric says "key facts" |

### Known judge biases

| Bias | What happens | Mitigation |
|---|---|---|
| **Position bias** | In pairwise mode, the judge prefers whichever answer comes first (or second) | Run both orders; count only consistent verdicts, treating flips as ties |
| **Verbosity bias** | Longer answers get rated higher | Say in the rubric that length is not quality; check how scores correlate with length |
| **Self-preference** | A model rates outputs from its own family higher | Use a judge from a different model family, or calibrate against humans |
| **Leniency** | The judge passes almost everything | Calibrate on real failures; use binary verdicts with explicit fail conditions |
| **Prompt sensitivity** | Small wording changes flip verdicts | Freeze and version the judge prompt; re-validate after any change |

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

### Calibrating the judge against humans

"How do you know your judge is right?" is the follow-up you *will* get. The answer:

1. **Have a domain expert label 100–200 outputs** with the same rubric (pass or fail), independently of the judge.
2. **Split the labels** into a dev set (for tuning the judge prompt) and a test set (for reporting agreement), so you don't overfit the judge either.
3. **Measure the judge as a classifier against the human labels:**
   - **TPR**: of the outputs humans passed, how many did the judge pass?
   - **TNR**: of the outputs humans failed, how many did the judge fail? This is usually the weak spot. A lenient judge has high agreement and a low TNR, so it misses the failures you care about.
   - **Cohen's kappa**: agreement corrected for chance, κ = (p_observed − p_expected) / (1 − p_expected). Raw agreement flatters a judge when most outputs pass.
4. **Iterate on the judge prompt** using the dev-set disagreements until it agrees roughly as well as two humans agree with each other.
5. **Re-validate** whenever the judge model, the judge prompt or the product changes.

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

The example shows why "88% agreement" isn't the end of the story: this judge lets 8 of 20 real failures through. The correction formula (from the observed rate = TPR × true + (1 − TNR) × (1 − true)) lets you report an adjusted pass rate once you know the judge's error rates.

::video{id="tqUDjc1HzO4" title="How to Automate AI Evals (Correctly) — Hamel Husain"}

## Regression testing prompts in CI

Prompts are code. Treat them that way:

- **Version prompts in the repository**, not in a dashboard nobody reviews.
- **Run evals on every pull request** that touches prompts, model settings, retrieval config or parsing.
- **Use two kinds of checks:**
  - **Must-pass cases:** critical behaviours, each of which fails the build ("never answer when the documents are empty"; "harmful input is never routed to the pipeline").
  - **Aggregate thresholds:** "router recall on *question* ≥ 0.98" and "faithfulness pass rate doesn't drop more than 2 points below main".
- **Compare with the baseline on main**, not with a fixed number from months ago.
- **Control cost and noise:** cache model outputs keyed by (prompt version, input, model), run the full suite nightly and a fast subset on each PR, and set tolerances that reflect the eval's sampling noise.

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

:::yourwork[Promitly is this, as a product]
Promitly, your local-first prompt testing platform with regression evals, structured-output contracts and CI, is exactly this practice built as a tool. In interviews, connect the two: "At Tern I learnt that prompt changes regress silently, so I built Promitly to run regression evals on every change." Before saying it, check your repo so you can explain how it decides pass or fail, how it handles non-determinism, and what runs in CI.
:::

## Don't overfit the prompt to the eval set

When you iterate on a prompt against the same 50 examples for two weeks, the prompt slowly memorises them. Symptoms: it's full of oddly specific rules ("if the question mentions Form 12, …"), and its scores rise offline while production stays flat. To prevent it:

- **Split the data:** iterate on a **dev** split (say 70%), and look at the **held-out test** split (30%) only at milestones. If dev improves and test doesn't, you've overfitted.
- **Never take few-shot examples from the test split.**
- **Refresh the test set** with new production samples regularly; your users drift even if your prompt doesn't.
- **Prefer general instructions** over case-specific patches. A good fix describes a *category* of failure.
- **Report results per segment**, so a gain on one segment can't hide a loss on another.

## Online signals

Offline evals tell you whether a change is safe. Production tells you whether it *matters*.

| Signal | Type | What it tells you | Caveats |
|---|---|---|---|
| Thumbs up/down | Explicit | Direct satisfaction | Sparse (often under 5% of sessions), skewed towards strong reactions |
| Edits to AI output | Implicit | How far the output was from what the user needed (edit distance) | Needs an editable UI |
| Copy, accept, apply | Implicit | The output was usable | Usable isn't the same as correct |
| Regenerate or rephrase | Implicit | The first answer missed ("no, I meant …") | Needs session analysis |
| Escalation to a human, ticket filed | Implicit | Failure on something important | Delayed; other causes too |
| Task completion, time to resolution | Outcome | Business value | Influenced by everything, not just the model |
| Sampled judge and code checks on live traces | Monitoring | Quality drift, safety, format failures | Needs a calibrated judge; costs money |

Feed production failures (thumbs-down, escalations, judge failures) back into error analysis and into the golden set. That closes the loop in the diagram above.

## A/B tests

When offline evals can't settle a question (does the new answer style help users finish their task?), run an online experiment:

1. **Gate it with offline evals first.** Never A/B test something that fails your regression suite.
2. **Randomise by user, not by request**, so each person has a consistent experience and you don't count one user's sessions as independent samples.
3. **Choose one primary metric** (task completion, say) **plus guardrail metrics** (latency p95, cost per session, safety flags, escalations) before starting.
4. **Size the test in advance** (see the sample-size section in [Evals I](lesson:evals-metrics)), run full weekly cycles, and **don't stop early** because the dashboard looks good after a day. Repeated peeking inflates false positives.
5. Alternatives when traffic is low: **shadow mode** (run the new version silently and compare its outputs offline) or a **canary** (send 5% of traffic and watch the guardrails).

## The tooling landscape

The concepts transfer, and the tools are largely interchangeable. Described neutrally:

| Tool | What it is | Typical use |
|---|---|---|
| **Braintrust** | A hosted platform for evals and logging: datasets, experiments, scorers (code and LLM), prompt playground, CI integration | Teams that want a managed eval workflow; what you used at Tern |
| **Langfuse** | Open-source LLM observability: tracing, prompt management, datasets and evals; self-hostable | Tracing plus evals when data has to stay in-house |
| **LangSmith** | LangChain's platform for tracing, datasets and evaluation; works without LangChain too | Teams already on LangChain or LangGraph |
| **promptfoo** | An open-source CLI for testing prompts and models, with declarative configs, assertions and red-teaming; CI-friendly | Lightweight regression tests in CI |
| **Your own harness** | pytest + JSONL datasets + a results table | Small teams, full control, and the best way to learn (your flagship's W8) |

:::warning[Tool names are not answers]
"We used Braintrust" doesn't answer "how did you evaluate it?" Interviewers want the dataset, the scorer, how the scorer was validated, and what changed as a result. The tool is one sentence at the end.
:::

## Your best story: 58% → 93% at Tern

This is the most important story in your loop. It has to be specific, honest and checkable. **Fill in every placeholder from your own memory or records. If you can't, find out before you use the story, or say plainly that you don't know.** Never make up a number to fill a gap.

:::interview[Tell me about a time you improved an AI system's quality. (STAR, about 2.5 minutes)]
**Situation.** "At Tern Group we generated AI assessments for [what exactly: e.g. candidate answers / interview questions / proficiency reports]. Quality was inconsistent: on our evaluation, only 58% of outputs were [definition of "accurate": e.g. agreed with expert graders / met the rubric]. That affected [business impact: e.g. recruiters re-checking results by hand]."

**Task.** "I owned making the quality measurable and then improving it, without slowing the pipeline down."

**Action.** "First I built an evaluation set in Braintrust: [N examples], drawn from [source: e.g. real assessments from production], labelled by [who: e.g. me with a domain expert / the assessment team] using [how: e.g. a written rubric]. The scorer was [type: e.g. an LLM judge with a rubric, checked against [M] human labels / exact match on structured fields / both]. That gave us the 58% baseline and, more importantly, a breakdown of *why* outputs failed: [top failure categories: e.g. format errors, missed criteria, inconsistent scoring].

Then I iterated, one change at a time, re-running the eval after each:
1. [Structured prompts: e.g. split one large prompt into explicit steps with a defined output schema]
2. [Output validation: e.g. Pydantic validation with retries on failure, so malformed outputs never reached users]
3. [Any other change: examples, model change, rubric clarification]

The biggest single jump came from [the change], which moved accuracy from [X%] to [Y%], because [the reason, tied to a failure category]."

**Result.** "Accuracy went from 58% to 93% on the same evaluation set [and on a held-out set, if true]. [Business effect, if measured: e.g. less manual re-checking]. Just as important, we now had a regression eval, so later prompt changes were checked before shipping [if true]."
:::

**Facts you must pin down before W8 ends:**

- [ ] What exactly was being assessed, and what does "accuracy" mean (the scorer's definition)?
- [ ] The eval set: how many examples, where they came from, who labelled them, and how.
- [ ] The scorer: code, LLM judge or human? If a judge, how did you check it against human judgement?
- [ ] The list of changes, in order, and the score after each if you have it.
- [ ] **The single biggest change** and *why* it worked.
- [ ] Whether the 93% was on the same examples you iterated on, or on held-out ones.
- [ ] What happened after deployment: regression checks, monitoring, or user feedback.

### The follow-up questions you'll get

| Follow-up | What a strong answer contains |
|---|---|
| "How many examples, and where did they come from?" | A number, a source, and why it was representative |
| "Who labelled them, and how consistent were the labels?" | The person or role, a rubric, ideally a double-labelled subset |
| "What exactly is 'accuracy' here?" | A precise definition: what counts as correct, per output or per field |
| "Was the scorer an LLM? How do you know it was right?" | Agreement with human labels on a sample (TPR/TNR or kappa), or honestly: "we spot-checked [N]; today I'd calibrate it properly, like this…" |
| "Which change mattered most, and why?" | One change, the before and after, and the mechanism |
| "Did you overfit to the eval set?" | A held-out split, fresh production samples, or honesty about the risk and how you'd check it now |
| "Is 93% good enough? What's in the remaining 7%?" | The remaining failure categories, and why they're hard |
| "How did you catch regressions after launch?" | Re-running the eval on changes, CI, monitoring, feedback |
| "What would you do differently?" | Something real: a held-out set earlier, judge calibration, per-segment reporting |

:::tip[If a fact is fuzzy, say so]
"I don't remember the exact count; it was on the order of [N], and here's how it was built" is fine. Being confidently precise about something you're unsure of is not, because the next follow-up will expose it. Honesty about one detail makes everything else you say believable.
:::

## Check yourself

:::question[How do you know your LLM judge is right?]
I treat it as a classifier and validate it. A domain expert labels 100 to 200 outputs with the same rubric; I tune the judge prompt on one part of those labels and report agreement on the rest. I look at the true positive and true negative rates and Cohen's kappa, not just raw agreement, because a lenient judge can agree 88% of the time and still miss 40% of the real failures. I re-validate whenever the judge model or prompt changes.
:::

:::question[What biases do LLM judges have, and how do you mitigate them?]
Position bias in pairwise comparisons: I run both orders and only count consistent verdicts. Verbosity bias: the rubric says length isn't quality, and I check how scores correlate with length. Self-preference: I use a judge from a different model family, or calibrate against humans. Leniency: binary verdicts with explicit fail conditions, calibrated on real failures. And I freeze and version the judge prompt.
:::

:::question[Pointwise or pairwise evaluation: when do you use each?]
Pointwise gives an absolute pass/fail per output, which I need for tracking quality over time and for CI thresholds. Pairwise asks which of two outputs is better, which is more reliable for comparing two variants because relative judgements are easier, but it has position bias, scales badly with many variants, and gives no absolute number. I often use pairwise to choose between variants and pointwise to guard against regressions.
:::

:::question[Why do error analysis before writing evals?]
Because the useful evals target the failures that actually happen, and you only find those by reading traces. Generic metrics like "helpfulness" from a library measure things that may not fail, while missing the real problems, like dropped topics in follow-up questions. Error analysis gives me categories and counts, so I fix the biggest bucket first, and it gives me the rubric for any judge.
:::

:::question[How do you regression-test prompts in CI?]
Prompts are versioned in the repo, and any PR touching prompts, models or retrieval runs an eval suite. It has must-pass cases, where any failure blocks the merge, and aggregate thresholds compared with the baseline on main, with tolerances that reflect sampling noise. I cache model outputs and run a fast subset per PR with the full suite nightly to control cost.
:::

:::question[How do you avoid overfitting a prompt to your eval set?]
I iterate on a dev split and only check a held-out test split at milestones; if dev improves and test doesn't, I've overfitted. Few-shot examples never come from the test split, I refresh the test set with new production samples, and I prefer general instructions that fix a category of failure over patches for specific cases.
:::

:::question[What online signals would you track for a RAG assistant?]
Explicit feedback, like thumbs up and down, though it's sparse and skewed. Implicit signals: regenerations and rephrasings, copying the answer, escalations to a human. Outcomes: task completion and time to resolution. Plus continuous monitoring: code checks on every response and a calibrated judge on a sample of traces. Failures feed back into the golden set.
:::

:::question[How would you run an A/B test for a prompt change?]
Only after it passes the offline regression suite. I'd randomise by user, not by request, and pick one primary metric, such as task completion, plus guardrails like p95 latency, cost and escalation rate. I'd size the test in advance, run full weekly cycles and avoid peeking and stopping early. With low traffic I'd use shadow mode or a small canary instead.
:::

## Say it out loud

1. Tell the 58% → 93% story in 2.5 minutes with your real facts filled in. Record it, then have someone (or Claude in the Sunday mock) fire the follow-up table at you.
2. Answer "how do you know your judge is right?" in 60 seconds, mentioning TNR and kappa.
3. Explain error analysis to a teammate who wants to start by adding a "helpfulness" metric.
