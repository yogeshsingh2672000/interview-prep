---
title: LLMs कैसे काम करते हैं
summary: तीन मिनट में, बिना गोलमोल किए, समझाइए कि prompt भेजने और एक token वापस मिलने के बीच क्या होता है, और model ने उस तरह behave करना कैसे सीखा।
week: 6
order: 1
minutes: 40
tags: [llm, transformers, tokenization, training, fundamentals]
source_hash: 7233a8e2d991
---

आप दो साल से LLM features ship कर रहे हैं। यह lesson उसके नीचे वाली layer को भरता है: model असल में क्या compute करता है, उसकी cost जितनी है उतनी क्यों है, और वह कभी-कभी बातें क्यों गढ़ लेता है। Model train करने के लिए आपको maths नहीं चाहिए। आपको एक सही mental model चाहिए, ताकि जब interviewer पूछे "लंबा prompt time to first token को क्यों बढ़ाता है?", तो आप अंदाज़ा लगाने की बजाय first principles से जवाब दे सकें।

पूरा lesson एक वाक्य पर टिका है:

> **LLM एक function है जो tokens का एक sequence लेता है और अगले token पर एक probability distribution return करता है। Generation उसी function को loop में call करना है।**

बाकी सब कुछ (tokenizers, attention, KV caches, RLHF) इसी वाक्य की details हैं।

::video{id="zjkBMFhNj_g" title="[1hr Talk] Intro to Large Language Models — Andrej Karpathy"}

## Pipeline, शुरू से आख़िर तक

```mermaid
flowchart TD
    A["Prompt text"] --> B["Tokenizer: text to token IDs"]
    B --> C["Embedding lookup: one vector per token"]
    C --> D["Add position information"]
    D --> E["Transformer block x N: attention + MLP"]
    E --> F["Final vector at the last position"]
    F --> G["Unembedding: a score (logit) per vocabulary token"]
    G --> H["Softmax: probabilities"]
    H --> I["Sample one token"]
    I --> J{"Stop token or max tokens?"}
    J -- no --> K["Append token to the sequence"]
    K --> E
    J -- yes --> L["Detokenize and return text"]
```

यह तस्वीर दिमाग में रखिए। नीचे का हर section इसके एक box को zoom करके देखता है।

## Tokenization

### Words या characters क्यों नहीं?

Model को एक fixed vocabulary चाहिए। दोनों extremes fail हो जाते हैं:

- **Characters:** vocabulary बहुत छोटी, लेकिन sequences बहुत लंबे हो जाते हैं। लंबे sequences महँगे होते हैं (attention की cost length के साथ बढ़ती है), और model को meaning से पहले spelling सीखनी पड़ती है।
- **पूरे words:** sequences छोटे, लेकिन vocabulary फट पड़ती है (हर नाम, typo, URL और Hindi का हर inflection), और training में न दिखा कोई भी word represent ही नहीं हो सकता।

**Subword tokenization** बीच का रास्ता है। आम words एक token बन जाते हैं, rare words टुकड़ों में बँट जाते हैं, और कुछ भी हो, उसे फिर भी represent किया जा सकता है।

### Byte Pair Encoding (BPE), algorithm

ज़्यादातर modern LLM tokenizers byte-level BPE इस्तेमाल करते हैं। इसे train करना हैरानी की हद तक simple है:

1. Training text को UTF-8 bytes में बदलिए। आपकी शुरुआती vocabulary 256 possible byte values है, इसलिए कोई भी string encode हो सकती है।
2. Tokens के हर adjacent pair को गिनिए।
3. सबसे ज़्यादा आने वाले pair को merge करके एक नया token बनाइए, और उस merge को record कीजिए।
4. तब तक दोहराइए जब तक vocabulary target size तक न पहुँच जाए (GPT-2 के लिए लगभग 50k, `cl100k_base` के लिए लगभग 100k, `o200k_base` के लिए लगभग 200k)।

नए text को encode करने के लिए सीखे गए merges को उसी order में replay किया जाता है। यह रहा एक working implementation जिसे आप चला सकते हैं:

