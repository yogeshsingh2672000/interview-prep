---
title: Fine-Tuning, LoRA और Quantisation — कब और कैसे
summary: Prompting, RAG और fine-tuning के बीच वजह के साथ फ़ैसला करें, SFT, DPO, distillation, LoRA और QLoRA को उस level पर समझाएँ जिसकी interviewers उम्मीद करते हैं, किसी fine-tune के लिए data और evals plan करें, और समझें कि quantised models आपके laptop पर क्यों चल जाते हैं।
week: 10
order: 2
minutes: 28
tags: [llm, fine-tuning, lora, qlora, quantization, distillation]
source_hash: b863ee5502bb
---

"क्या हमें fine-tune करना चाहिए?" AI-engineering interviews के सबसे आम सवालों में से एक है, और सबसे आम गलत जवाब है "हाँ, ताकि इसे हमारा data सिखा सकें"। यह lesson पहले आपको decision framework देता है, फिर इतने mechanics (LoRA, QLoRA, quantisation) कि आप समझा सकें कि ये techniques *क्यों* काम करती हैं और इनकी cost क्या है।

AI Engineer role के लिए आपको models train करने की ज़रूरत नहीं है। लेकिन आपको यह ज़रूर पता होना चाहिए कि fine-tune कब सही tool है, उसके लिए कौन सा data चाहिए, और आप कैसे साबित करेंगे कि उससे फ़ायदा हुआ।

## हर technique असल में क्या बदलती है

| Technique | क्या बदलता है | किसमें अच्छी | किसमें कमज़ोर |
|---|---|---|---|
| **Prompting** | हर request के साथ भेजे जाने वाले instructions और examples | तेज़ iteration, format, tone, task framing | ऐसा behaviour जिसके लिए सैकड़ों examples चाहिए; बहुत लंबे prompts महँगे पड़ते हैं |
| **RAG** | Inference के समय उपलब्ध **knowledge** | Private, ताज़ा, citable facts; per-user access control | Model *कैसे* behave करता है या लिखता है, उसे बदलना |
| **Fine-tuning** | Model के **weights**, यानी उसका default **behaviour** | Consistent format और style, narrow skills, किसी बड़े model का narrow काम एक **छोटे** model से करवाना | Facts को reliably जोड़ना: कोई citations नहीं, पुराना पड़ जाता है, confident hallucination बढ़ा सकता है |

एक line का rule: **knowledge के लिए RAG, behaviour के लिए fine-tuning, और दोनों के लिए पहले prompting।**

:::warning[Classic जाल: "इसे हमारे documents पर fine-tune कर दो"]
Documents पर fine-tuning model को आपके documents *जैसा सुनाई देना* सिखाती है, उन्हें reliably *याद रखना* नहीं। यह sources cite नहीं कर सकता, जब भी कोई document बदले तो retraining चाहिए, यह लागू नहीं कर सकता कि कौन क्या देख सकता है, और यह fluent, confident, गलत details देने लगता है। "हमारी policies के बारे में सवालों के जवाब दो" के लिए जवाब RAG है। Fine-tuning और RAG को मिलाया जा सकता है: format और behaviour के लिए fine-tune करें, facts के लिए retrieve करें।
:::

### एक decision path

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

| Scenario | चुनाव | क्यों |
|---|---|---|
| Recruitment rules के बारे में नागरिकों के सवालों के जवाब देना | RAG | Facts बदलते हैं, answers में citations चाहिए |
| हमेशा हमारी exact JSON report shape में output देना | Structured outputs + prompt; fine-tune तभी जब वो plateau हो जाए | Schema enforcement ज़्यादातर काम कर देता है |
| महीने में 100k messages को 3 intents में classify करना | Fine-tuned small model | Narrow task, high volume: सस्ता और तेज़ |
| हमारी support team की आवाज़ में लिखना | Few-shot prompt; fine-tune तब जब examples prompt में न समाएँ | Style behaviour है |
| ऐसी skill जो base model बिल्कुल नहीं कर पाता | पहले बड़ा model; fine-tune सिर्फ़ बहुत सारे data के साथ | Fine-tuning skills बनाने से ज़्यादा उन्हें निखारती है |

