---
title: "RAG I: Parsing, Chunking, Embeddings और Vector Indexes"
summary: RAG system का indexing वाला हिस्सा first principles से बनाइए, और हर choice (parser, chunker, chunk size, embedding model, similarity metric, index type, database) को trade-offs और evals के साथ defend करना सीखिए।
week: 7
order: 1
minutes: 45
tags: [rag, chunking, embeddings, vector-search, pgvector]
source_hash: 7ee1fe4c001c
---

आपके MeitY assistant में एक RAG pipeline है, जो ज़्यादातर LangChain और Claude की मदद से जोड़ी गई थी। यह lesson उसके अंदर जो होता है, उसे शुरू से दोबारा बनाता है, ताकि जब interviewer पूछे "यही chunk size क्यों?" या "HNSW क्यों?", तो आपके पास एक वजह हो, सिर्फ़ default नहीं।

यह lesson **indexing** के बारे में है: documents को searchable form में लाना। Query time पर क्या होता है, वह [RAG: Retrieval Quality](lesson:rag-retrieval-quality) में है।

## RAG क्यों, और कब इसे use नहीं करना चाहिए

LLM सिर्फ़ वही जानता है जो उसके training data में था: एक cutoff पर frozen, compressed, और बिना किसी citation के। RAG (retrieval-augmented generation) query time पर relevant passages निकालकर prompt में डालता है, ताकि model *आपके* documents से जवाब दे।

::video{id="T-D1OfcDW1M" title="What is Retrieval-Augmented Generation (RAG)? — IBM Technology"}

| Approach | किसके लिए अच्छा | कहाँ कमज़ोर |
|---|---|---|
| **RAG** | Private या बदलती रहने वाली knowledge, citations, per-user access control, बड़े corpora | Retrieval चूक सकता है; बनाने और evaluate करने के लिए ज़्यादा moving parts |
| **Long context** (सब कुछ prompt में डाल दो) | छोटे corpora (दसियों या सैकड़ों pages), one-off analysis, prototypes | हर query पर cost और latency, lost-in-the-middle effects, per-document access control नहीं। Cost में prompt caching मदद करता है |
| **Fine-tuning** | Behaviour, format, style, domain jargon, narrow classification | Facts डालने में भरोसेमंद नहीं, update करना महँगा, citations नहीं। देखें [Fine-tuning](lesson:fine-tuning) |

ये तीनों साथ में भी चलते हैं: एक fine-tuned छोटा model retrieved context पर जवाब दे सकता है, और long-context model 5 की जगह 20 retrieved chunks ले सकता है।

## Pipeline

```mermaid
flowchart LR
    subgraph Offline["Indexing (offline)"]
        A["Ingest: PDF, DOCX, HTML"] --> B["Parse to clean text + structure"]
        B --> C["Chunk"]
        C --> D["Embed each chunk"]
        D --> E["Index: vector + BM25 + metadata"]
    end
    subgraph Online["Query time"]
        Q["User question"] --> R["Rewrite / route"]
        R --> S["Retrieve top-k"]
        S --> T["Rerank"]
        T --> U["Prompt with context"]
        U --> V["Generate answer with citations"]
    end
    E --> S
```

हर box एक ऐसी जगह है जहाँ quality खो सकती है, और pipeline में शुरुआत की गलतियाँ बाद में ठीक नहीं हो सकतीं। जो table parsing में बिगड़ गई, वह retrieve नहीं हो सकती, चाहे आपका reranker कितना भी अच्छा हो।

## Parsing: garbage in, garbage out

PDF असल में document नहीं होते। वे drawing instructions होते हैं: "ये glyphs इन coordinates पर रखो"। इनसे साफ़ text निकालते समय बार-बार वही problems आती हैं:

- **Reading order:** two-column layouts की lines आपस में गुँथ जाती हैं, और sidebars paragraphs के बीच में आ जाते हैं।
- **Headers, footers और page numbers** हर page पर repeat होते हैं और chunks को गंदा करते हैं।
- **Hyphenation और line breaks** शब्दों को तोड़ देते हैं ("recruit-\nment")।
- **Tables** अपना structure खो देती हैं और बिना rows या headers के cells की एक लंबी धारा बन जाती हैं। तब "post X का pay level क्या है?" जैसे सवाल का जवाब देना नामुमकिन हो जाता है।
- **Scanned PDFs** में text layer होती ही नहीं, इसलिए OCR चाहिए। OCR मिलते-जुलते digits और characters में confuse होता है, stamps, signatures और handwriting में दिक्कत करता है, और Devanagari पर इसकी quality engine के हिसाब से बहुत बदलती है।

