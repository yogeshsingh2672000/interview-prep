---
title: Fine-Tuning, LoRA and Quantisation — When and How
summary: Decide between prompting, RAG and fine-tuning with a justification, explain SFT, DPO, distillation, LoRA and QLoRA at the level interviewers expect, plan data and evals for a fine-tune, and understand why quantised models run on your laptop.
week: 10
order: 2
minutes: 28
tags: [llm, fine-tuning, lora, qlora, quantization, distillation]
---

"Should we fine-tune?" is one of the most common AI-engineering interview questions, and the most common wrong answer is "yes, to teach it our data". This lesson gives you the decision framework first, then enough mechanics (LoRA, QLoRA, quantisation) to explain *why* the techniques work and what they cost.

You don't need to train models for an AI Engineer role. You do need to know when a fine-tune is the right tool, what data it takes, and how you'd prove it helped.

## What each technique actually changes

| Technique | What changes | Good at | Bad at |
|---|---|---|---|
| **Prompting** | The instructions and examples sent with each request | Fast iteration, format, tone, task framing | Behaviour that needs hundreds of examples; very long prompts get costly |
| **RAG** | The **knowledge** available at inference time | Private, fresh, citable facts; per-user access control | Changing *how* the model behaves or writes |
| **Fine-tuning** | The model's **weights**, so its default **behaviour** | Consistent format and style, narrow skills, making a **small** model do a big model's narrow job | Adding facts reliably: no citations, goes stale, can increase confident hallucination |

The one-line rule: **RAG for knowledge, fine-tuning for behaviour, prompting first for both.**

:::warning[The classic trap: "fine-tune it on our documents"]
Fine-tuning on documents teaches the model to *sound like* your documents, not to reliably *recall* them. It can't cite sources, needs retraining whenever a document changes, can't enforce who's allowed to see what, and tends to produce fluent, confident, wrong details. For "answer questions about our policies", the answer is RAG. Fine-tuning and RAG can be combined: fine-tune for format and behaviour, retrieve for facts.
:::

### A decision path

```mermaid
flowchart TD
    A["Prompt plus base model good enough?"] -->|"yes"| P["Ship the prompt"]
    A -->|"no"| B{"What is missing?"}
    B -->|"knowledge: private or fresh facts"| R["Add RAG or tools"]
    B -->|"behaviour: format, style, narrow skill"| C{"Hundreds of good examples and an eval set?"}
    C -->|"no"| D["Improve the prompt, collect data"]
    C -->|"yes"| F["Fine-tune"]
    B -->|"cost or latency at high volume"| G["Distil into a small fine-tuned model"]
```

| Scenario | Choice | Why |
|---|---|---|
| Answer citizens' questions about recruitment rules | RAG | Facts change, answers need citations |
| Always output our exact JSON report shape | Structured outputs + prompt; fine-tune only if that plateaus | Schema enforcement solves most of it |
| Classify 100k messages a month into 3 intents | Fine-tuned small model | Narrow task, high volume: cheaper and faster |
| Write in our support team's voice | Few-shot prompt; fine-tune if examples outgrow the prompt | Style is behaviour |
| A skill the base model can't do at all | Bigger model first; fine-tune only with lots of data | Fine-tuning sharpens skills more than it creates them |

::video{id="zYGDpG-pTho" title="RAG vs Fine-Tuning vs Prompt Engineering: Optimizing AI Models — IBM Technology"}

:::interview[Model answer: "Should we fine-tune or use RAG for X?"]
"First I'd ask what's missing: knowledge or behaviour. If the model needs facts that are private, change often, or must be cited, that's RAG, because fine-tuning doesn't reliably store facts and goes stale. If the model knows enough but won't behave consistently, like a format, a style, or a narrow classification, I'd push prompting and structured outputs first, then fine-tune once I have a few hundred good examples and an eval set to prove it helped. The other strong reason to fine-tune is economics: distilling a large model's behaviour on a narrow task into a small model that's much cheaper and faster at high volume. Often the answer is both: RAG for the facts, a light fine-tune for the output behaviour."
:::

## Kinds of fine-tuning

A quick recap from [how models work](lesson:llm-how-models-work): models are **pretrained** on huge text corpora (you never do this), then **post-trained** with SFT and preference tuning to become assistants. Your fine-tune is a small extra step on top.

### Full fine-tuning