::video{id="zYGDpG-pTho" title="RAG vs Fine-Tuning vs Prompt Engineering: Optimizing AI Models — IBM Technology"}

:::interview[Model answer: "X के लिए हमें fine-tune करना चाहिए या RAG इस्तेमाल करना चाहिए?"]
"पहले मैं पूछूँगा कि कमी किस चीज़ की है: knowledge की या behaviour की। अगर model को ऐसे facts चाहिए जो private हैं, अक्सर बदलते हैं, या जिन्हें cite करना ज़रूरी है, तो वो RAG है, क्योंकि fine-tuning facts को reliably store नहीं करती और पुरानी पड़ जाती है। अगर model को काफ़ी पता है लेकिन वो consistently behave नहीं करता, जैसे कोई format, कोई style, या कोई narrow classification, तो मैं पहले prompting और structured outputs को पूरी तरह आज़माऊँगा, फिर fine-tune तब करूँगा जब मेरे पास कुछ सौ अच्छे examples और एक eval set हो जिससे साबित हो कि फ़ायदा हुआ। Fine-tune करने की दूसरी मज़बूत वजह economics है: किसी narrow task पर बड़े model के behaviour को एक छोटे model में distil करना, जो high volume पर काफ़ी सस्ता और तेज़ है। अक्सर जवाब दोनों होता है: facts के लिए RAG, output behaviour के लिए एक हल्का fine-tune।"
:::

## Fine-tuning के प्रकार

[Models कैसे काम करते हैं](lesson:llm-how-models-work) से एक छोटा recap: models को बहुत बड़े text corpora पर **pretrain** किया जाता है (यह आप कभी नहीं करते), फिर SFT और preference tuning से **post-train** किया जाता है ताकि वो assistants बन सकें। आपका fine-tune इसके ऊपर एक छोटा सा extra step है।

### Full fine-tuning

**हर** weight update करें। यह सबसे expressive option है और सबसे महँगा भी। Mixed precision में Adam optimiser के साथ, training को activations से पहले ही लगभग **16 bytes per parameter** चाहिए (weights, gradients और optimiser states): **7B model के लिए लगभग 112 GB**। इसका मतलब है कई बड़े GPUs, और हर fine-tune model की एक full-size copy बनाता है।

### Supervised fine-tuning (SFT)

**Input → ideal output** pairs पर train करें; loss output tokens पर compute होता है। "Fine-tuning" का आमतौर पर यही मतलब होता है। Data typically chat format में JSONL होता है:

```json
{"messages": [{"role": "system", "content": "Classify the message: greeting, harmful or question."}, {"role": "user", "content": "namaste, kaise ho?"}, {"role": "assistant", "content": "greeting"}]}
```

### Preference tuning: RLHF और DPO

कुछ qualities को दिखाने से ज़्यादा आसान है उन्हें परखना: "यह answer उस answer से बेहतर है"। **RLHF** human preference pairs पर एक reward model train करता है, फिर reinforcement learning से LLM को उसके against optimise करता है; यह powerful है लेकिन complex। **DPO** (Direct Preference Optimization) reward model और RL loop दोनों को skip करता है: यह सीधे `(prompt, chosen, rejected)` triples पर train करता है, और model को इस तरह धकेलता है कि chosen answer, rejected answer से ज़्यादा likely हो जाए। Tone, helpfulness और "concise answers को prefer करो" जैसी चीज़ों के लिए आप DPO इस्तेमाल करेंगे, आमतौर पर SFT के **बाद**।

### Distillation