Practice में जो काम करता है:

1. **Parsed output को देखिए।** कुछ भी chunk करने से पहले 20 random parsed pages print कीजिए। RAG की ज़्यादातर quality problems यहीं दिख जाती हैं।
2. **हर document type के लिए अलग parser चुनिए:** text-layer वाले PDF के लिए PDF library, scans के लिए OCR या vision model, DOCX के लिए DOCX parser (यह headings और tables बचाकर रखता है)।
3. **Tables को ऐसे text में बदलिए जो model पढ़ सके:** Markdown या HTML tables, या हर row की एक line जिसमें headers दोहराए गए हों ("Post: X | Pay level: 7 | Age limit: 30")।
4. **Structure को metadata के रूप में रखिए:** document title, section heading path, page number। Citations और filtering के लिए ये चाहिए।
5. **Extraction quality को measure कीजिए** एक labelled sample पर (field-level accuracy), अंदाज़े से नहीं।

:::yourwork[MeitY OCR: इसे एक measured story बनाइए]
आपका OCR extraction वाला काम ठीक यहीं आता है। Interviews के लिए यह बताने को तैयार रहिए कि आपने कौन-सा engine use किया, tables और scans को कैसे handle किया, और quality कैसे measure की। Resume review कहता है कि 30–50 documents label कीजिए और field-level accuracy निकालिए। वह number, और साथ में एक ठोस failure जो आपने ठीक किया (मान लीजिए, merged table cells), एक ऐसे percentage से कहीं ज़्यादा convincing है जिसका source कोई trace नहीं कर सकता।
:::

## Chunking

Chunk करना ही क्यों?

- Embedding models की input limits होती हैं, और **एक vector एक हद तक ही represent कर सकता है**। दस topics पर average किया गया vector उनमें से किसी से भी ठीक से match नहीं करता।
- Retrieval chunk के level पर काम करता है: आप वही return कर सकते हैं जो आपने index किया है।
- Context budget सीमित है, इसलिए आपको *relevant* paragraph चाहिए, पूरा 40 pages का document नहीं।

::video{id="8OJC21T2SL4" title="The 5 Levels Of Text Splitting For Retrieval — Greg Kamradt"}

### 1. Fixed-size, overlap के साथ

हर N tokens (या characters) पर काटिए, और लगातार chunks में M का overlap रखिए। Overlap (आमतौर पर 10–20%) का मतलब है कि boundary पार करने वाला sentence कम से कम एक chunk में पूरा आता है।

- **Pros:** आसान, तेज़, chunk sizes predictable।
- **Cons:** structure को ignore करता है, sentence और table के बीच से काट देता है।

### 2. Recursive character splitting (LangChain का `RecursiveCharacterTextSplitter` यही करता है)

यह वह default है जिसे ज़्यादातर लोग बिना जाने use करते हैं कि यह करता क्या है। ठीक-ठीक:

1. इसके पास separators की एक ordered list होती है, default में `["\n\n", "\n", " ", ""]`: पहले paragraphs, फिर lines, फिर words, फिर characters।
2. यह **text में मौजूद पहला separator** चुनता है और पूरे text को उस पर split करता है।
3. फिर यह pieces पर एक-एक करके चलता है। `chunk_size` से छोटे pieces इकट्ठे होते जाते हैं। जब कोई बहुत लंबा piece मिलता है, तो यह पहले इकट्ठे हुए छोटे pieces को chunks में **merge** करता है, फिर उस लंबे piece को *बचे हुए*, finer separators से **recursively split** करता है।
4. **Merging** लगातार छोटे pieces को एक chunk में तब तक भरता है जब तक अगला piece जोड़ने से `chunk_size` पार न हो जाए। फिर यह chunk emit करता है और आगे से pieces हटाता जाता है, जब तक बचा हुआ हिस्सा `chunk_overlap` से लंबा न रहे। वही बचे हुए pieces अगला chunk शुरू करते हैं, और वही overlap हैं।

ये details interviewers (और debugging sessions) पकड़ लेते हैं:

- **Default में lengths characters में होती हैं** (`length_function=len`), tokens में नहीं। Token sizes चाहिए तो token-based constructor use कीजिए।
- **Overlap पूरे pieces से बनता है।** अगर आपके pieces लंबे paragraphs हैं, तो `chunk_overlap=200` set करने के बावजूद असली overlap zero हो सकता है।
- Base class के defaults `chunk_size=4000` और `chunk_overlap=200` हैं, जो ज़्यादातर retrieval के लिए बड़े हैं।
- Default में separators अगले piece के साथ जुड़े रहते हैं, और chunks के आसपास का whitespace हटा दिया जाता है।

