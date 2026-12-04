---
title: How LLMs Work
summary: Explain, in three minutes and without hand-waving, what happens between sending a prompt and getting a token back, and how the model learnt to behave that way.
week: 6
order: 1
minutes: 40
tags: [llm, transformers, tokenization, training, fundamentals]
---

You've shipped LLM features for two years. This lesson fills in the layer underneath: what the model actually computes, why it costs what it costs, and why it sometimes makes things up. You don't need the maths to train a model. You need a correct mental model, so that when an interviewer asks "why does a longer prompt increase time to first token?" you can answer from first principles instead of guessing.

The whole lesson hangs on one sentence:

> **An LLM is a function that takes a sequence of tokens and returns a probability distribution over the next token. Generation is that function called in a loop.**

Everything else (tokenizers, attention, KV caches, RLHF) is detail on that sentence.

::video{id="zjkBMFhNj_g" title="[1hr Talk] Intro to Large Language Models — Andrej Karpathy"}

## The pipeline, end to end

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

Keep this picture in your head. Each section below zooms into one box.

## Tokenization

### Why not words or characters?

The model needs a fixed vocabulary. Two extremes fail:

- **Characters:** a tiny vocabulary, but sequences become very long. Long sequences are expensive (attention cost grows with length), and the model has to learn spelling before meaning.
- **Whole words:** short sequences, but the vocabulary explodes (every name, typo, URL and Hindi inflection), and any word not seen in training is impossible to represent.

**Subword tokenization** sits in between. Common words become one token, rare words are split into pieces, and anything at all can still be represented.

### Byte Pair Encoding (BPE), the algorithm

Most modern LLM tokenizers use byte-level BPE. Training it is surprisingly simple:

1. Convert the training text to UTF-8 bytes. Your starting vocabulary is the 256 possible byte values, so any string can be encoded.
2. Count every adjacent pair of tokens.
3. Merge the most frequent pair into a new token, and record that merge.
4. Repeat until the vocabulary reaches the target size (about 50k for GPT-2, about 100k for `cl100k_base`, about 200k for `o200k_base`).

Encoding new text replays the learned merges in order. Here is a working implementation you can run:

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

Text that looks like the training data compresses well. Text that doesn't ("pizza") falls back towards one token per byte. Real tokenizers add two things: a regex that pre-splits text so merges never cross word or punctuation boundaries, and **special tokens** such as `<|endoftext|>` or the chat-template markers that separate system, user and assistant turns.

::video{id="zduSFxRajkE" title="Let's build the GPT Tokenizer — Andrej Karpathy"}

### Why tokens are not words

- A rough English rule of thumb is **about 4 characters, or about 0.75 words, per token**. It's only a rule of thumb.
- `" hello"` (with a leading space), `"Hello"` and `"HELLO"` are different tokens. The model sees IDs, not letters.
- Numbers split unpredictably (`"12345"` might be `"123"` + `"45"`), which is one reason LLMs are shaky at arithmetic.
- The model never sees individual characters in a common word, which is why "how many r's are in strawberry?" used to fail.

### Why you should care: cost, latency, context

- **Cost** is billed per token, and output tokens usually cost several times more than input tokens.
- **Latency** is dominated by output tokens, because they are generated one at a time (more on this below).
- **Context limits** are in tokens. So are chunk sizes in your RAG pipeline, if you measure them properly.
- **Token counts are tokenizer-specific.** Counting Claude tokens with OpenAI's `tiktoken` gives the wrong number. Use each provider's own token-counting endpoint or tokenizer.

### Aside: why Hindi costs more

A tokenizer learns merges from its training data, which is mostly English. Devanagari has two extra problems: every Devanagari character is **3 bytes** in UTF-8 (`"नमस्ते"` is 6 characters but 18 bytes), and far fewer Hindi merges get learned. The same meaning therefore costs more tokens. I measured one sentence pair with the snippet below:

| Tokenizer | English sentence (78 chars) | Hindi translation (65 chars) |
|---|---|---|
| `cl100k_base` (GPT-4 era) | 13 tokens | **64 tokens** (about 5x) |
| `o200k_base` (GPT-4o era) | 13 tokens | **18 tokens** (about 1.4x) |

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

Larger, more multilingual vocabularies have narrowed the gap a lot, but it hasn't gone. A Hindi document still costs more, fills the context window faster, and holds less content per "500-token chunk".