एक बड़े **teacher** model से बहुत सारे real inputs पर outputs (labels, answers, reasoning) बनवाएँ, फिर उन पर एक छोटे **student** model को train करें। Student **उस narrow task पर** teacher का behaviour सीख लेता है, inference cost के छोटे से हिस्से में। दो सावधानियाँ: teacher provider की terms check करें (कुछ अपने outputs पर दूसरे models train करने पर रोक लगाते हैं), और अपना **test set** हाथ से label करें, ताकि आप teacher की गलतियों के against नहीं, सच के against measure करें।

## PEFT और LoRA

**Parameter-efficient fine-tuning (PEFT)** base model को freeze कर देती है और थोड़े से नए parameters train करती है। **LoRA (Low-Rank Adaptation)** इनमें सबसे ज़्यादा इस्तेमाल होती है।

**Intuition.** Fine-tuning एक weight matrix W को किसी update ΔW से बदलती है। LoRA का दाँव, जिसे original paper के experiments support करते हैं, यह है कि इस update की **intrinsic rank कम** होती है: इसे दो पतली matrices के product से approximate किया जा सकता है। एक पूरी d × k matrix ΔW सीखने की बजाय, एक छोटी rank **r** के साथ **B (d × r)** और **A (r × k)** सीखें, और ΔW = B·A इस्तेमाल करें।

```mermaid
flowchart LR
    X["Input x"] --> W["Frozen W, d by k"]
    X --> A["A, r by k, trainable"]
    A --> B["B, d by r, trainable, starts at zero"]
    W --> S["Output: Wx plus scale times BAx"]
    B --> S
```

**यह सस्ता क्यों है।** एक 4096 × 4096 attention projection के लिए, full fine-tuning 16.8M parameters train करती है। r = 8 के साथ LoRA 8 × (4096 + 4096) = **65,536** train करती है, लगभग **0.4%**। पूरे model में trainable parameters कई orders of magnitude गिर जाते हैं, इसलिए gradients और optimiser state भी उसी हिसाब से छोटे हो जाते हैं। LoRA paper ने GPT-3 175B के लिए 10,000× कम trainable parameters और लगभग 3× कम GPU memory report की।

**Knobs:**
- **r (rank):** update की capacity। 8–16 आम है; ज़्यादा r ज़्यादा सीखता है और ज़्यादा cost करता है।
- **alpha:** update को scale करता है (effective scale alpha / r)। अक्सर r या 2r पर set किया जाता है।
- **target modules:** किन weight matrices पर adapters लगें, आमतौर पर attention projections (query, key, value, output) और अक्सर MLP layers भी।
- **B zero से शुरू होता है,** इसलिए step 0 पर model बिल्कुल base model ही होता है।

**Deployment के फ़ायदे.** Training के बाद आप B·A को W में **merge** कर सकते हैं, जिससे inference latency में कोई extra बढ़ोतरी नहीं होती। या adapter को अलग रखें: यह कुछ megabytes का होता है, इसलिए GPU memory में एक base model **कई adapters** serve कर सकता है, जो हर request पर बदले जाते हैं।

::video{id="PXWYUTMt-AU" title="LoRA: Low-Rank Adaptation of Large Language Models, explained visually with PyTorch code — Umar Jamil"}

### QLoRA

**QLoRA** frozen base model को **4-bit precision** में load करती है (NF4 नाम का एक format, जो normally distributed weights के लिए design किया गया है) और उसके ऊपर 16-bit में LoRA adapters train करती है। Gradients 4-bit weights से होकर, जो on the fly dequantise होते हैं, adapters तक पहुँचते हैं। दो extra tricks memory बचाती हैं: **double quantisation** (quantisation constants को भी quantise करना) और **paged optimisers** (spikes के दौरान optimiser state को CPU memory में भेज देना)। Paper ने एक 65B model को एक single 48 GB GPU पर fine-tune किया, और अपने benchmarks पर 16-bit fine-tuning जितनी quality पाई। Practice में, एक 7–8B model अक्सर एक consumer या free-tier cloud GPU पर train हो जाता है।