नीचे एक from-scratch version है जो यही logic follow करता है। Flagship में अपना खुद का लिखिए; यह उसे check करने के लिए reference है।

```python
SEPARATORS = ("\n\n", "\n", ". ", " ", "")

def merge_pieces(pieces: list[str], sep: str, chunk_size: int, overlap: int) -> list[str]:
    """Greedily pack small pieces into chunks; carry whole trailing pieces forward as overlap."""
    chunks, window = [], []
    for piece in pieces:
        if window and len(sep.join(window + [piece])) > chunk_size:
            chunks.append(sep.join(window))
            # drop pieces from the front until the rest fits as overlap and leaves room for `piece`
            while window and (
                len(sep.join(window)) > overlap
                or len(sep.join(window + [piece])) > chunk_size
            ):
                window.pop(0)
        window.append(piece)
    if window:
        chunks.append(sep.join(window))
    return chunks

def recursive_split(text: str, chunk_size: int = 800, overlap: int = 100,
                    separators: tuple[str, ...] = SEPARATORS) -> list[str]:
    # 1. the coarsest separator that actually occurs in this text
    sep, finer = separators[-1], ()
    for i, s in enumerate(separators):
        if s == "" or s in text:
            sep, finer = s, separators[i + 1:]
            break
    pieces = list(text) if sep == "" else [p for p in text.split(sep) if p.strip()]
    # 2. collect small pieces; recurse into pieces that are too long
    chunks, small = [], []
    for piece in pieces:
        if len(piece) <= chunk_size:
            small.append(piece)
            continue
        chunks += merge_pieces(small, sep, chunk_size, overlap)
        small = []
        chunks += recursive_split(piece, chunk_size, overlap, finer) if finer else [piece]
    chunks += merge_pieces(small, sep, chunk_size, overlap)
    return [c.strip() for c in chunks if c.strip()]

doc = (
    "Refunds\n\n"
    "Refunds are issued to the original payment method. Most refunds arrive within "
    "5 business days. Bank transfers can take up to 10 business days.\n\n"
    "Exchanges\n\n"
    "You can exchange an item once. The replacement ships after we receive the original. "
    "Exchanges are free for members and cost a flat fee for everyone else."
)
for chunk in recursive_split(doc, chunk_size=120, overlap=60):
    print(len(chunk), repr(chunk))
```

इसे चलाइए और output देखिए। Headings "Refunds" और "Exchanges" **छोटे-छोटे orphan chunks** बनकर निकलते हैं, क्योंकि उनके बाद वाला हर paragraph उनके साथ merge होने के लिए बहुत लंबा था और अलग से split हुआ। Sentence "Most refunds arrive within 5 business days" दो chunks में आता है, यानी overlap काम कर रहा है। (LangChain से अलग, यह version chunk के किनारों पर separator हटा देता है, इसलिए किसी chunk का आख़िरी full stop गायब हो सकता है।) यही orphan heading अगली strategy की वजह है।

### 3. Structure-aware chunking

Document के अपने structure पर split कीजिए: Markdown या HTML headings, numbered rules और clauses, code blocks, table boundaries। फिर **हर chunk के साथ heading path जोड़िए**, metadata के रूप में और अक्सर text में ही prefix के रूप में भी:

```text
[Recruitment Rules 2019 > Schedule > Column 5: Age limit]
Not exceeding 30 years. Relaxable for Government servants up to 5 years ...
```

Documentation sets और सरकारी rules बहुत structured होते हैं, इसलिए उनके लिए recursive splitting के मुकाबले यह आमतौर पर सबसे बड़ा single फ़ायदा है। इससे citations भी साफ़ मिलती हैं।

### 4. Sentence-based और semantic chunking

- **Sentence-based:** एक ठीक-ठाक sentence splitter से text को sentences में बाँटिए ("Rs. 500" और "No. 7" जैसे cases handle कीजिए), फिर पूरे sentences को size limit तक pack कीजिए।
- **Semantic chunking:** हर sentence को embed कीजिए, पड़ोसी sentences के बीच cosine similarity निकालिए, और जहाँ similarity अचानक गिरे (मसलन किसी percentile threshold से नीचे) वहाँ काटिए। तब chunks character count के बजाय topic बदलने के हिसाब से बनते हैं।

Semantic chunking में index time पर हर sentence के लिए एक embedding call लगती है, और published comparisons में पाया गया है कि यह **simpler splitting को लगातार नहीं हराता**। इसे upgrade मत मानिए, बल्कि एक hypothesis मानिए जिसे अपने evals पर test करना है।