:::yourwork[MeitY: measure the token tax]
Your MeitY documents include Hindi and bilingual text. Run the snippet above on 20 real paragraphs with the tokenizer of the model you actually use (or the provider's token-counting API). You get a concrete answer to "why is the Hindi path slower and more expensive?", and a reason to set chunk sizes in tokens rather than characters.
:::

## Embeddings: from IDs to vectors

A token ID is just an integer. The first layer of the model is an **embedding matrix** of shape `vocab_size × d_model` (for example 128k × 4,096). Token 9,906 simply selects row 9,906. These vectors are learned during training, and they end up encoding meaning as geometry: tokens used in similar contexts end up near each other.

:::warning[Two different things are called "embeddings"]
The **token embeddings** inside an LLM are its first layer, one vector per token. The **text embeddings** you store in pgvector come from a separate *embedding model* that reads a whole passage and pools its hidden states into one vector per chunk. Interviewers like to check that you know the difference. See [RAG: Chunking and Embeddings](lesson:rag-chunking-embeddings).
:::

## The transformer

::video{id="wjZofJX0v4M" title="Transformers, the tech behind LLMs (Deep Learning Chapter 5) — 3Blue1Brown"}

Picture each token position as holding one vector, the **residual stream**. The model is a stack of N identical **blocks** (32 in an 8B model, around 80 or more in the largest models). Each block reads the vectors, computes an update, and adds it back. There are two sub-layers per block:

1. **Self-attention:** positions exchange information ("which earlier tokens matter to me?").
2. **MLP (feed-forward):** each position is processed on its own, through a wide two-layer network. Much of the model's factual knowledge appears to live in these weights.

Layer normalisation and residual (skip) connections keep training stable in deep stacks.

### Self-attention with Q, K and V

Take *"The animal didn't cross the street because **it** was too tired."* To understand "it", the model has to pull information from "animal". Attention is how it does that.

Each token's vector is projected three ways:

- **Query (Q):** "what am I looking for?"
- **Key (K):** "what do I contain?"
- **Value (V):** "what will I pass along if you attend to me?"

For each token, its query is compared with every earlier token's key (a dot product, scaled by √d). A softmax turns those scores into weights that sum to 1, and the output is the weighted sum of the values. "It" ends up with a large weight on "animal", so information about the animal flows into the position of "it".

In a decoder-only model, a **causal mask** stops a token from looking at anything after it. Here is single-head causal attention in NumPy:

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

In a trained model, `Wq`, `Wk` and `Wv` are learned. Here they're random, but the shape of the computation is exactly right.

**Multi-head attention** runs many such heads in parallel (for example 32), each with its own smaller Q/K/V projections. Different heads learn different relationships: one tracks the previous token, one links pronouns to nouns, another follows syntax. Their outputs are concatenated and projected back to `d_model`.

::video{id="eMlx5fFNoYc" title="Attention in transformers, step-by-step (Deep Learning Chapter 6) — 3Blue1Brown"}

### Positional information

Attention on its own is order-blind: shuffle the tokens and each one gets the same weighted sum. So position has to be injected:

- **Learned absolute position embeddings** (GPT-2): add a "position 17" vector to the token at position 17.
- **Rotary position embeddings (RoPE)**, used by most modern open models: rotate each query and key by an angle that depends on its position, so the dot product between them depends on their *relative* distance. Many context-extension tricks work by adjusting these rotations.

### Decoder-only, and how training uses it

GPT-style models are **decoder-only**: a stack of causally masked blocks. In training, the model predicts the next token at *every* position at once (position 1 predicts token 2, position 2 predicts token 3, and so on), which makes training highly parallel. At inference it can only produce one new token per step.

For comparison, **encoder-only** models (BERT-style) see the whole input in both directions. They're used for embeddings, classification and the cross-encoder rerankers in [RAG: Retrieval Quality](lesson:rag-retrieval-quality). **Encoder-decoder** models (the original transformer, T5) suit translation-style tasks.

### From the last vector to a token

The final vector at the last position is multiplied by an **unembedding** matrix, which gives one score (a *logit*) per vocabulary token. Softmax turns the logits into probabilities, and a sampling strategy (temperature, top-p) picks one. That token is appended and the loop runs again. Sampling is covered in [LLMs in Practice](lesson:llm-in-practice).

## Context windows, prefill, decode and the KV cache

The **context window** is the maximum number of tokens (input plus output) the model can attend over at once. It's limited by the lengths the model was trained on, by how positions are encoded, and by compute and memory.

A request runs in two phases:

| Phase | What happens | Bottleneck | What it controls |
|---|---|---|---|
| **Prefill** | All prompt tokens are processed in parallel | Compute | **Time to first token (TTFT)**, which grows with prompt length |
| **Decode** | One new token per forward pass, in a loop | Memory bandwidth (reading weights and the cache) | Time per output token, so total time grows with output length |

**The KV cache** is what makes decoding affordable. Because of the causal mask, the keys and values of earlier tokens never change. So the model computes them once, stores them, and for each new token computes only that token's Q, K and V, attending over the cached K and V. Without the cache, every step would recompute the whole sequence.

The cache costs memory. For a Llama-3-8B-shaped model (32 layers, 8 key/value heads thanks to grouped-query attention, head dimension 128, 16-bit numbers):

```text
per token = 2 (K and V) × 32 layers × 8 heads × 128 dims × 2 bytes = 128 KiB
8k-token context  ≈ 1 GiB per sequence
128k-token context ≈ 16 GiB per sequence
```

That's why long contexts are expensive to serve, why providers charge for them, and why **prompt caching** exists: a provider can keep the KV cache for a prompt prefix it has already seen and skip prefill for it next time.

:::tip[The latency rules that fall out of this]
Long prompt → slow first token (prefill). Long answer → slow total time (decode). Streaming doesn't make generation faster; it shows tokens as they're decoded, so *perceived* latency drops to the TTFT. Prompt caching cuts prefill for repeated prefixes. Asking for shorter outputs is often the biggest latency win of all.
:::

A bigger window doesn't mean the model uses all of it well. Accuracy drops when the key fact sits in the middle of a long, noisy context ("lost in the middle"). Fewer, better chunks usually beat stuffing the window.

:::yourwork[MeitY: name what you improved]
When you say you improved time to first token at MeitY, an interviewer will ask what changed. Map it to this model: did you shorten the prompt (less prefill), run calls in parallel instead of one after another, stream the output, or cache a shared prefix? Only claim what you actually did, and have the before and after numbers.
:::

## How models are trained

::video{id="7xTGNNLPyMI" title="Deep Dive into LLMs like ChatGPT — Andrej Karpathy"}

| Stage | Data | Objective | What you get |
|---|---|---|---|
| 1. Pretraining | Trillions of tokens of web pages, books, code | Predict the next token (cross-entropy loss) | A **base model**: a document completer with broad knowledge. Uses most of the compute |
| 2. Supervised fine-tuning (SFT), or instruction tuning | Tens of thousands to millions of curated (prompt, ideal response) conversations | The same next-token loss, usually counted only on the assistant's tokens | An **assistant** that follows instructions and the chat format |
| 3. Preference tuning (RLHF or DPO) | Pairs of responses with "A is better than B" judgements, from humans or AI | Make preferred responses more likely | Helpfulness, tone, harmlessness, better refusals |
| 4. Reinforcement learning on verifiable tasks | Maths, code and puzzles with checkable answers | Reward a correct final answer | **Reasoning models** that think at length before answering |

**Pretraining.** Asked "What is the capital of France?", a base model might continue with "What is the capital of Germany?", because exam question lists are a plausible document. It has knowledge but no notion of "answering".

**SFT** teaches format and persona far more than new facts. Conversations are serialised with special tokens (the chat template), and the model learns that after `<assistant>` comes a helpful answer.

**RLHF** (reinforcement learning from human feedback): collect human comparisons, train a **reward model** to predict which response people prefer, then optimise the LLM with reinforcement learning (classically PPO) to score highly. A penalty keeps it close to the SFT model so it doesn't learn to game the reward model.
**DPO** (direct preference optimisation) skips the separate reward model and the RL loop. It trains directly on preference pairs with a simple loss that raises the probability of the chosen response relative to the rejected one, compared with a frozen reference model. It's simpler and more stable, which is why it's popular for open models.

**Reasoning models** (OpenAI's o-series, DeepSeek-R1 and the thinking modes of Claude and Gemini) are further trained with reinforcement learning on tasks whose answers can be checked automatically. The model generates a long chain of thought, and only the final answer is rewarded. Through this it learns behaviours nobody wrote down: trying alternatives, noticing mistakes, backtracking. The trade-off is **test-time compute**: more thinking tokens give better answers on hard problems but cost more and take longer. Thinking tokens are billed as output tokens.

## Why hallucinations happen

A hallucination is fluent text that isn't true. It follows from the design:

1. **The objective is plausibility, not truth.** The model learnt to produce likely continuations. A confident, wrong sentence can be very likely.
2. **Knowledge is lossy compression.** Trillions of tokens are squeezed into billions of parameters. Frequent facts are stored well and rare facts (a specific DoPT rule number) are stored badly or not at all.
3. **There is no built-in "I don't know".** Each step samples *some* token. If fine-tuning data always shows confident answers, the model learns the style "always answer". Benchmarks that only count correct answers reward guessing over abstaining, too.
4. **Training cutoff.** The model knows nothing after its training data ends, but it will still answer as if it does.
5. **Errors compound.** Once a wrong token is sampled, later tokens condition on it and build a consistent story around the mistake.

What helps: **grounding** (RAG or tools, so the answer comes from the context rather than from memory), explicit permission to say "not found in the provided documents", citations you can verify, structured outputs with validation, and faithfulness evals. Lowering the temperature doesn't fix it: at temperature 0 you get the *most likely* wrong answer, every time.

:::warning[Traps interviewers probe]
- "Temperature 0 makes the output deterministic and correct." It's neither guaranteed deterministic nor correct.
- "The model looks facts up." Not unless you give it a tool or retrieval; it generates from its weights.
- "A 1M-token context means I don't need RAG." Cost, latency, lost-in-the-middle effects and access control all still apply.
:::

## Scaling intuition: parameters vs tokens

- **Parameters** are the learned weights (8B, 70B). They set memory needs and the compute per generated token.
- **Training tokens** are how much text the model saw (Llama 3 8B saw over 15 trillion).
- Training compute is roughly **6 × parameters × tokens** floating-point operations.
- **Scaling laws:** the loss falls smoothly and predictably (a power law) as you increase parameters, data and compute together. That predictability is why labs keep scaling.
- **Chinchilla (2022)** found that for a fixed training budget, the best result comes from about **20 tokens per parameter**. Modern models train far beyond that (Llama 3 8B saw roughly 1,900 tokens per parameter), because a smaller model trained for longer is **cheaper to serve**, and serving is where most of the money goes.
- **Memory to run a model** is roughly parameters × bytes per parameter. An 8B model needs about 16 GB at 16-bit and about 4–5 GB at 4-bit quantisation, which is why it runs in Ollama or LM Studio on a laptop. See [Fine-tuning](lesson:fine-tuning) for quantisation.
- **Mixture of experts (MoE)** models have many parameters in total but activate only a few "experts" per token, so a model can have a huge total size and modest compute per token.

## The three-minute answer

:::interview[What happens between sending a prompt and getting a token back?]
"First the text is tokenized: a BPE tokenizer splits it into subword tokens and maps each to an integer ID. Each ID selects a learned embedding vector, and position information is added, in modern models usually by rotating the queries and keys (RoPE).

Those vectors go through a stack of transformer blocks. In each block, self-attention lets every token pull information from earlier tokens: each token's query is compared with the earlier tokens' keys, a softmax turns the scores into weights, and it takes a weighted sum of their values. Many heads do this in parallel. Then an MLP processes each position on its own.

At the end, the last position's vector is projected onto the vocabulary to get a logit per token, softmax turns those into probabilities, and we sample one token using temperature and top-p. That token is appended and the loop repeats until a stop token or the token limit.

Two phases matter for latency. Prefill processes the whole prompt in parallel and determines time to first token. Decode generates one token per step, reusing the KV cache of earlier keys and values. So long prompts hurt TTFT and long outputs hurt total time.

The model behaves like an assistant because after pretraining on next-token prediction it was fine-tuned on example conversations and then preference-tuned with RLHF or DPO. Reasoning models get an extra stage of reinforcement learning on checkable tasks."
:::

## Check yourself

:::question[Why do LLMs use subword tokens instead of words or characters?]
Characters give a tiny vocabulary but very long sequences, which are expensive and force the model to learn spelling. Words give short sequences but an enormous vocabulary, and anything unseen can't be represented. Subword BPE is the compromise: frequent words are single tokens, rare words are split into pieces, and byte-level fallback means any string can be encoded.
:::

:::question[Explain how BPE training works.]
Start with the text as UTF-8 bytes, so the base vocabulary is 256 symbols. Count all adjacent pairs, merge the most frequent pair into a new token, record the merge, and repeat until you reach the target vocabulary size. To encode new text, you replay the merges in the order they were learned. Real tokenizers also pre-split on a regex so merges don't cross word boundaries, and add special tokens for the chat format.
:::

:::question[Explain self-attention using queries, keys and values.]
Each token produces a query (what it's looking for), a key (what it contains) and a value (what it passes on). A token's query is dot-producted with the keys of all tokens it may see, scaled by the square root of the dimension, and softmaxed into weights. Its output is the weighted sum of those tokens' values. In a decoder a causal mask stops tokens from seeing the future, and multi-head attention runs several of these in parallel so different heads can learn different relationships.
:::

:::question[What is the KV cache and why does it matter in production?]
During decoding, the keys and values of earlier tokens never change because of the causal mask, so we store them instead of recomputing the whole sequence for every new token. Each step then computes Q, K and V only for the new token and attends over the cache. It makes generation fast, but it uses memory that grows linearly with context length, around 128 KiB per token for an 8B-class model. That's why long contexts are costly, and it's the mechanism behind prompt caching.
:::

:::question[Why does a longer prompt increase time to first token, and a longer answer increase total latency?]
The prompt is processed in the prefill phase, which must finish before the first output token exists, so more prompt tokens mean more prefill compute and a later first token. Output tokens are produced in the decode phase, one forward pass each, so total time grows roughly linearly with output length. Streaming improves perceived latency but not total time, and prompt caching cuts prefill for repeated prefixes.
:::

:::question[Walk me through how a chat model is trained.]
Pretraining on trillions of tokens with next-token prediction gives a base model that completes documents. Supervised fine-tuning on curated conversations teaches it to follow instructions in a chat format. Preference tuning, either RLHF with a reward model and RL or DPO directly on preference pairs, makes it more helpful and safer. Reasoning models add reinforcement learning on tasks with verifiable answers, which teaches them to think at length before answering.
:::

:::question[What's the difference between RLHF and DPO?]
Both learn from preference pairs where one response is better than another. RLHF first trains a separate reward model on those pairs and then optimises the LLM against it with reinforcement learning, with a penalty for drifting too far from the original model. DPO skips the reward model and the RL loop, and optimises the LLM directly with a loss that raises the probability of the preferred response relative to the rejected one. DPO is simpler and more stable; RLHF is more flexible.
:::

:::question[Why do LLMs hallucinate, and what actually reduces it?]
They're trained to produce plausible text, not true text. Their knowledge is a lossy compression of the training data, so rare facts are stored badly, and they have no built-in way to say "I don't know" unless they were trained to. What helps is grounding answers in retrieved documents or tool results, allowing and instructing abstention, asking for citations we can check, validating structured output, and measuring faithfulness with evals. Turning the temperature down doesn't fix it.
:::

:::question[Why do Hindi prompts cost more than English ones?]
Tokenizers learn merges from mostly English data, and each Devanagari character is 3 bytes in UTF-8, so Hindi text splits into many more tokens for the same meaning. On the older `cl100k_base` tokenizer I measured a Hindi sentence at about 5 times the tokens of its English equivalent; newer tokenizers with larger vocabularies cut that to about 1.4 times. More tokens means higher cost, slower prefill and less content per chunk, so I size chunks in tokens.
:::

:::question[What's the difference between parameters and training tokens, and why are small models trained on so much data?]
Parameters are the learned weights, which set memory and compute per generated token. Training tokens are how much data the model saw. Chinchilla showed that about 20 tokens per parameter is compute-optimal for training, but labs now train small models far beyond that, because a smaller model trained longer gives similar quality at much lower serving cost, and serving cost dominates over the model's life.
:::

## Say it out loud

1. Set a 3-minute timer and answer "What happens between sending a prompt and getting a token back?" without notes. Record it and check it against the model answer above.
2. Explain to an imaginary product manager why the Hindi version of the MeitY assistant is slower and more expensive, using the word "token" correctly.
3. In 60 seconds: "Why does the model sometimes confidently make things up, and what do you do about it in a RAG system?"