```python
from collections import Counter

def get_pair_counts(ids: list[int]) -> Counter:
    return Counter(zip(ids, ids[1:]))

def merge(ids: list[int], pair: tuple[int, int], new_id: int) -> list[int]:
    out, i = [], 0
    while i < len(ids):
        if i < len(ids) - 1 and (ids[i], ids[i + 1]) == pair:
            out.append(new_id)
            i += 2
        else:
            out.append(ids[i])
            i += 1
    return out

def train_bpe(text: str, num_merges: int) -> dict[tuple[int, int], int]:
    ids = list(text.encode("utf-8"))  # start from raw bytes: ids 0..255
    merges = {}
    for step in range(num_merges):
        counts = get_pair_counts(ids)
        if not counts:
            break
        pair = counts.most_common(1)[0][0]  # most frequent adjacent pair
        new_id = 256 + step
        ids = merge(ids, pair, new_id)
        merges[pair] = new_id
    return merges

def encode(text: str, merges: dict) -> list[int]:
    ids = list(text.encode("utf-8"))
    for pair, new_id in merges.items():  # replay merges in the order learned
        ids = merge(ids, pair, new_id)
    return ids

corpus = "low lower lowest newer newest wider widest " * 50
merges = train_bpe(corpus, num_merges=30)
print(len("lowest newest".encode()), "bytes ->", len(encode("lowest newest", merges)), "tokens")  # 13 -> 4
print(len("lowest pizza".encode()), "bytes ->", len(encode("lowest pizza", merges)), "tokens")    # 12 -> 7
```

जो text training data जैसा दिखता है, वह अच्छे से compress होता है। जो नहीं दिखता ("pizza"), वह लगभग एक token per byte पर लौट आता है। Real tokenizers दो चीज़ें और जोड़ते हैं: एक regex जो text को पहले से split कर देता है ताकि merges कभी word या punctuation की boundaries पार न करें, और **special tokens**, जैसे `<|endoftext|>` या chat-template markers जो system, user और assistant turns को अलग करते हैं।

::video{id="zduSFxRajkE" title="Let's build the GPT Tokenizer — Andrej Karpathy"}

### Tokens words क्यों नहीं हैं

- English के लिए एक मोटा rule of thumb है **लगभग 4 characters, या लगभग 0.75 words, per token**। यह बस rule of thumb है।
- `" hello"` (आगे space के साथ), `"Hello"` और `"HELLO"` अलग-अलग tokens हैं। Model IDs देखता है, letters नहीं।
- Numbers अनपेक्षित तरीके से split होते हैं (`"12345"` शायद `"123"` + `"45"` बने), और यही एक वजह है कि LLMs arithmetic में कमज़ोर हैं।
- Model किसी आम word के अलग-अलग characters कभी नहीं देखता, इसीलिए "strawberry में कितने r हैं?" जैसा सवाल पहले fail हो जाता था।

### आपको क्यों परवाह करनी चाहिए: cost, latency, context

- **Cost** per token bill होती है, और output tokens आमतौर पर input tokens से कई गुना महँगे होते हैं।
- **Latency** पर output tokens हावी रहते हैं, क्योंकि वे एक-एक करके generate होते हैं (इस पर नीचे और बात होगी)।
- **Context limits** tokens में होती हैं। आपकी RAG pipeline के chunk sizes भी, अगर आप उन्हें ठीक से measure करते हैं।
- **Token counts हर tokenizer के लिए अलग होते हैं।** Claude के tokens को OpenAI के `tiktoken` से गिनेंगे तो गलत number मिलेगा। हर provider का अपना token-counting endpoint या tokenizer इस्तेमाल कीजिए।

### एक तरफ़ की बात: Hindi महँगी क्यों पड़ती है

Tokenizer अपने training data से merges सीखता है, जो ज़्यादातर English होता है। Devanagari के साथ दो extra problems हैं: UTF-8 में हर Devanagari character **3 bytes** का होता है (`"नमस्ते"` 6 characters है लेकिन 18 bytes), और Hindi के merges बहुत कम सीखे जाते हैं। इसलिए same meaning के लिए ज़्यादा tokens लगते हैं। मैंने नीचे वाले snippet से एक sentence pair measure किया:

| Tokenizer | English sentence (78 chars) | Hindi अनुवाद (65 chars) |
|---|---|---|
| `cl100k_base` (GPT-4 era) | 13 tokens | **64 tokens** (लगभग 5x) |
| `o200k_base` (GPT-4o era) | 13 tokens | **18 tokens** (लगभग 1.4x) |

```python
import tiktoken  # pip install tiktoken

samples = {
    "English": "Please submit the recruitment rules for the post of Assistant Section Officer.",
    "Hindi": "कृपया सहायक अनुभाग अधिकारी के पद के लिए भर्ती नियम प्रस्तुत करें।",
}
for name in ["cl100k_base", "o200k_base"]:
    enc = tiktoken.get_encoding(name)
    for lang, text in samples.items():
        print(f"{name:12} {lang:8} chars={len(text):3} tokens={len(enc.encode(text))}")
```

बड़ी और ज़्यादा multilingual vocabularies ने यह gap काफ़ी कम कर दिया है, लेकिन ख़त्म नहीं किया। Hindi document अब भी ज़्यादा महँगा पड़ता है, context window को जल्दी भरता है, और हर "500-token chunk" में कम content रखता है।