### 5. Parent-child (small-to-big)

**छोटे** chunks (एक sentence या एक paragraph) index कीजिए क्योंकि उनका embedding precise होता है, लेकिन LLM को **parent** (पूरा section) **return कीजिए** क्योंकि जवाब देने के लिए उसे context चाहिए। हर child पर एक `parent_id` store कीजिए। Query time पर children retrieve कीजिए, उन्हें उनके parents से map कीजिए, de-duplicate कीजिए, और parents भेजिए। इसका एक variant, sentence-window retrieval, matched sentence के साथ उसके दोनों तरफ़ के कुछ sentences भी return करता है।

| Strategy | Index-time cost | ताकत | कमज़ोरी |
|---|---|---|---|
| Fixed-size + overlap | सबसे कम | Simple, predictable | Sentences और tables के बीच से काटता है |
| Recursive | कम | Paragraphs और lines का ध्यान रखता है | Orphan headings; default में character-based |
| Structure-aware | कम (अच्छा parser चाहिए) | Coherent sections, heading context, citations | Sections का size बहुत अलग-अलग होता है |
| Semantic | ज़्यादा (हर sentence embed होता है) | Topic बदलने को follow करता है | फ़ायदा inconsistent; debug करना मुश्किल |
| Parent-child | Medium (दो levels) | Precise matching *और* काफ़ी context | ज़्यादा storage और plumbing |

## Chunk size चुनना, और evals से फ़ैसला करना

Trade-off:

- **छोटे chunks** precisely match करते हैं, लेकिन जवाब कई chunks में बिखर जाते हैं, आपको बड़ा top-k चाहिए, और store करने के लिए vectors ज़्यादा होते हैं।
- **बड़े chunks** ज़्यादा context रखते हैं, लेकिन उनके embeddings dilute हो जाते हैं (एक vector, कई ideas), और prompt में कम chunks आ पाते हैं।

शुरुआत के लिए समझदारी वाली range है **256–1,024 tokens, 10–20% overlap के साथ**। लेकिन ईमानदार जवाब यह है: *मैंने इसे measure किया*।

1. एक golden set बनाइए: 50–100 realistic सवाल, हर एक पर उस passage का label जो उसका जवाब देता है।
2. **Relevance का label source spans पर लगाइए** (document + section, या character offsets), **chunk IDs पर नहीं**। Chunker बदलते ही chunk IDs बदल जाते हैं, इसलिए chunk-level labels से chunkers की तुलना नामुमकिन हो जाती है। कोई retrieved chunk तब relevant गिना जाता है जब वह gold span से overlap करता है।
3. हर configuration (chunker × size × overlap) के लिए **recall@k** और **MRR** measure कीजिए (देखें [Evals: Metrics](lesson:evals-metrics)), साथ में एक sample पर answer quality, और index size और cost भी।
4. वह सबसे simple configuration चुनिए जो best से noise के दायरे में हो।

:::interview[आपने अपनी chunking strategy कैसे चुनी?]
"मैंने default पर भरोसा नहीं किया। मैंने लगभग [N] सवालों का एक golden set बनाया, हर सवाल पर उस source section का label था जो उसका जवाब देता है। मैंने chunk IDs की जगह sections को label किया, ताकि chunkers की तुलना fair तरीके से हो सके। फिर मैंने कुछ sizes पर fixed-size, recursive और structure-aware chunking को recall@5 और MRR पर compare किया। Structure-aware chunking जीती, जिसमें हर chunk के आगे heading path prefix किया गया था, क्योंकि हमारे documents numbered sections में organised हैं और headings का अपना मतलब होता है। Semantic chunking में index time पर cost ज़्यादा लगी और हमारे data पर वह इससे बेहतर नहीं निकली। जब corpus बदलता है, मैं यह comparison दोबारा चलाता हूँ।"
*(अपने असली numbers flagship की W8 results table से भरिए। जब तक वे numbers न हों, यह जवाब use मत कीजिए।)*
:::

## Embeddings

**Embedding model** किसी text को एक fixed-length vector में map करता है, ताकि मिलते-जुलते मतलब वाले texts पास-पास आएँ। Retrieval embedding models आमतौर पर transformer encoders होते हैं जिन्हें (query, relevant passage) pairs पर **contrastively** train किया जाता है: training matching pairs को पास खींचती है और batch के बाकी passages को दूर धकेलती है।

### Similarity: cosine, dot product, L2

- **Cosine similarity** = a·b / (|a| |b|): सिर्फ़ angle, length को ignore करता है। Range −1 से 1 तक।
- **Dot product** = a·b: angle *और* magnitude दोनों।
- **Euclidean (L2) distance** = |a − b|।