:::interview[Model answer: "LoRA समझाइए"]
"Fine-tuning के दौरान पूरी weight matrix update करने की बजाय, LoRA उसे freeze कर देती है और बदलाव को दो छोटी matrices, B गुणा A, के product के रूप में सीखती है, 8 या 16 जैसी low rank r के साथ। दाँव यह है कि task-specific update low-rank होता है, और practice में यह अच्छा काम करता है। 4096-by-4096 matrix के लिए यह 16.8 million की बजाय लगभग 65 हज़ार trainable parameters हैं, इसलिए memory और compute तेज़ी से गिरते हैं, और नतीजा कुछ megabytes का एक adapter होता है। Serving के समय मैं इसे weights में merge कर सकता हूँ ताकि latency न बढ़े, या adapters को अलग रखकर एक base model पर कई fine-tunes serve कर सकता हूँ। QLoRA इससे आगे जाकर frozen base को 4-bit में रखती है, इसीलिए 7-billion-parameter वाले fine-tunes एक single GPU पर आ जाते हैं।"
:::

## Data: कितना, किस format में, किस quality का

- **Quality, quantity से बेहतर है।** कुछ सौ consistent, सही, विविध examples हज़ारों noisy examples से बेहतर हैं। Providers के minimums बहुत छोटे हैं, लेकिन किसी classification या format task के लिए **सैकड़ों से कुछ हज़ार** examples का plan करें।
- **Distribution cover करें:** real inputs (logs से, redacted), हर class जिसमें rare classes भी हों, edge cases, उन languages और scripts में inputs जिनमें users असल में type करते हैं।
- **Consistent format:** हर example में वही system prompt और output format, और inference पर वही prompt जो training में था।
- **Clean:** deduplicate करें, आपस में टकराने वाले labels ठीक करें, और test examples को training से बाहर रखें (कोई leakage नहीं)।
- **Labelling guidelines लिखें** और एक subset को दो बार label करें, बिल्कुल वैसे जैसे [अपने काम को ईमानदारी से measure करना](lesson:honest-metrics) में है।

## पहले और बाद में evaluate करें

Eval के बिना fine-tune एक अंदाज़ा है। Eval set को training से **पहले** बनाएँ, held-out, हाथ से label किए गए data से, और इनकी तुलना करें:

1. **मौजूदा system** (जैसे अच्छे prompt वाला एक large model),
2. **वही prompt वाला small base model** (क्या fine-tuning की ज़रूरत भी है?),
3. **fine-tuned model**,

task metric (per-class precision और recall, field accuracy…) पर **और** latency और cost पर। फिर check करें कि आपने क्या तोड़ दिया हो सकता है।

### Catastrophic forgetting

किसी narrow task पर ज़ोर से training करने से model की general abilities बिगड़ सकती हैं, जैसे instruction following, दूसरी languages और safety behaviour। इसे **catastrophic forgetting** कहते हैं। LoRA इसे कम करती है (research ने इसे ऐसे summarise किया: "LoRA learns less and forgets less") लेकिन ख़त्म नहीं करती। बचाव: कम epochs और कम learning rate, training में थोड़ा general instruction data मिलाना, और अपने evals में एक छोटा **general-capability regression set** रखना।

## Fine-tuned models को serve करना

| Option | कैसे | Trade-off |
|---|---|---|
| **Hosted fine-tune** | Provider train और serve करता है; आप एक model ID call करते हैं | कोई infra नहीं; per-token price अक्सर base model से ज़्यादा; उस provider से बँधे |
| **Merged weights** | LoRA को base में merge करें; किसी भी model की तरह serve करें | Zero overhead; हर fine-tune के लिए एक full model copy |
| **Base + adapters** | Memory में एक base model, हर request पर adapters load होते हैं (vLLM जैसे engines में multi-LoRA serving) | कई fine-tunes सस्ते में; per-request थोड़ा overhead |

**Base model, adapter, training data और eval results को साथ में version करें**, ताकि आप roll back कर सकें।

### Hosted fine-tuning APIs vs open models