:::yourwork[MeitY: token tax को measure कीजिए]
आपके MeitY documents में Hindi और bilingual text है। ऊपर वाले snippet को 20 असली paragraphs पर उस model के tokenizer से चलाइए जो आप सच में इस्तेमाल करते हैं (या provider की token-counting API से)। इससे आपको "Hindi वाला path धीमा और महँगा क्यों है?" का ठोस जवाब मिलेगा, और chunk sizes को characters की बजाय tokens में set करने की वजह भी।
:::

## Embeddings: IDs से vectors तक

Token ID बस एक integer है। Model की पहली layer एक **embedding matrix** है जिसका shape `vocab_size × d_model` है (जैसे 128k × 4,096)। Token 9,906 बस row 9,906 को select करता है। ये vectors training के दौरान सीखे जाते हैं, और आख़िर में meaning को geometry के रूप में encode करने लगते हैं: जो tokens मिलते-जुलते contexts में इस्तेमाल होते हैं, वे एक-दूसरे के पास पहुँच जाते हैं।

:::warning[दो अलग चीज़ों को "embeddings" कहा जाता है]
LLM के अंदर के **token embeddings** उसकी पहली layer हैं, हर token के लिए एक vector। जो **text embeddings** आप pgvector में store करते हैं, वे एक अलग *embedding model* से आते हैं, जो पूरा passage पढ़ता है और उसकी hidden states को pool करके हर chunk के लिए एक vector बनाता है। Interviewers यह check करना पसंद करते हैं कि आपको यह फ़र्क पता है। देखें [RAG: Chunking और Embeddings](lesson:rag-chunking-embeddings)।
:::

## Transformer

::video{id="wjZofJX0v4M" title="Transformers, the tech behind LLMs (Deep Learning Chapter 5) — 3Blue1Brown"}

सोचिए कि हर token position एक vector रखती है, जिसे **residual stream** कहते हैं। Model N एक जैसे **blocks** का एक stack है (8B model में 32, सबसे बड़े models में लगभग 80 या उससे ज़्यादा)। हर block vectors पढ़ता है, एक update compute करता है, और उसे वापस जोड़ देता है। हर block में दो sub-layers होती हैं:

1. **Self-attention:** positions आपस में information exchange करती हैं ("पहले के कौन-से tokens मेरे लिए मायने रखते हैं?")।
2. **MLP (feed-forward):** हर position को अलग से, एक चौड़े two-layer network से process किया जाता है। ऐसा लगता है कि model की ज़्यादातर factual knowledge इन्हीं weights में रहती है।

Layer normalisation और residual (skip) connections गहरे stacks में training को stable रखते हैं।

### Q, K और V के साथ self-attention

यह वाक्य लीजिए: *"The animal didn't cross the street because **it** was too tired."* "it" को समझने के लिए model को "animal" से information खींचनी होगी। Attention से वह यही करता है।

हर token के vector को तीन तरह से project किया जाता है:

- **Query (Q):** "मैं क्या ढूँढ रहा हूँ?"
- **Key (K):** "मेरे अंदर क्या है?"
- **Value (V):** "अगर तुम मुझ पर attend करो, तो मैं क्या आगे दूँगा?"

हर token के लिए, उसकी query को पहले के हर token की key से compare किया जाता है (dot product, जिसे √d से scale किया जाता है)। एक softmax उन scores को weights में बदल देता है जिनका जोड़ 1 होता है, और output values का weighted sum होता है। "It" का "animal" पर बड़ा weight बनता है, इसलिए animal के बारे में information "it" की position में बहकर आ जाती है।

Decoder-only model में एक **causal mask** किसी token को अपने बाद की किसी भी चीज़ को देखने से रोकता है। NumPy में single-head causal attention यह रहा:

```python
import numpy as np

def causal_self_attention(X, Wq, Wk, Wv):
    """X: (T, d_model), one vector per token. Returns (T, d_head) and the weights."""
    Q, K, V = X @ Wq, X @ Wk, X @ Wv               # (T, d_head) each
    scores = Q @ K.T / np.sqrt(K.shape[-1])         # (T, T): how much token i attends to j
    mask = np.triu(np.ones_like(scores), k=1).astype(bool)
    scores[mask] = -np.inf                           # no peeking at future tokens
    weights = np.exp(scores - scores.max(axis=-1, keepdims=True))
    weights /= weights.sum(axis=-1, keepdims=True)   # softmax per row
    return weights @ V, weights

rng = np.random.default_rng(0)
T, d_model, d_head = 4, 8, 4
X = rng.normal(size=(T, d_model))
Wq, Wk, Wv = (rng.normal(size=(d_model, d_head)) for _ in range(3))
out, w = causal_self_attention(X, Wq, Wk, Wv)
print(np.round(w, 2))  # lower-triangular: row i only puts weight on tokens 0..i
```