**अगर vectors unit length पर normalise किए गए हैं, तो तीनों एक ही ranking देते हैं**: dot product cosine के बराबर होता है, और |a − b|² = 2 − 2·cos(a, b)। इसलिए standard तरीका है कि index time पर एक बार normalise करें और सबसे तेज़ operation, inner product, use करें। वही metric use कीजिए जिससे model train हुआ था; कई models पहले से ही normalised vectors देते हैं।

### Dimensions

आम sizes हैं 384, 768, 1,024, 1,536 और 3,072। ज़्यादा dimensions ज़्यादा बारीकी पकड़ सकते हैं, लेकिन storage, memory और search time भी ज़्यादा लेते हैं। कुछ models इस तरह train किए जाते हैं कि आप vectors को कम dimensions तक **truncate** कर सकें और नुकसान थोड़ा ही हो (Matryoshka representation learning); कुछ APIs इसे `dimensions` parameter के रूप में देते हैं। 1 million chunks × 1,536 float32 dimensions पर, index overhead से पहले ही, आप लगभग 6 GB vectors store कर रहे हैं।

### Embedding model चुनना

1. **Shortlist करने के लिए public benchmark (MTEB, retrieval tasks) use कीजिए**, फ़ैसला करने के लिए नहीं। Benchmark का data आपका data नहीं है।
2. **दो-तीन candidates को अपने golden set पर evaluate कीजिए**, recall@k से।
3. **Practical constraints check कीजिए:** languages, maximum input length (उससे लंबे chunks चुपचाप truncate हो जाते हैं), dimensions, price, latency, और क्या आप इसे self-host कर सकते हैं (सरकारी data को शायद देश के अंदर ही रहना पड़े)।
4. **Prefixes के लिए model card पढ़िए।** कुछ models `"query: "` और `"passage: "` prefixes, या query side पर एक instruction expect करते हैं। इन्हें भूलने से चुपचाप recall कम हो जाता है।
5. **हर vector के साथ model का नाम और version store कीजिए।** अलग-अलग models के vectors अलग-अलग spaces में रहते हैं और उनकी तुलना नहीं हो सकती। Model बदलने का मतलब है पूरे corpus को दोबारा embed करना।

### Multilingual और हिंदी documents

- एक **multilingual** embedding model use कीजिए, और **cross-lingual** retrieval test कीजिए (अंग्रेज़ी rule के ख़िलाफ़ हिंदी सवाल, और उल्टा भी)।
- **Romanised हिंदी और Hinglish** queries test कीजिए ("aayu seema kya hai"), क्योंकि असली users यही type करते हैं।
- **OCR noise** हिंदी में embeddings को अंग्रेज़ी से ज़्यादा नुकसान पहुँचाता है। Embed करने से पहले साफ़-सफ़ाई कीजिए।
- Recall **हर language के लिए अलग** report कीजिए। Average के पीछे एक टूटा हुआ हिंदी path छिप सकता है।

### Cosine similarity से top-k, from scratch

```python
import numpy as np

def normalize(m: np.ndarray) -> np.ndarray:
    norms = np.linalg.norm(m, axis=-1, keepdims=True)
    return m / np.clip(norms, 1e-12, None)          # avoid dividing by zero

def top_k_cosine(query_vec, doc_matrix, k: int = 5) -> list[tuple[int, float]]:
    q = normalize(np.asarray(query_vec, dtype=np.float32))
    D = normalize(np.asarray(doc_matrix, dtype=np.float32))   # do this once at index time
    scores = D @ q                                   # cosine similarity for every chunk
    k = min(k, len(scores))
    idx = np.argpartition(-scores, k - 1)[:k]        # O(n): the k best, unordered
    idx = idx[np.argsort(-scores[idx])]              # sort only those k
    return [(int(i), float(scores[i])) for i in idx]

docs = np.array([[1, 0, 0], [0.9, 0.1, 0], [0, 1, 0], [10, 10, 0], [-1, 0, 0]])
print(top_k_cosine([1, 0.05, 0], docs, k=3))
# [(0, 0.9988), (1, 0.9982), (3, 0.7415)]: the long vector [10, 10, 0] doesn't win just by being long
```

इस exact, brute-force search को **flat** index कहते हैं। दसियों हज़ार chunks के लिए अक्सर इतना ही काफ़ी होता है।

## Vector indexes: speed के बदले थोड़ा recall

Brute force query की तुलना हर vector से करता है: हर query पर O(N × d), और recall perfect। Approximate nearest-neighbour (ANN) indexes थोड़ा recall छोड़कर बहुत ज़्यादा speed देते हैं।