Update **every** weight. It's the most expressive option and the most expensive. With the Adam optimiser in mixed precision, training needs roughly **16 bytes per parameter** (weights, gradients and optimiser states) before activations: about **112 GB for a 7B model**. That means multiple large GPUs, and every fine-tune produces a full-size copy of the model.

### Supervised fine-tuning (SFT)

Train on **input → ideal output** pairs; the loss is computed on the output tokens. This is what "fine-tuning" usually means. Data is typically JSONL in chat format:

```json
{"messages": [{"role": "system", "content": "Classify the message: greeting, harmful or question."}, {"role": "user", "content": "namaste, kaise ho?"}, {"role": "assistant", "content": "greeting"}]}
```

### Preference tuning: RLHF and DPO

Some qualities are easier to judge than to demonstrate: "this answer is better than that one". **RLHF** trains a reward model on human preference pairs, then optimises the LLM against it with reinforcement learning; it's powerful but complex. **DPO** (Direct Preference Optimization) skips the reward model and the RL loop: it trains directly on `(prompt, chosen, rejected)` triples, nudging the model to make the chosen answer more likely than the rejected one. DPO is what you'd use for tone, helpfulness and "prefer concise answers", usually **after** SFT.

### Distillation

Use a large **teacher** model to produce outputs (labels, answers, reasoning) on many real inputs, then train a small **student** model on them. The student learns the teacher's behaviour **on that narrow task** at a fraction of the inference cost. Two cautions: check the teacher provider's terms (some restrict training other models on their outputs), and hand-label your **test set**, so you measure against truth, not against the teacher's mistakes.

## PEFT and LoRA

**Parameter-efficient fine-tuning (PEFT)** freezes the base model and trains a small number of new parameters. **LoRA (Low-Rank Adaptation)** is by far the most used.

**The intuition.** Fine-tuning changes a weight matrix W by some update ΔW. LoRA's bet, backed by experiments in the original paper, is that this update has **low intrinsic rank**: it can be approximated by the product of two thin matrices. Instead of learning a full d × k matrix ΔW, learn **B (d × r)** and **A (r × k)** with a small rank **r**, and use ΔW = B·A.

```mermaid
flowchart LR
    X["Input x"] --> W["Frozen W, d by k"]
    X --> A["A, r by k, trainable"]
    A --> B["B, d by r, trainable, starts at zero"]
    W --> S["Output: Wx plus scale times BAx"]
    B --> S
```

**Why it's cheap.** For a 4096 × 4096 attention projection, full fine-tuning trains 16.8M parameters. LoRA with r = 8 trains 8 × (4096 + 4096) = **65,536**, about **0.4%**. Across a model, trainable parameters drop by orders of magnitude, so gradients and optimiser state shrink accordingly. The LoRA paper reported 10,000× fewer trainable parameters and about 3× less GPU memory for GPT-3 175B.

**The knobs:**
- **r (rank):** capacity of the update. 8–16 is common; higher r learns more and costs more.
- **alpha:** scales the update (effective scale alpha / r). Often set to r or 2r.
- **target modules:** which weight matrices get adapters, usually the attention projections (query, key, value, output) and often the MLP layers too.
- **B starts at zero,** so at step 0 the model is exactly the base model.

**Deployment perks.** After training you can **merge** B·A into W, giving zero extra inference latency. Or keep the adapter separate: it's a few megabytes, so one base model in GPU memory can serve **many adapters**, swapped per request.

::video{id="PXWYUTMt-AU" title="LoRA: Low-Rank Adaptation of Large Language Models, explained visually with PyTorch code — Umar Jamil"}

### QLoRA

**QLoRA** loads the frozen base model in **4-bit precision** (a format called NF4, designed for normally distributed weights) and trains LoRA adapters in 16-bit on top. Gradients flow through the 4-bit weights, which are dequantised on the fly, into the adapters. Two extra tricks save memory: **double quantisation** (quantising the quantisation constants) and **paged optimisers** (spilling optimiser state to CPU memory during spikes). The paper fine-tuned a 65B model on a single 48 GB GPU while matching 16-bit fine-tuning quality on its benchmarks. In practice, a 7–8B model is often trainable on one consumer or free-tier cloud GPU.