Trained model में `Wq`, `Wk` और `Wv` सीखे जाते हैं। यहाँ ये random हैं, लेकिन computation का shape बिल्कुल सही है।

**Multi-head attention** ऐसे कई heads parallel में चलाता है (जैसे 32), हर एक के अपने छोटे Q/K/V projections होते हैं। अलग-अलग heads अलग-अलग relationships सीखते हैं: एक पिछले token को track करता है, एक pronouns को nouns से जोड़ता है, और कोई syntax को follow करता है। उनके outputs को concatenate करके वापस `d_model` पर project किया जाता है।

::video{id="eMlx5fFNoYc" title="Attention in transformers, step-by-step (Deep Learning Chapter 6) — 3Blue1Brown"}

### Positional information

Attention अपने आप में order को नहीं देखता: tokens को shuffle कर दीजिए, तब भी हर एक को वही weighted sum मिलेगा। इसलिए position को अलग से डालना पड़ता है:

- **Learned absolute position embeddings** (GPT-2): position 17 वाले token में "position 17" vector जोड़ दीजिए।
- **Rotary position embeddings (RoPE)**, जो ज़्यादातर modern open models इस्तेमाल करते हैं: हर query और key को उसकी position पर निर्भर एक angle से rotate कीजिए, ताकि उनके बीच का dot product उनकी *relative* दूरी पर निर्भर करे। Context बढ़ाने की कई tricks इन्हीं rotations को adjust करके काम करती हैं।

### Decoder-only, और training इसे कैसे इस्तेमाल करती है

GPT-style models **decoder-only** होते हैं: causally masked blocks का एक stack। Training में model *हर* position पर एक साथ अगला token predict करता है (position 1 token 2 को predict करती है, position 2 token 3 को, और इसी तरह), जिससे training बहुत ज़्यादा parallel हो जाती है। Inference पर यह हर step में सिर्फ़ एक नया token बना सकता है।

तुलना के लिए, **encoder-only** models (BERT-style) पूरे input को दोनों directions में देखते हैं। ये embeddings, classification और [RAG: Retrieval Quality](lesson:rag-retrieval-quality) वाले cross-encoder rerankers के लिए इस्तेमाल होते हैं। **Encoder-decoder** models (original transformer, T5) translation जैसे tasks के लिए सही हैं।

### आख़िरी vector से एक token तक

आख़िरी position के final vector को एक **unembedding** matrix से multiply किया जाता है, जिससे हर vocabulary token के लिए एक score (एक *logit*) मिलता है। Softmax logits को probabilities में बदलता है, और एक sampling strategy (temperature, top-p) उनमें से एक चुनती है। वह token जोड़ दिया जाता है और loop फिर चलता है। Sampling को [LLMs in Practice](lesson:llm-in-practice) में cover किया गया है।

## Context windows, prefill, decode और KV cache

**Context window** tokens (input plus output) की वह maximum संख्या है जिस पर model एक साथ attend कर सकता है। इसकी limit तय होती है उन lengths से जिन पर model train हुआ, positions कैसे encode होती हैं उससे, और compute और memory से।

एक request दो phases में चलती है:

| Phase | क्या होता है | Bottleneck | यह किसे control करता है |
|---|---|---|---|
| **Prefill** | सारे prompt tokens parallel में process होते हैं | Compute | **Time to first token (TTFT)**, जो prompt length के साथ बढ़ता है |
| **Decode** | हर forward pass में एक नया token, loop में | Memory bandwidth (weights और cache को पढ़ना) | हर output token का time, इसलिए total time output length के साथ बढ़ता है |

**KV cache** ही decoding को affordable बनाता है। Causal mask की वजह से पहले के tokens की keys और values कभी नहीं बदलतीं। इसलिए model उन्हें एक बार compute करता है, store करता है, और हर नए token के लिए सिर्फ़ उसी token का Q, K और V compute करता है, और cached K और V पर attend करता है। Cache के बिना हर step पर पूरा sequence दोबारा compute करना पड़ता।

Cache memory लेता है। Llama-3-8B जैसे shape वाले model के लिए (32 layers, grouped-query attention की वजह से 8 key/value heads, head dimension 128, 16-bit numbers):

```text
per token = 2 (K and V) × 32 layers × 8 heads × 128 dims × 2 bytes = 128 KiB
8k-token context  ≈ 1 GiB per sequence
128k-token context ≈ 16 GiB per sequence
```