| | Hosted fine-tuning API | Open-weights model |
|---|---|---|
| मेहनत | JSONL upload करें, एक job शुरू करें | GPUs, training code, serving |
| Model का चुनाव | जो provider देता है | कोई भी open model family |
| Control | कुछ hyperparameters | सब कुछ: LoRA config, data mix, quantisation |
| Data | आपके environment से बाहर जाता है (terms check करें) | आपके अपने infrastructure पर रह सकता है |
| Portability | Provider से बँधा | Weights आपके हैं |

Residency rules वाले सरकारी data के लिए, अक्सर open-model वाला रास्ता ही इकलौता उपलब्ध रास्ता होता है।

## Quantisation: 7B models आपके laptop पर क्यों चलते हैं

**Quantisation** weights को कम bits में store करता है। Weight memory लगभग parameters × bytes per parameter होती है:

| Precision | Bytes per parameter | 7B model | 70B model |
|---|---|---|---|
| FP32 | 4 | 28 GB | 280 GB |
| FP16 / BF16 | 2 | 14 GB | 140 GB |
| INT8 | 1 | 7 GB | 70 GB |
| 4-bit | लगभग 0.5 | लगभग 4 GB | लगभग 35–40 GB |

KV cache के लिए memory जोड़ें, जो context length के साथ बढ़ता है, और runtime overhead भी।

**यह models को तेज़ भी क्यों बनाता है:** decoding ज़्यादातर **memory bandwidth** से सीमित होती है, क्योंकि हर token के लिए सारे weights memory से पढ़ने पड़ते हैं। Per weight कम bytes का मतलब है ज़्यादा tokens per second।

**कीमत quality है।** 8-bit आमतौर पर लगभग lossless होता है; 4-bit थोड़ा खोता है, मुश्किल reasoning पर ज़्यादा; 4 bits से नीचे गिरावट साफ़ दिखने लगती है। Quantised model को हमेशा अपने task पर eval करें।

**Formats जिनसे आपका सामना होगा:**
- **GGUF:** llama.cpp का file format, जिसे **Ollama और LM Studio** इस्तेमाल करते हैं। `Q4_K_M` या `Q8_0` जैसे names bit width और method को encode करते हैं; `Q4_K_M` quality/size का एक popular balance है। GGUF CPUs, Apple Silicon और GPUs पर चलता है, और layers को उनके बीच बाँट देता है।
- **GPTQ, AWQ:** post-training quantisation methods, जो GPU serving के लिए बने हैं।
- **bitsandbytes:** Hugging Face में on-the-fly 8/4-bit loading, जिसे QLoRA इस्तेमाल करती है।

::video{id="mNE_d-C82lI" title="Which Quantization Method is Right for You? (GPTQ vs. GGUF vs. AWQ) — Maarten Grootendorst"}

:::yourwork[Ollama, LM Studio और super-agent]
super-agent Ollama और LM Studio को providers के रूप में support करता है, इसलिए आप पहले ही quantised GGUF models locally चला चुके हैं। यह समझाने के लिए तैयार रहें कि आपने जो model pull किया उसके quantisation tag का क्या मतलब है, उसे मोटे तौर पर कितनी memory चाहिए थी और क्यों, और उसी interface के पीछे hosted models से उसके answers की तुलना कैसी रही। "मैंने एक ही task Bedrock और एक local 4-bit model से चलाया और X देखा" एक मज़बूत, ठोस जवाब है, लेकिन तभी जब आप सच में इसे आज़माएँ। 30 minute का एक experiment करने लायक है।
:::

## Case study: LLM intent router को एक छोटे classifier से बदलना

आपका MeitY router हर message को greeting, harmful या question में classify करने के लिए एक LLM call इस्तेमाल करता है। यह fine-tuning का textbook candidate है: narrow, high-volume, latency-sensitive, और logs में भरपूर real inputs के साथ।