:::interview[Model answer: "Explain LoRA"]
"Instead of updating a full weight matrix during fine-tuning, LoRA freezes it and learns the change as the product of two small matrices, B times A, with a low rank r like 8 or 16. The bet is that the task-specific update is low-rank, and in practice it works well. For a 4096-by-4096 matrix that's about 65 thousand trainable parameters instead of 16.8 million, so memory and compute drop sharply, and the result is a few-megabyte adapter. At serving time I can merge it into the weights for zero added latency, or keep adapters separate and serve many fine-tunes on one base model. QLoRA goes further by keeping the frozen base in 4-bit, which is why 7-billion-parameter fine-tunes fit on a single GPU."
:::

## Data: how much, what format, what quality

- **Quality beats quantity.** A few hundred consistent, correct, diverse examples beat thousands of noisy ones. Providers' minimums are tiny, but plan on **hundreds to a few thousand** examples for a classification or format task.
- **Cover the distribution:** real inputs (from logs, redacted), every class including rare ones, edge cases, inputs in the languages and scripts users actually type.
- **Consistent format:** the same system prompt and output format in every example, and the same prompt at inference as in training.
- **Clean:** deduplicate, fix labels that contradict each other, and keep test examples out of training (no leakage).
- **Write labelling guidelines** and double-label a subset, exactly as in [Measuring your work honestly](lesson:honest-metrics).

## Evaluate before and after

A fine-tune without an eval is a guess. Build the eval set **before** training, from held-out, hand-labelled data, and compare:

1. the **current system** (e.g. a large model with a good prompt),
2. the **small base model with the same prompt** (is fine-tuning even needed?),
3. the **fine-tuned model**,

on the task metric (per-class precision and recall, field accuracy…) **and** on latency and cost. Then check what you might have broken.

### Catastrophic forgetting

Training hard on a narrow task can degrade the model's general abilities, such as instruction following, other languages and safety behaviour. That's **catastrophic forgetting**. LoRA reduces it (research summarised it as "LoRA learns less and forgets less") but doesn't eliminate it. Mitigations: fewer epochs and a lower learning rate, mixing some general instruction data into training, and keeping a small **general-capability regression set** in your evals.

## Serving fine-tuned models

| Option | How | Trade-off |
|---|---|---|
| **Hosted fine-tune** | Provider trains and serves it; you call a model ID | No infra; per-token price often higher than the base model; locked to that provider |
| **Merged weights** | Merge LoRA into the base; serve like any model | Zero overhead; a full model copy per fine-tune |
| **Base + adapters** | One base model in memory, adapters loaded per request (multi-LoRA serving in engines like vLLM) | Many fine-tunes cheaply; small per-request overhead |

Version the **base model, adapter, training data and eval results together**, so you can roll back.

### Hosted fine-tuning APIs vs open models

| | Hosted fine-tuning API | Open-weights model |
|---|---|---|
| Effort | Upload JSONL, start a job | GPUs, training code, serving |
| Model choice | What the provider offers | Any open model family |
| Control | A few hyperparameters | Everything: LoRA config, data mix, quantisation |
| Data | Leaves your environment (check terms) | Can stay on your own infrastructure |
| Portability | Tied to the provider | The weights are yours |

For government data with residency rules, the open-model route is often the only one available.

## Quantisation: why 7B models run on your laptop

**Quantisation** stores weights with fewer bits. Weight memory is roughly parameters × bytes per parameter:

| Precision | Bytes per parameter | 7B model | 70B model |
|---|---|---|---|
| FP32 | 4 | 28 GB | 280 GB |
| FP16 / BF16 | 2 | 14 GB | 140 GB |
| INT8 | 1 | 7 GB | 70 GB |
| 4-bit | about 0.5 | about 4 GB | about 35–40 GB |

Add memory for the KV cache, which grows with context length, and runtime overhead.

**Why it also makes models faster:** decoding is limited mostly by **memory bandwidth**, since every token needs all the weights read from memory. Fewer bytes per weight means more tokens per second.

**The cost is quality.** 8-bit is usually close to lossless; 4-bit loses a little, more on hard reasoning; below 4 bits degradation gets noticeable. Always eval the quantised model on your task.

**Formats you'll meet:**
- **GGUF:** the file format of llama.cpp, used by **Ollama and LM Studio**. Names like `Q4_K_M` or `Q8_0` encode the bit width and method; `Q4_K_M` is a popular quality/size balance. GGUF runs on CPUs, Apple Silicon and GPUs, splitting layers between them.
- **GPTQ, AWQ:** post-training quantisation methods aimed at GPU serving.
- **bitsandbytes:** on-the-fly 8/4-bit loading in Hugging Face, which QLoRA uses.