इसीलिए लंबे contexts को serve करना महँगा है, इसीलिए providers उनका charge लेते हैं, और इसीलिए **prompt caching** मौजूद है: provider किसी ऐसे prompt prefix का KV cache रख सकता है जो वह पहले देख चुका है, और अगली बार उसके लिए prefill skip कर सकता है।

:::tip[इससे निकलने वाले latency rules]
लंबा prompt → धीमा first token (prefill)। लंबा answer → धीमा total time (decode)। Streaming generation को तेज़ नहीं बनाती; यह tokens को decode होते ही दिखा देती है, इसलिए *perceived* latency घटकर TTFT जितनी रह जाती है। Prompt caching बार-बार आने वाले prefixes के लिए prefill कम कर देती है। छोटे outputs माँगना अक्सर latency की सबसे बड़ी जीत होती है।
:::

बड़ी window का मतलब यह नहीं कि model उसका पूरा हिस्सा अच्छे से इस्तेमाल करता है। जब ज़रूरी fact किसी लंबे, noisy context के बीच में होता है, तो accuracy गिर जाती है ("lost in the middle")। Window को ठूँस-ठूँसकर भरने से आमतौर पर कम लेकिन बेहतर chunks जीतते हैं।

:::yourwork[MeitY: बताइए कि आपने क्या improve किया]
जब आप कहेंगे कि आपने MeitY में time to first token improve किया, तो interviewer पूछेगा कि क्या बदला। इसे इसी model से जोड़िए: क्या आपने prompt छोटा किया (कम prefill), calls को एक के बाद एक की बजाय parallel में चलाया, output stream किया, या किसी shared prefix को cache किया? सिर्फ़ वही claim कीजिए जो आपने सच में किया, और before और after के numbers तैयार रखिए।
:::

## Models कैसे train होते हैं

::video{id="7xTGNNLPyMI" title="Deep Dive into LLMs like ChatGPT — Andrej Karpathy"}

| Stage | Data | Objective | क्या मिलता है |
|---|---|---|---|
| 1. Pretraining | Web pages, books, code के trillions tokens | अगला token predict करना (cross-entropy loss) | एक **base model**: व्यापक knowledge वाला document completer। ज़्यादातर compute इसी में जाता है |
| 2. Supervised fine-tuning (SFT), या instruction tuning | दसियों हज़ार से लेकर millions तक curated (prompt, ideal response) conversations | वही next-token loss, आमतौर पर सिर्फ़ assistant के tokens पर गिना जाता है | एक **assistant** जो instructions और chat format follow करता है |
| 3. Preference tuning (RLHF या DPO) | Responses के pairs, "A, B से बेहतर है" जैसे judgements के साथ, humans या AI से | Preferred responses को ज़्यादा likely बनाना | Helpfulness, tone, harmlessness, बेहतर refusals |
| 4. Verifiable tasks पर reinforcement learning | Maths, code और puzzles जिनके answers check किए जा सकते हैं | सही final answer को reward देना | **Reasoning models** जो जवाब देने से पहले लंबा सोचते हैं |

**Pretraining.** Base model से पूछिए "What is the capital of France?", तो वह आगे "What is the capital of Germany?" लिख सकता है, क्योंकि exam questions की list एक plausible document है। उसके पास knowledge है, लेकिन "answer देने" का कोई concept नहीं।

**SFT** नए facts से कहीं ज़्यादा format और persona सिखाता है। Conversations को special tokens (chat template) के साथ serialise किया जाता है, और model सीखता है कि `<assistant>` के बाद एक helpful answer आता है।

**RLHF** (reinforcement learning from human feedback): humans से comparisons इकट्ठा कीजिए, एक **reward model** train कीजिए जो predict करे कि लोग कौन-सा response पसंद करते हैं, फिर LLM को reinforcement learning (classically PPO) से optimise कीजिए ताकि वह high score करे। एक penalty उसे SFT model के करीब रखती है, ताकि वह reward model को game करना न सीख जाए।
**DPO** (direct preference optimisation) अलग reward model और RL loop दोनों को skip कर देता है। यह सीधे preference pairs पर एक simple loss से train करता है, जो एक frozen reference model की तुलना में, rejected response के मुकाबले chosen response की probability बढ़ाता है। यह ज़्यादा simple और stable है, इसीलिए open models के लिए popular है।

**Reasoning models** (OpenAI की o-series, DeepSeek-R1 और Claude और Gemini के thinking modes) को आगे ऐसे tasks पर reinforcement learning से train किया जाता है जिनके answers automatically check हो सकते हैं। Model एक लंबी chain of thought generate करता है, और सिर्फ़ final answer को reward मिलता है। इससे वह ऐसे behaviours सीखता है जो किसी ने लिखकर नहीं दिए: alternatives आज़माना, गलतियाँ पकड़ना, पीछे लौटना (backtracking)। Trade-off है **test-time compute**: ज़्यादा thinking tokens मुश्किल problems पर बेहतर answers देते हैं, लेकिन cost और time दोनों ज़्यादा लगते हैं। Thinking tokens output tokens की तरह bill होते हैं।