::video{id="QvKMwLjdK-s" title="HNSW for Vector Search Explained and Implemented with Faiss — James Briggs"}

**IVF (inverted file index).** Build time पर k-means vectors को `lists` (nlist) clusters में बाँटता है। Query time पर query की तुलना cluster centroids से होती है और सिर्फ़ सबसे पास के `probes` (nprobe) clusters में search होता है। ज़्यादा probes मतलब ज़्यादा recall और धीमी queries। इसे build करने से *पहले* representative data चाहिए (clustering उसी पर train होती है), और अगर data distribution drift करे तो इसकी quality गिरती है। pgvector की guidance है कि lists ≈ rows / 1,000 (1M rows तक) और probes ≈ √lists से शुरू करें।

**HNSW (hierarchical navigable small world).** एक multi-layer graph, जिसमें हर vector अपने पास के neighbours से जुड़ा होता है। ऊपर की layers sparse होती हैं और उनमें long-range links होते हैं, motorways की तरह। सबसे नीचे की layer में हर vector होता है। Search ऊपर से शुरू होती है, greedily query की तरफ़ बढ़ती है, एक layer नीचे जाती है, और यही दोहराती है, और आख़िर में नीचे की layer पर एक चौड़ी beam search के साथ ख़त्म होती है।

- **`M`**: हर node के maximum links। ज़्यादा मतलब बेहतर recall और ज़्यादा memory (pgvector default: 16)।
- **`ef_construction`**: build करते समय candidate list का size। ज़्यादा मतलब बेहतर graph और धीमा build (default: 64)।
- **`ef_search`**: query करते समय candidate list का size। ज़्यादा मतलब बेहतर recall और धीमी queries (pgvector `hnsw.ef_search`, default: 40)। Query time पर आप यही knob tune करते हैं।

| Index | Build | Query speed | Recall | Memory | टिप्पणी |
|---|---|---|---|---|---|
| Flat | कुछ नहीं | Scale पर धीमा (linear) | 100% | सिर्फ़ vectors | दसियों या सैकड़ों हज़ार vectors तक सबसे अच्छा |
| IVF | Training data चाहिए; तेज़ | तेज़ | probes से tune होता है | कम | Data drift हो तो rebuild कीजिए |
| HNSW | धीमा, memory ज़्यादा खाता है | बहुत तेज़ | ज़्यादा; ef_search से tune होता है | ज़्यादा | आम default; inserts अच्छे से handle करता है |

**Product quantisation (PQ)** और दूसरी compression schemes memory बचाने के लिए compressed vectors store करती हैं, जिसकी कीमत थोड़ा recall है। ये बड़े scale पर dedicated vector databases में दिखती हैं।

:::warning[ANN और filters साथ में बहुत कम results दे सकते हैं]
HNSW index और `WHERE` clause के साथ, pgvector पहले index से `ef_search` candidates इकट्ठे करता है और *फिर* filter लगाता है। अगर सिर्फ़ 10% rows filter से match करती हैं, तो आपको 10 की जगह 4 results मिल सकते हैं, या एक भी नहीं। Fixes: `ef_search` बढ़ाइए, pgvector के iterative index scans use कीजिए (version 0.8 में आए), filter column के हिसाब से partition या partial index बनाइए, या बहुत selective filters के लिए exact search पर fall back कीजिए। Interviewers को यह सवाल बहुत पसंद है।
:::

## pgvector बनाम dedicated vector database

| | pgvector (PostgreSQL) | Dedicated (Pinecone, Qdrant, Weaviate, Milvus और दूसरे) |
|---|---|---|
| Operations | Postgres आप पहले से चला रहे हैं: backups, auth और monitoring मौजूद हैं | चलाने या pay करने के लिए एक और system, और उसे sync में भी रखना है |
| Data model | Vectors relational data के साथ: joins, transactions, SQL filters, row-level security | Vectors के साथ एक metadata payload; joins आपकी app में होते हैं |
| Scale | एक machine पर millions of vectors तक आराम से; HNSW indexes को RAM में fit होना चाहिए | Horizontal scale, billions of vectors और multi-tenancy के लिए design किए गए |
| Features | Exact और ANN search; keyword search Postgres full-text search या extensions से | अक्सर built-in hybrid (sparse + dense) search, quantisation, namespaces |
| Consistency | Transactional: delete की गई row search से तुरंत गायब | आमतौर पर eventually consistent |