1. **Collect करें** कुछ हफ़्तों के logged messages (PII redacted)।
2. **Label करें।** मौजूदा LLM router (या कोई ज़्यादा मज़बूत model) को teacher बनाकर उनसे pre-label करवाएँ, फिर एक sample और हर वो case जहाँ models असहमत हों, हाथ से review करें। एक अलग **test set** हाथ से label करें।
3. **पहले baselines:** test set पर मौजूदा LLM router; एक keyword rule; **embeddings + logistic regression** (अक्सर हैरानी की हद तक मज़बूत, और चलाना बहुत आसान)।
4. एक छोटे encoder model को **fine-tune करें** (नीचे sketch है)। ~100–300M parameters वाले encoders इतने छोटे हैं कि full fine-tuning भी सस्ती है; technique का अभ्यास करने के लिए LoRA दिखाई गई है।
5. Per-class precision और recall को **evaluate करें**, ख़ासकर **"greeting" पर misroute हुए questions**, plus p50/p95 latency और cost।
6. **Safety net के साथ deploy करें:** किसी confidence threshold से नीचे, message को question मानें (safe, महँगे path की तरफ़ fail करें) या LLM router पर fall back करें।
7. समय के साथ class shares और confidence को **monitor करें**, और traffic drift होने पर retrain करें।

आपको typically क्या मिलेगा: API round trip की जगह CPU पर milliseconds में classification, लगभग zero marginal cost, और इस step के लिए कोई message आपके servers से बाहर नहीं जाता। इनमें से किसी का भी दावा करने से पहले आप क्या measure करेंगे: step 5 वाले numbers।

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

एक **decoder LLM** (QLoRA) के लिए बदलाव ये हैं: `BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=torch.bfloat16)` के साथ load करें, `prepare_model_for_kbit_training(model)` call करें, `task_type=TaskType.CAUSAL_LM` इस्तेमाल करें, और model की projection layers को target करें (Llama-style models में `q_proj`, `k_proj`, `v_proj`, `o_proj`)। Chat-formatted SFT data पर train करें। 4-bit loading के लिए CUDA GPU चाहिए।

## खुद को जाँचें

:::question[आप RAG की बजाय fine-tune कब करेंगे?]
जब कमी knowledge की नहीं बल्कि behaviour की हो: एक consistent format या style, एक narrow skill, या किसी बड़े model का narrow काम एक छोटे model से सस्ते और तेज़ी से करवाना। Private, बदलते या citable facts के लिए मैं RAG इस्तेमाल करता हूँ, क्योंकि fine-tuning facts को reliably store नहीं करती, cite नहीं कर सकती, और पुरानी पड़ जाती है। मैं पहले prompting और structured outputs आज़माता हूँ, और fine-tune तभी करता हूँ जब कुछ सौ अच्छे examples और gain साबित करने के लिए एक eval set हो।
:::

:::question[LoRA क्या है और यह सस्ती क्यों है?]
LoRA base weights को freeze करती है और update को दो पतली matrices, B गुणा A, के product के रूप में सीखती है, एक छोटी rank r के साथ। r = 8 पर 4096 by 4096 matrix के लिए यह 16.8 million की बजाय लगभग 65 हज़ार trainable parameters हैं, इसलिए gradients और optimiser state बहुत छोटे हो जाते हैं। Output एक छोटा adapter है जिसे weights में merge किया जा सकता है ताकि latency न बढ़े, या अलग रखा जा सकता है ताकि एक base model कई fine-tunes serve करे।
:::

:::question[QLoRA, LoRA के ऊपर क्या जोड़ती है?]
यह frozen base model को 4-bit NF4 precision में रखती है और उसके ऊपर 16-bit LoRA adapters train करती है, जिसमें gradients dequantised 4-bit weights से होकर जाते हैं। Double quantisation और paged optimisers और memory बचाते हैं। नतीजा है बहुत बड़े models को एक single GPU पर fine-tune करना, paper के benchmarks में 16-bit fine-tuning के करीब quality के साथ।
:::