## Hallucinations क्यों होते हैं

Hallucination ऐसा fluent text है जो सच नहीं है। यह design से ही निकलता है:

1. **Objective plausibility है, truth नहीं।** Model ने likely continuations बनाना सीखा है। एक confident, गलत वाक्य भी बहुत likely हो सकता है।
2. **Knowledge lossy compression है।** Trillions tokens को billions parameters में दबाया जाता है। बार-बार आने वाले facts अच्छे से store होते हैं, और rare facts (जैसे DoPT का कोई ख़ास rule number) ख़राब तरीके से या बिल्कुल नहीं।
3. **कोई built-in "मुझे नहीं पता" नहीं है।** हर step *कोई न कोई* token sample करता है। अगर fine-tuning data में हमेशा confident answers दिखाए गए हैं, तो model "हमेशा जवाब दो" वाला style सीख लेता है। जो benchmarks सिर्फ़ सही answers गिनते हैं, वे भी जवाब न देने से ज़्यादा अंदाज़ा लगाने को reward करते हैं।
4. **Training cutoff.** Training data ख़त्म होने के बाद की कोई बात model नहीं जानता, लेकिन फिर भी ऐसे जवाब देगा जैसे जानता हो।
5. **Errors जुड़ते जाते हैं।** एक बार गलत token sample हो गया, तो आगे के tokens उसी पर condition होते हैं और उस गलती के चारों ओर एक consistent कहानी बना देते हैं।

क्या मदद करता है: **grounding** (RAG या tools, ताकि answer memory से नहीं, context से आए), "दिए गए documents में नहीं मिला" कहने की साफ़ permission, ऐसी citations जिन्हें आप verify कर सकें, validation के साथ structured outputs, और faithfulness evals। Temperature कम करने से यह ठीक नहीं होता: temperature 0 पर आपको हर बार *सबसे likely* गलत answer मिलता है।

:::warning[Interviewers जिन जालों को टटोलते हैं]
- "Temperature 0 output को deterministic और सही बना देता है।" यह न deterministic होने की guarantee है, न सही होने की।
- "Model facts lookup करता है।" जब तक आप उसे tool या retrieval न दें, ऐसा नहीं होता; वह अपने weights से generate करता है।
- "1M-token context का मतलब है मुझे RAG की ज़रूरत नहीं।" Cost, latency, lost-in-the-middle effects और access control, ये सब अब भी लागू होते हैं।
:::

## Scaling की intuition: parameters बनाम tokens

- **Parameters** सीखे गए weights हैं (8B, 70B)। ये memory की ज़रूरत और हर generated token का compute तय करते हैं।
- **Training tokens** बताते हैं कि model ने कितना text देखा (Llama 3 8B ने 15 trillion से ज़्यादा देखा)।
- Training compute मोटे तौर पर **6 × parameters × tokens** floating-point operations होता है।
- **Scaling laws:** जब आप parameters, data और compute को साथ में बढ़ाते हैं, तो loss smoothly और predictably (एक power law के हिसाब से) गिरता है। यही predictability वजह है कि labs scaling करते रहते हैं।
- **Chinchilla (2022)** ने पाया कि एक fixed training budget के लिए सबसे अच्छा result लगभग **20 tokens per parameter** पर मिलता है। Modern models इससे कहीं आगे तक train होते हैं (Llama 3 8B ने लगभग 1,900 tokens per parameter देखे), क्योंकि ज़्यादा देर तक train किया गया छोटा model **serve करने में सस्ता** होता है, और सबसे ज़्यादा पैसा serving में ही जाता है।
- **Model चलाने के लिए memory** मोटे तौर पर parameters × bytes per parameter होती है। 8B model को 16-bit पर लगभग 16 GB और 4-bit quantisation पर लगभग 4–5 GB चाहिए, इसीलिए यह laptop पर Ollama या LM Studio में चल जाता है। Quantisation के लिए देखें [Fine-tuning](lesson:fine-tuning)।
- **Mixture of experts (MoE)** models में कुल parameters बहुत ज़्यादा होते हैं, लेकिन हर token के लिए सिर्फ़ कुछ "experts" activate होते हैं, इसलिए model का total size बहुत बड़ा और per token compute मामूली हो सकता है।

## तीन मिनट वाला जवाब