**Default जवाब:** अगर आप पहले से Postgres चला रहे हैं और vectors दसियों millions से कम हैं, तो pgvector से शुरू कीजिए। Dedicated database पर तब जाइए जब scale, multi-tenancy या built-in hybrid search उस extra system को justify करें। जब मज़बूत keyword search उतनी ही ज़रूरी हो जितने vectors, तब Elasticsearch और OpenSearch तीसरा option हैं।

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE chunks (
    id              bigserial PRIMARY KEY,
    doc_id          text NOT NULL,
    parent_id       bigint,
    section_path    text,             -- "Rules 2019 > Schedule > Age limit"
    page            int,
    lang            text,
    content         text NOT NULL,
    embedding       vector(1024) NOT NULL,
    embedding_model text NOT NULL     -- vectors from different models are not comparable
);

CREATE INDEX ON chunks USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64);
CREATE INDEX ON chunks (lang);

SET hnsw.ef_search = 100;           -- recall/latency knob, per session or transaction
SELECT id, doc_id, section_path, 1 - (embedding <=> $1) AS cosine_similarity
FROM chunks
WHERE lang = 'hi'
ORDER BY embedding <=> $1           -- <=> is cosine distance; <-> is L2; <#> is negative inner product
LIMIT 5;
```

ध्यान दीजिए कि `ORDER BY` सीधे distance operator use करता है, इसलिए index use हो पाता है। Computed expression पर `ORDER BY cosine_similarity DESC` index use नहीं करेगा। साथ ही, pgvector के HNSW और IVFFlat indexes `vector` type के लिए 2,000 dimensions तक support करते हैं, इसलिए 3,072-dimension embeddings के लिए `halfvec` या truncation चाहिए।

:::yourwork[Friday और MeitY]
Friday अपनी long-term memory pgvector में store करता है। अपने code में check कीजिए: कौन-सा embedding model, कितने dimensions, कौन-सा distance operator, और HNSW index है या सिर्फ़ sequential scan। MeitY RAG के लिए भी यही facts पता कीजिए, साथ में chunk size और overlap, और उन्हें कैसे चुना गया। अगर ईमानदार जवाब "LangChain defaults" है, तो वही कहिए, फिर बताइए कि सही तरीके से चुनने के लिए आप क्या measure करेंगे। यह जवाब कोई गढ़ा हुआ rationale देने से बेहतर है।
:::

## Metadata: बिना चमक-दमक वाली superpower

हर chunk के साथ ये store कीजिए:

- **Identity:** `doc_id`, title, `section_path`, page, `parent_id`।
- **Filtering:** language, department, document type, साल या effective date, version, status (draft या notified)।
- **Access control:** tenant, या वे user groups जिन्हें इसे देखने की इजाज़त है। **इसे retrieval query में enforce कीजिए**, LLM से documents ignore करने को कहकर कभी नहीं।
- **Operations:** embedding model, chunker version, ingestion time, और de-duplication और re-indexing के लिए एक content hash।

Metadata से ही filters ("सिर्फ़ 2023 की notifications"), citations ("Rules 2019, page 4, Schedule"), freshness (latest version को प्राथमिकता) और debugging ("यह खराब chunk किस chunker ने बनाया?") संभव होते हैं।

## खुद को जाँचें

:::question[आप fine-tuning या long context की जगह RAG कब use करेंगे?]
RAG private या बार-बार बदलने वाली knowledge के लिए ठीक है, जहाँ मुझे citations और per-user access control चाहिए, और corpus इतना बड़ा है कि हर prompt में नहीं डाला जा सकता। छोटे corpora या one-off analysis के लिए long context ज़्यादा simple है, लेकिन हर query पर cost ज़्यादा है और lost-in-the-middle effects की दिक्कत है। Fine-tuning behaviour, format और style बदलता है; facts डालने के लिए यह भरोसेमंद नहीं है और इसमें citations नहीं होतीं। ये तीनों साथ में अच्छे से चलते हैं।
:::

:::question[RecursiveCharacterTextSplitter ठीक-ठीक क्या करता है?]
यह separators की एक ordered list लेता है (default में paragraph, line, space, फिर character), text में मौजूद पहले separator पर text को split करता है, और छोटे pieces को chunk_size तक के chunks में merge करता है, आख़िरी pieces को overlap के रूप में आगे ले जाते हुए। जो piece फिर भी बहुत लंबा है, उसे finer separators से recursively split किया जाता है। दो gotchas: default में sizes characters में होते हैं, tokens में नहीं, और overlap पूरे pieces से बनता है, इसलिए असली overlap configured value से कम हो सकता है, zero भी।
:::

:::question[आप chunk size कैसे चुनते हैं?]
256–1,024 token range और 10–20% overlap से शुरू कीजिए, फिर evals से फ़ैसला कीजिए। मैं सवालों के golden set को chunk IDs की जगह source spans पर label करता हूँ, ताकि अलग-अलग chunkers की तुलना हो सके, और हर configuration के लिए recall@k और MRR measure करता हूँ, साथ में एक sample पर answer quality भी। छोटे chunks precisely match करते हैं लेकिन context बिखेर देते हैं; बड़े chunks context रखते हैं लेकिन embedding को dilute कर देते हैं। मैं वह सबसे simple configuration चुनता हूँ जो best से noise के दायरे में हो।
:::

:::question[Parent-child (small-to-big) retrieval क्या है और यह मदद क्यों करता है?]
मैं छोटे chunks, जैसे sentences या paragraphs, index करता हूँ क्योंकि उनके embeddings precise होते हैं, लेकिन हर child अपने parent section का pointer रखता है। Query time पर मैं children retrieve करता हूँ, उन्हें उनके parents से map करता हूँ, de-duplicate करता हूँ, और parents को LLM को भेजता हूँ। इस तरह matching precise रहती है और model को जवाब देने के लिए आसपास का काफ़ी context भी मिल जाता है।
:::

:::question[Cosine similarity, dot product या L2: कौन-सा use करना चाहिए?]
जिसके लिए embedding model train हुआ था, वही। लेकिन अगर vectors unit length पर normalised हैं, तो तीनों results को एक जैसा rank करते हैं: dot product cosine के बराबर होता है, और squared L2 distance होती है 2 minus 2 गुना cosine। इसलिए मैं index time पर normalise करता हूँ और inner product use करता हूँ, जो सबसे सस्ता है। Normalisation के बिना dot product लंबे vectors को favour करता है, जो आमतौर पर आप नहीं चाहते।
:::

:::question[HNSW और उसके main parameters समझाइए।]
HNSW एक layered proximity graph है। ऊपर की layers sparse होती हैं और उनमें long-range links होते हैं, और सबसे नीचे की layer में हर vector होता है। Search ऊपर की layer से greedily नीचे उतरती है और फिर सबसे नीचे beam search करती है। M हर node के links की संख्या है, जो memory और recall के बीच का trade-off है। ef_construction build के दौरान candidate list का size है, जो build time और graph quality के बीच का trade-off है। ef_search query time पर candidate list का size है, यही वह knob है जिसे मैं recall और latency के बीच balance के लिए tune करता हूँ।
:::

:::question[pgvector या dedicated vector database?]
अगर हम पहले से Postgres चला रहे हैं और vectors दसियों millions तक हैं, तो pgvector: एक system, transactions, SQL joins और filters, और row-level security। Dedicated database पर मैं तब जाऊँगा जब हमें horizontal scale, भारी multi-tenancy, या built-in hybrid search और quantisation चाहिए, यह मानते हुए कि एक और system चलाना और sync में रखना पड़ेगा। pgvector में मैं HNSW के memory use और filtered-search problem पर नज़र रखूँगा।
:::

:::question[एक ही RAG system में हिंदी और अंग्रेज़ी documents को आप कैसे handle करेंगे?]
एक multilingual embedding model use कीजिए और cross-lingual retrieval test कीजिए: अंग्रेज़ी documents के ख़िलाफ़ हिंदी सवाल और उल्टा भी, romanised हिंदी queries समेत। Chunks का size tokens में रखिए, क्योंकि हिंदी में हर character पर ज़्यादा tokens लगते हैं। OCR noise साफ़ कीजिए, filtering के लिए language को metadata में store कीजिए, और recall हर language के लिए अलग report कीजिए, ताकि कमज़ोर हिंदी path average में छिप न सके।
:::

:::question[आप हर chunk के साथ कौन-सा metadata store करते हैं और क्यों?]
Citations और parent retrieval के लिए document ID, title, section path, page और parent ID; filtering के लिए language, date, version और document type; access-control fields, ताकि permissions query में ही enforce हों; और re-indexing और debugging के लिए embedding model, chunker version और एक content hash। Metadata से ही filtering, citations और safe multi-tenant retrieval संभव होते हैं।
:::

## बोलकर बताइए

1. `RecursiveCharacterTextSplitter` क्या करता है, step by step, 90 seconds में समझाइए, दोनों gotchas के साथ।
2. "हमारा RAG LangChain defaults use करता है। क्या हमें chunking बदलनी चाहिए?" बताइए कि आप कैसे फ़ैसला करेंगे।
3. HNSW को एक ऐसे backend engineer को समझाइए जो B-trees जानता है लेकिन vector search नहीं।