:::question[SFT और DPO में क्या फ़र्क है?]
SFT input और ideal-output pairs पर train करती है: यह model को सिखाती है कि क्या कहना है। DPO preference triples (prompt, chosen answer, rejected answer) पर train करती है और chosen वाले को rejected वाले से ज़्यादा likely बनाती है, बिना अलग reward model train किए या reinforcement learning चलाए। Typically task के लिए पहले SFT आती है, फिर DPO उन qualities के लिए जिन्हें लिखने से ज़्यादा compare करना आसान है, जैसे tone या concision।
:::

:::question[Distillation क्या है, और किस बात का ध्यान रखना चाहिए?]
एक बड़ा teacher model बहुत सारे real inputs पर outputs या labels generate करता है, और उन पर एक छोटा student model train होता है, ताकि student उस narrow task पर teacher के behaviour की नकल कर सके, cost के छोटे से हिस्से में। Teacher provider की terms of use पर ध्यान दें, और test set हाथ से label करें, वरना आप correctness की जगह teacher से agreement measure कर रहे होंगे, उसकी गलतियों समेत।
:::

:::question[Catastrophic forgetting क्या है और आप इससे कैसे बचते हैं?]
यह तब होता है जब किसी narrow task पर fine-tuning से model की general abilities बिगड़ जाती हैं, जैसे instruction following, दूसरी languages या safety behaviour। LoRA इसे कम करती है लेकिन हटाती नहीं। मैं कम epochs और कम learning rate इस्तेमाल करता हूँ, थोड़ा general data मिलाता हूँ, और evals में task metrics के साथ एक general-capability regression set रखता हूँ।
:::

:::question[एक 7B model laptop पर क्यों चल सकता है?]
Quantisation। 16-bit पर 7 billion parameters को सिर्फ़ weights के लिए लगभग 14 GB चाहिए; 4-bit पर यह लगभग 4 GB है, जो laptop memory में आ जाता है। Ollama और LM Studio जैसे tools quantised GGUF files को llama.cpp-style engines से CPU, Apple Silicon या GPU पर चलाते हैं। यह तेज़ भी है, क्योंकि decoding memory-bandwidth bound है, लेकिन कुछ quality की कीमत पर, जिसे evals से check करना चाहिए।
:::

:::question[Fine-tune करने के लिए कितना data चाहिए, और आपको कैसे पता चलेगा कि यह काम कर गया?]
किसी classification या format task के लिए, typically सैकड़ों से कुछ हज़ार high-quality, consistent examples, जो real inputs और edge cases cover करें। Volume से ज़्यादा quality मायने रखती है। मुझे पता चलता है कि यह काम कर गया जब मैं एक held-out, हाथ से label किए गए test set पर तुलना करता हूँ: मौजूदा system, वही prompt वाला small base model, और fine-tuned model, task metric plus latency और cost पर, और general abilities के लिए एक regression set पर।
:::

:::question[आप एक LLM intent router को fine-tuned model से कैसे बदलेंगे?]
Real logged messages इकट्ठा करें, मौजूदा router को teacher बनाकर उन्हें pre-label करें, असहमतियों को हाथ से review करें, और एक अलग test set हाथ से label करें। Baselines से compare करें, जिनमें embeddings plus logistic regression भी हो, फिर एक छोटे encoder को fine-tune करें। मैं इसे per-class precision और recall पर परखूँगा, ख़ासकर असली questions जो greetings के रूप में misroute हुए, plus latency और cost। Production में मैं एक confidence threshold जोड़ूँगा जो fall back करके message को question मान ले।
:::

## बोलकर बताइए

1. "DoPT recruitment rules पर एक assistant के लिए हमें fine-tune करना चाहिए या RAG इस्तेमाल करना चाहिए?" का जवाब 60 seconds में दीजिए, एक साफ़ फ़ैसले के साथ।
2. 4096 × 4096 matrix वाले example से किसी backend engineer को LoRA समझाइए, बिना notes के।
3. Intent-router replacement plan को walk through कीजिए, और आख़िर में वो exact metric बताइए जो आप यह साबित करने के लिए दिखाएँगे कि यह safe है।