:::interview[Prompt भेजने और एक token वापस मिलने के बीच क्या होता है?]
"सबसे पहले text tokenize होता है: एक BPE tokenizer उसे subword tokens में split करता है और हर एक को एक integer ID पर map करता है। हर ID एक सीखा हुआ embedding vector select करती है, और उसमें position information जोड़ी जाती है, modern models में आमतौर पर queries और keys को rotate करके (RoPE)।

वे vectors transformer blocks के एक stack से गुज़रते हैं। हर block में self-attention हर token को पहले के tokens से information खींचने देता है: हर token की query को पहले के tokens की keys से compare किया जाता है, एक softmax scores को weights में बदलता है, और उनकी values का weighted sum लिया जाता है। कई heads यह parallel में करते हैं। फिर एक MLP हर position को अलग से process करता है।

आख़िर में, last position के vector को vocabulary पर project करके हर token का एक logit मिलता है, softmax उन्हें probabilities में बदलता है, और हम temperature और top-p से एक token sample करते हैं। वह token जोड़ दिया जाता है और loop तब तक दोहराया जाता है जब तक stop token न आ जाए या token limit न पहुँच जाए।

Latency के लिए दो phases मायने रखते हैं। Prefill पूरे prompt को parallel में process करता है और time to first token तय करता है। Decode हर step में एक token generate करता है, और पहले की keys और values का KV cache reuse करता है। इसलिए लंबे prompts TTFT को नुकसान पहुँचाते हैं और लंबे outputs total time को।

Model assistant की तरह इसलिए behave करता है क्योंकि next-token prediction पर pretraining के बाद उसे example conversations पर fine-tune किया गया, और फिर RLHF या DPO से preference-tune किया गया। Reasoning models को checkable tasks पर reinforcement learning का एक extra stage मिलता है।"
:::

## खुद को जाँचें

:::question[LLMs words या characters की बजाय subword tokens क्यों इस्तेमाल करते हैं?]
Characters से vocabulary बहुत छोटी मिलती है, लेकिन sequences बहुत लंबे हो जाते हैं, जो महँगे होते हैं और model को spelling सीखने पर मजबूर करते हैं। Words से sequences छोटे मिलते हैं, लेकिन vocabulary बहुत बड़ी हो जाती है, और जो कुछ न देखा हो उसे represent नहीं किया जा सकता। Subword BPE बीच का रास्ता है: आम words single tokens होते हैं, rare words टुकड़ों में बँटते हैं, और byte-level fallback की वजह से कोई भी string encode हो सकती है।
:::

:::question[BPE training कैसे काम करती है, समझाइए।]
Text को UTF-8 bytes के रूप में लेकर शुरू कीजिए, ताकि base vocabulary 256 symbols हो। सारे adjacent pairs गिनिए, सबसे ज़्यादा आने वाले pair को merge करके नया token बनाइए, merge को record कीजिए, और तब तक दोहराइए जब तक target vocabulary size न पहुँच जाए। नए text को encode करने के लिए merges को उसी order में replay कीजिए जिसमें वे सीखे गए थे। Real tokenizers एक regex से पहले ही split भी कर देते हैं ताकि merges word boundaries पार न करें, और chat format के लिए special tokens जोड़ते हैं।
:::

:::question[Queries, keys और values से self-attention समझाइए।]
हर token एक query (वह क्या ढूँढ रहा है), एक key (उसमें क्या है) और एक value (वह क्या आगे देता है) बनाता है। किसी token की query का उन सभी tokens की keys से dot product लिया जाता है जिन्हें वह देख सकता है, dimension के square root से scale किया जाता है, और softmax करके weights बनाए जाते हैं। उसका output उन tokens की values का weighted sum होता है। Decoder में एक causal mask tokens को future देखने से रोकता है, और multi-head attention ऐसे कई heads parallel में चलाता है ताकि अलग-अलग heads अलग-अलग relationships सीख सकें।
:::

:::question[KV cache क्या है और production में यह क्यों मायने रखता है?]
Decoding के दौरान causal mask की वजह से पहले के tokens की keys और values कभी नहीं बदलतीं, इसलिए हर नए token के लिए पूरा sequence दोबारा compute करने की बजाय हम उन्हें store कर लेते हैं। फिर हर step सिर्फ़ नए token के लिए Q, K और V compute करता है और cache पर attend करता है। इससे generation तेज़ होती है, लेकिन यह memory लेता है जो context length के साथ linearly बढ़ती है, 8B-class model के लिए लगभग 128 KiB per token। इसीलिए लंबे contexts महँगे होते हैं, और prompt caching के पीछे भी यही mechanism है।
:::