::video{id="mNE_d-C82lI" title="Which Quantization Method is Right for You? (GPTQ vs. GGUF vs. AWQ) — Maarten Grootendorst"}

:::yourwork[Ollama, LM Studio and super-agent]
super-agent supports Ollama and LM Studio as providers, so you've already run quantised GGUF models locally. Be ready to explain what the quantisation tag on the model you pulled means, roughly how much memory it needed and why, and how its answers compared with the hosted models behind the same interface. "I ran the same task through Bedrock and a local 4-bit model and saw X" is a strong, concrete answer, but only if you actually try it. A 30-minute experiment is worth doing.
:::

## Case study: replace the LLM intent router with a small classifier

Your MeitY router uses an LLM call to classify every message as greeting, harmful or question. That's a textbook fine-tuning candidate: narrow, high-volume, latency-sensitive, with plenty of real inputs in the logs.

1. **Collect** a few weeks of logged messages (PII redacted).
2. **Label.** Let the current LLM router (or a stronger model) pre-label them as the teacher, then hand-review a sample plus every case where models disagree. Hand-label a separate **test set**.
3. **Baselines first:** the current LLM router on the test set; a keyword rule; **embeddings + logistic regression** (often surprisingly strong, and trivial to run).
4. **Fine-tune** a small encoder model (sketch below). Encoders with ~100–300M parameters are small enough that full fine-tuning is also cheap; LoRA is shown to practise the technique.
5. **Evaluate** per-class precision and recall, especially **questions misrouted to "greeting"**, plus p50/p95 latency and cost.
6. **Deploy with a safety net:** below a confidence threshold, treat the message as a question (fail toward the safe, expensive path) or fall back to the LLM router.
7. **Monitor** class shares and confidence over time, and retrain when traffic drifts.

What you'd typically gain: classification in milliseconds on a CPU instead of an API round trip, near-zero marginal cost, and no message leaving your servers for this step. What you'd measure before claiming any of it: the numbers in step 5.

```python
# ILLUSTRATIVE SKETCH: LoRA fine-tune of a small encoder as an intent classifier.
# pip install torch transformers peft datasets accelerate   (checked with transformers 5.x, peft 0.21)
# Data files: JSONL lines like {"text": "namaste", "label": 0}. Use real, hand-checked data.
import numpy as np
from datasets import load_dataset
from peft import LoraConfig, TaskType, get_peft_model
from transformers import (AutoModelForSequenceClassification, AutoTokenizer,
                          DataCollatorWithPadding, Trainer, TrainingArguments)

LABELS = ["greeting", "harmful", "question"]
id2label = dict(enumerate(LABELS))
label2id = {name: i for i, name in id2label.items()}
BASE = "xlm-roberta-base"            # multilingual encoder: handles Hindi, English and mixed text

ds = load_dataset("json", data_files={"train": "router_train.jsonl", "test": "router_test.jsonl"})
tok = AutoTokenizer.from_pretrained(BASE)
ds = ds.map(lambda batch: tok(batch["text"], truncation=True, max_length=128), batched=True)

model = AutoModelForSequenceClassification.from_pretrained(
    BASE, num_labels=len(LABELS), id2label=id2label, label2id=label2id)
model = get_peft_model(model, LoraConfig(
    task_type=TaskType.SEQ_CLS,      # keeps the new classification head trainable
    r=8, lora_alpha=16, lora_dropout=0.1,
    target_modules=["query", "value"],   # attention projections; names differ per architecture
))
model.print_trainable_parameters()   # LoRA matrices + classifier head: a small fraction of the model

def compute_metrics(eval_pred):
    logits, labels = eval_pred
    preds = np.argmax(logits, axis=-1)
    q = label2id["question"]
    return {
        "accuracy": float((preds == labels).mean()),
        "question_recall": float(((preds == q) & (labels == q)).sum() / max((labels == q).sum(), 1)),
    }

trainer = Trainer(
    model=model,
    args=TrainingArguments(output_dir="router-lora", learning_rate=2e-4, num_train_epochs=3,
                           per_device_train_batch_size=16, eval_strategy="epoch"),
    train_dataset=ds["train"], eval_dataset=ds["test"],
    data_collator=DataCollatorWithPadding(tok), compute_metrics=compute_metrics,
)
trainer.train()
model.save_pretrained("router-lora")  # saves only the adapter and head, not the base model
```

For a **decoder LLM** (QLoRA), the changes are: load with `BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=torch.bfloat16)`, call `prepare_model_for_kbit_training(model)`, use `task_type=TaskType.CAUSAL_LM`, and target the model's projection layers (in Llama-style models, `q_proj`, `k_proj`, `v_proj`, `o_proj`). Train on chat-formatted SFT data. 4-bit loading needs a CUDA GPU.

## Check yourself

:::question[When would you fine-tune instead of using RAG?]
When what's missing is behaviour rather than knowledge: a consistent format or style, a narrow skill, or making a small model do a large model's narrow job more cheaply and quickly. For private, changing or citable facts I use RAG, because fine-tuning doesn't store facts reliably, can't cite, and goes stale. I try prompting and structured outputs first, and only fine-tune with a few hundred good examples and an eval set to prove the gain.
:::

:::question[What is LoRA and why is it cheap?]
LoRA freezes the base weights and learns the update as the product of two thin matrices, B times A, with a small rank r. For a 4096 by 4096 matrix at r = 8, that's about 65 thousand trainable parameters instead of 16.8 million, so gradients and optimiser state shrink dramatically. The output is a small adapter that can be merged into the weights for zero added latency, or kept separate so one base model serves many fine-tunes.
:::

:::question[What does QLoRA add on top of LoRA?]
It keeps the frozen base model in 4-bit NF4 precision and trains 16-bit LoRA adapters on top, with gradients flowing through the dequantised 4-bit weights. Double quantisation and paged optimisers save more memory. The result is fine-tuning very large models on a single GPU, with quality close to 16-bit fine-tuning in the paper's benchmarks.
:::

:::question[What's the difference between SFT and DPO?]
SFT trains on input and ideal-output pairs: it teaches the model what to say. DPO trains on preference triples (prompt, chosen answer, rejected answer) and makes the chosen one more likely than the rejected one, without training a separate reward model or running reinforcement learning. Typically SFT comes first for the task, then DPO for qualities that are easier to compare than to write, like tone or concision.
:::

:::question[What is distillation, and what should you watch out for?]
A large teacher model generates outputs or labels on many real inputs, and a small student model is trained on them, so the student copies the teacher's behaviour on that narrow task at a fraction of the cost. Watch the teacher provider's terms of use, and hand-label the test set, otherwise you're measuring agreement with the teacher, including its mistakes, instead of correctness.
:::

:::question[What is catastrophic forgetting and how do you guard against it?]
It's when fine-tuning on a narrow task degrades the model's general abilities, like instruction following, other languages or safety behaviour. LoRA reduces it but doesn't remove it. I use fewer epochs and a lower learning rate, mix in some general data, and keep a general-capability regression set in the evals alongside the task metrics.
:::

:::question[Why can a 7B model run on a laptop?]
Quantisation. At 16-bit, 7 billion parameters need about 14 GB just for the weights; at 4-bit it's around 4 GB, which fits in laptop memory. Tools like Ollama and LM Studio run quantised GGUF files through llama.cpp-style engines on CPU, Apple Silicon or GPU. It's also faster, because decoding is memory-bandwidth bound, at the cost of some quality, which should be checked with evals.
:::

:::question[How much data do you need to fine-tune, and how do you know it worked?]
For a classification or format task, typically hundreds to a few thousand high-quality, consistent examples covering real inputs and edge cases. Quality matters more than volume. I know it worked by comparing on a held-out, hand-labelled test set: the current system, the small base model with the same prompt, and the fine-tuned model, on the task metric plus latency and cost, and on a regression set for general abilities.
:::

:::question[How would you replace an LLM intent router with a fine-tuned model?]
Collect real logged messages, pre-label them with the current router as a teacher, hand-review disagreements, and hand-label a separate test set. Compare against baselines, including embeddings plus logistic regression, then fine-tune a small encoder. I'd judge it on per-class precision and recall, especially real questions misrouted as greetings, plus latency and cost. In production I'd add a confidence threshold that falls back to treating the message as a question.
:::

## Say it out loud

1. Answer "should we fine-tune or use RAG for an assistant over DoPT recruitment rules?" in 60 seconds, with a clear decision.
2. Explain LoRA to a backend engineer using the 4096 × 4096 matrix example, without notes.
3. Walk through the intent-router replacement plan, ending with the exact metric you'd show to prove it's safe.