:::question[लंबा prompt time to first token को क्यों बढ़ाता है, और लंबा answer total latency को क्यों?]
Prompt prefill phase में process होता है, जिसे पहला output token बनने से पहले पूरा होना ज़रूरी है, इसलिए ज़्यादा prompt tokens का मतलब ज़्यादा prefill compute और देर से आने वाला first token। Output tokens decode phase में बनते हैं, हर एक के लिए एक forward pass, इसलिए total time मोटे तौर पर output length के साथ linearly बढ़ता है। Streaming perceived latency को बेहतर बनाती है, total time को नहीं, और prompt caching बार-बार आने वाले prefixes के लिए prefill कम कर देती है।
:::

:::question[मुझे समझाइए कि chat model कैसे train होता है।]
Trillions tokens पर next-token prediction के साथ pretraining से एक base model मिलता है जो documents complete करता है। Curated conversations पर supervised fine-tuning उसे chat format में instructions follow करना सिखाती है। Preference tuning, चाहे reward model और RL वाला RLHF हो या सीधे preference pairs पर DPO, उसे ज़्यादा helpful और safe बनाती है। Reasoning models verifiable answers वाले tasks पर reinforcement learning जोड़ते हैं, जो उन्हें जवाब देने से पहले लंबा सोचना सिखाती है।
:::

:::question[RLHF और DPO में क्या फ़र्क है?]
दोनों preference pairs से सीखते हैं, जहाँ एक response दूसरे से बेहतर होता है। RLHF पहले उन pairs पर एक अलग reward model train करता है और फिर reinforcement learning से LLM को उसके against optimise करता है, original model से बहुत दूर भटकने पर penalty के साथ। DPO reward model और RL loop को skip करता है, और LLM को सीधे एक ऐसे loss से optimise करता है जो rejected response के मुकाबले preferred response की probability बढ़ाता है। DPO ज़्यादा simple और stable है; RLHF ज़्यादा flexible है।
:::

:::question[LLMs hallucinate क्यों करते हैं, और असल में इसे क्या कम करता है?]
उन्हें plausible text बनाने के लिए train किया जाता है, सच्चा text नहीं। उनकी knowledge training data का lossy compression है, इसलिए rare facts ख़राब तरीके से store होते हैं, और उनके पास "मुझे नहीं पता" कहने का कोई built-in तरीका नहीं होता, जब तक उन्हें इसके लिए train न किया गया हो। मदद करता है: answers को retrieved documents या tool results पर ground करना, abstention की अनुमति देना और उसका instruction देना, ऐसी citations माँगना जिन्हें हम check कर सकें, structured output को validate करना, और evals से faithfulness measure करना। Temperature कम करने से यह ठीक नहीं होता।
:::

:::question[Hindi prompts English वालों से ज़्यादा महँगे क्यों पड़ते हैं?]
Tokenizers ज़्यादातर English data से merges सीखते हैं, और UTF-8 में हर Devanagari character 3 bytes का होता है, इसलिए same meaning के लिए Hindi text कहीं ज़्यादा tokens में बँटता है। पुराने `cl100k_base` tokenizer पर मैंने एक Hindi sentence को उसके English equivalent से लगभग 5 गुना tokens का पाया; बड़ी vocabularies वाले नए tokenizers इसे लगभग 1.4 गुना तक ले आए हैं। ज़्यादा tokens का मतलब ज़्यादा cost, धीमा prefill और हर chunk में कम content, इसलिए मैं chunks का size tokens में तय करता हूँ।
:::

:::question[Parameters और training tokens में क्या फ़र्क है, और छोटे models को इतने ज़्यादा data पर क्यों train किया जाता है?]
Parameters सीखे गए weights हैं, जो memory और हर generated token का compute तय करते हैं। Training tokens बताते हैं कि model ने कितना data देखा। Chinchilla ने दिखाया कि training के लिए लगभग 20 tokens per parameter compute-optimal है, लेकिन labs अब छोटे models को इससे कहीं आगे तक train करते हैं, क्योंकि ज़्यादा देर तक train किया गया छोटा model लगभग same quality बहुत कम serving cost पर देता है, और model की पूरी ज़िंदगी में serving cost ही हावी रहती है।
:::

## बोलकर बताइए

1. 3 मिनट का timer लगाइए और बिना notes के "Prompt भेजने और एक token वापस मिलने के बीच क्या होता है?" का जवाब दीजिए। इसे record कीजिए और ऊपर वाले model answer से मिलाइए।
2. एक काल्पनिक product manager को समझाइए कि MeitY assistant का Hindi version धीमा और महँगा क्यों है, "token" शब्द को सही तरीके से इस्तेमाल करते हुए।
3. 60 seconds में: "Model कभी-कभी confidently बातें क्यों गढ़ लेता है, और RAG system में आप इसके बारे में क्या करते हैं?"
