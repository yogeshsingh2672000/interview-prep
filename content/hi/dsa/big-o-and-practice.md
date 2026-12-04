---
title: Big-O और practice कैसे करें
summary: किसी भी Python solution का time और space cost अंदाज़ा लगाना, constraints पढ़कर target complexity चुनना, और हर नए problem के लिए एक ही repeatable method follow करना, बोलते हुए।
week: 1
order: 0
minutes: 25
tags: [dsa, python, big-o, complexity, method]
source_hash: ce2bbfa74114
---

किसी भी pattern से पहले आपको दो चीज़ें चाहिए: एक solution को **measure** करने का तरीका (Big-O), और ऐसे problem को attack करने का एक **method** जो आपने पहले कभी नहीं देखा। यह lesson आपको दोनों देता है। साथ में Python के वो costs और idioms भी, जो interviewer उम्मीद करते हैं कि आपको ज़ुबानी याद हों।

::video{id="BgLTDT03QtU" title="Big-O Notation - For Coding Interviews — NeetCode"}

## Big-O क्या measure करता है

Big-O बताता है कि **input बढ़ने पर काम कितना बढ़ता है**। यह seconds नहीं गिनता। यह basic steps (एक comparison, एक addition, एक dictionary lookup) को input size `n` के function के रूप में गिनता है, और सिर्फ़ वो हिस्सा रखता है जो `n` बड़ा होने पर dominate करता है।

लगभग सारा काम दो rules करते हैं:

1. **Constants हटा दो।** `3n + 5` steps का मतलब `O(n)` है। List पर दो बार loop चलाना भी `O(n)` ही है।
2. **सिर्फ़ सबसे बड़ा term रखो।** `n² + n + 100` का मतलब `O(n²)` है। `n = 100,000` पर `n` वाला term बस noise है।

```python
def min_and_max(nums: list[int]) -> tuple[int, int]:
    lo = min(nums)       # n steps
    hi = max(nums)       # n steps
    return lo, hi        # 2n + 1 steps → O(n)
```

अलग-अलग inputs को अलग letters मिलते हैं। `a` पर loop के बाद `b` पर loop हो, तो `O(a + b)`। `b` के loop के अंदर `a` का nested loop हो, तो `O(a · b)`। जब तक दोनों same size के न हों, इन्हें एक `n` में मत मिलाइए।

Default रूप से interviewer **worst case** की बात करते हैं। जब average case अलग हो (hash maps, quicksort), तो दोनों बताइए।

## Common classes, Python के साथ

एक row को बाएँ से दाएँ पढ़िए, समझ आ जाएगा कि `n = 100,000` पर `O(n²)` क्यों मर जाता है:

```text
n          O(log n)   O(n)       O(n log n)    O(n²)             O(2ⁿ)
10         3          10         ~33           100               1,024
1,000      10         1,000      ~10,000       1,000,000         astronomically many
100,000    17         100,000    ~1,700,000    10,000,000,000    astronomically many
```

### O(1): constant

```python
def first(items: list[int]) -> int:
    return items[0]          # same cost for 10 items or 10 million
```

List में indexing, `len()` पढ़ना, और dict key lookup करना, ये सब `O(1)` हैं।

### O(log n): आधा करना

```python
def halvings(n: int) -> int:
    steps = 0
    while n > 1:
        n //= 2              # the problem shrinks by half each step
        steps += 1
    return steps             # about log₂(n) steps
```

जब भी हर step बचे हुए हिस्से का एक constant fraction फेंक दे, तो `log n` सोचिए। Binary search इसका classic example है (देखिए [Binary Search](pattern:binary-search))।

### O(n): एक pass

```python
def count_negatives(nums: list[int]) -> int:
    count = 0
    for x in nums:           # touch each element once
        if x < 0:
            count += 1
    return count
```

### O(n log n): sort, फिर कुछ linear

```python
def smallest_gap(nums: list[int]) -> int:
    nums = sorted(nums)                                   # O(n log n)
    return min(b - a for a, b in zip(nums, nums[1:]))     # O(n)
```

Total: `O(n log n + n)`, यानी `O(n log n)`। यहाँ पहुँचने का सबसे common तरीका sorting है।

### O(n²): सारे pairs

```python
def count_bigger_pairs(nums: list[int]) -> int:
    count = 0
    for i in range(len(nums)):
        for j in range(i + 1, len(nums)):    # every pair (i, j) once
            if nums[i] > nums[j]:
                count += 1
    return count
```

`n(n−1)/2` pairs भी `O(n²)` ही है; `½` एक constant है। Same input पर nested loop इसका आम signal है, और लगभग हमेशा यही आपका brute force होता है।

### O(2ⁿ): branching recursion

```python
def fib(n: int) -> int:
    if n < 2:
        return n
    return fib(n - 1) + fib(n - 2)    # each call spawns two more
```

Call tree हर level पर लगभग double हो जाता है, और वही sub-calls बार-बार repeat होते हैं:

```mermaid
flowchart TD
  A["fib(4)"] --> B["fib(3)"]
  A --> C["fib(2)"]
  B --> D["fib(2)"]
  B --> E["fib(1)"]
  C --> F["fib(1)"]
  C --> G["fib(0)"]
  D --> H["fib(1)"]
  D --> I["fib(0)"]
```

हर subset generate करना भी `O(2ⁿ)` है, और हर ordering `O(n!)`। Repeat होने वाले sub-calls को cache करने से (memoization) इस तरह की recursion `O(n)` पर आ जाती है; यह आप [1-D dynamic programming](pattern:dp-1d) में देखेंगे।

## Time vs space

**Time** steps गिनता है। **Space** वो *extra* memory गिनता है जो आपका algorithm input के ऊपर allocate करता है। Interviewer आमतौर पर output को नहीं गिनते; जहाँ फ़र्क पड़े, वहाँ यह बोल दीजिए।

```python
def common_slow(a: list[int], b: list[int]) -> list[int]:
    return [x for x in a if x in b]          # O(a·b) time, O(1) extra space

def common_fast(a: list[int], b: list[int]) -> list[int]:
    b_set = set(b)                           # O(b) extra space
    return [x for x in a if x in b_set]      # O(a + b) time
```

यह trade आप सबसे ज़्यादा करेंगे: **nested loop हटाने के लिए set या dict पर memory खर्च करो।**

## Amortized cost: `append` O(1) क्यों है

Python list असल में एक array है जिसके end पर कुछ खाली जगह होती है। `append` अगले खाली slot में लिख देता है: `O(1)`। जब जगह खत्म हो जाती है, Python एक बड़ा array allocate करता है और सब कुछ उसमें copy करता है: उस एक call के लिए `O(n)`।

क्योंकि array हर बार एक fixed *fraction* से बढ़ता है, बड़ी copies कम ही होती हैं। इसे doubling मान लीजिए: `n` appends का cost है `n` writes, plus `1 + 2 + 4 + … + n < 2n` की copies। कुल मिलाकर `3n` steps से कम, यानी हर append **पूरे sequence पर average में** `O(1)` का पड़ता है। "Amortized O(1)" का यही मतलब है।

Dicts और sets भी ऐसे ही काम करते हैं: inserts और lookups average में `O(1)` हैं, और कभी-कभार के resizes amortize हो जाते हैं। असली worst case (बहुत सारी keys का collide होना) `O(n)` है। Interview में "O(1) average" बोलिए और आगे बढ़िए।

क्या सस्ता *नहीं* है: `lst.pop(0)` और `lst.insert(0, x)` बाकी हर element को shift करते हैं, हर बार `O(n)`। Queues के लिए `collections.deque` use कीजिए।

## Python cost cheat sheet

| Operation | Cost | Note |
|---|---|---|
| `lst[i]`, `lst[i] = x`, `len(lst)` | O(1) | |
| `lst.append(x)`, `lst.pop()` | O(1) amortized | सिर्फ़ list के end पर |
| `lst.pop(0)`, `lst.insert(0, x)` | O(n) | सब कुछ shift करता है |
| `x in lst`, `lst.index(x)`, `lst.remove(x)` | O(n) | linear scan |
| `lst[a:b]` | O(b − a) | slicing **copy** करता है |
| `lst.sort()`, `sorted(lst)` | O(n log n) | stable; `sorted` नई list बनाता है |
| `min`, `max`, `sum` | O(n) | |
| `d[k]`, `d[k] = v`, `k in d`, `del d[k]` | O(1) average | O(n) worst case |
| `s.add(x)`, `x in s`, `s.discard(x)` | O(1) average | |
| `s1 & s2` / `s1 \| s2` | O(min(len)) / O(len1 + len2) | |
| `dq.append`, `dq.appendleft`, `dq.pop`, `dq.popleft` | O(1) | बीच में `dq[i]` O(n) है |
| `heapq.heappush`, `heapq.heappop` | O(log n) | |
| `heapq.heapify(lst)`, `h[0]` | O(n), O(1) | `h[0]` minimum को peek करता है |
| `bisect.bisect_left` | O(log n) | पर `bisect.insort` O(n) है: insert shift करता है |
| `str + str` | O(result की length) | strings immutable हैं: हर बार नई string |
| `"".join(parts)` | O(total length) | |
| `s[::-1]`, `s.split()`, `s.lower()`, `sorted(s)` | O(n), O(n), O(n), O(n log n) | हर एक नया object return करता है |
| `Counter(iterable)` | O(n) | |

### Strings immutable हैं

```python
s = ""
for word in words:
    s += word            # may copy the whole string so far: O(n²) worst case

s = "".join(words)       # O(n): collect pieces, join once
```

CPython कभी-कभी `+=` को in place optimise कर देता है, पर इस पर भरोसा मत कीजिए। Pieces की एक list बनाइए और end में एक बार join कीजिए।

## Recursion stack space use करती है

हर recursive call return होने तक एक stack frame ज़िंदा रखता है। इसलिए **recursion depth ही space है**: depth `d` की memory `O(d)` है, चाहे आपने एक भी list न बनाई हो।

```python
def total(nums: list[int], i: int = 0) -> int:
    if i == len(nums):
        return 0
    return nums[i] + total(nums, i + 1)    # depth n → O(n) stack space
```

Python की default recursion limit लगभग 1,000 frames है, इसलिए `total(list(range(5000)))` `RecursionError` raise करेगा। या तो इसे loop में rewrite कीजिए, या `sys.setrecursionlimit(10**6)` से limit बढ़ाइए और बोलिए कि production में आप iterative version prefer करेंगे।

Common shapes के लिए stack space:

- Recursive binary search: depth `log n`, इसलिए `O(log n)` space।
- Balanced tree पर DFS: `O(log n)`। Skewed tree पर (जो असल में linked list ही है): `O(n)`।
- Naive `fib`: `O(2ⁿ)` time, पर space सिर्फ़ `O(n)`, क्योंकि एक समय पर stack पर सिर्फ़ एक root-to-leaf path होता है।

:::warning[Recursion के अंदर slicing]
`total(nums[1:])` मासूम दिखता है, पर हर call बाकी list को copy करता है: `O(n²)` time और memory। Slice की जगह एक index (`i + 1`) या bounds का pair pass कीजिए।
:::

## Constraints पढ़कर target निकालिए

LeetCode `1 <= nums.length <= 10^5` जैसे constraints देता है। यह line आपको intended solution की complexity बता देती है। Python मोटे तौर पर एक second में 10⁷ simple operations कर पाता है, इसलिए ज़्यादा से ज़्यादा लगभग 10⁷–10⁸ steps का target रखिए।

| Input size `n` कितना तक | Target complexity | Typical tools |
|---|---|---|
| ~10 | O(n!) या O(2ⁿ · n) | permutations, backtracking |
| ~20 | O(2ⁿ) | subsets, bitmasks |
| ~500 | O(n³) | triple loops, कुछ DP |
| ~5,000 | O(n²) | nested loops, 2-D DP |
| ~10⁵ से 10⁶ | O(n log n) या O(n) | sorting, hashing, two pointers, sliding window, heaps |
| 10⁹ और उससे ऊपर | O(log n) या O(1) | binary search, maths |

Example: `n ≤ 10^5` का मतलब है कि `O(n²)` लगभग 10¹⁰ steps होगा, जो बहुत ज़्यादा slow है। आपको `O(n log n)` या उससे बेहतर चाहिए, तो sorting, hash maps, two pointers या sliding window के बारे में सोचना शुरू कीजिए।

**Value** ranges भी देखिए। अगर values 10⁹ तक जाती हैं और सवाल "the minimum X such that…" पूछता है, तो यह answer पर binary search का hint है।

## नए problem को कैसे approach करें

हर बार यही सात steps use कीजिए, practice में भी और interview में भी:

```mermaid
flowchart LR
  A["1. Clarify"] --> B["2. Examples"] --> C["3. Brute force"] --> D["4. Optimise"] --> E["5. Code"] --> F["6. Test"] --> G["7. Complexity"]
```

1. **Clarify।** Problem को अपने शब्दों में दोबारा बोलिए। Input size, empty input, duplicates, negatives, sorted है या नहीं, और answer न हो तो क्या return करना है, ये सब पूछिए।
2. **Examples।** एक normal example और एक-दो edge cases हाथ से लिखिए, expected output के साथ। एक example हाथ से solve करने पर अक्सर algorithm दिख जाता है।
3. **Brute force।** Obvious solution और उसकी complexity बोलिए, भले ही वो slow हो। इससे साबित होता है कि आपको problem समझ आया है, और एक fallback भी मिल जाता है।
4. **Optimise।** Brute force को constraints वाले target से compare कीजिए, और नीचे वाले सवाल पूछिए।
5. **Code।** साफ़ names, छोटे helpers, और type करते हुए बोलते रहिए।
6. **Test।** छोटे example पर *code* को trace कीजिए (अपनी intention को नहीं), फिर edge cases पर।
7. **Complexity।** Time और space बताइए, और क्यों।

ये सवाल optimisation खोलते हैं:

- Brute force कौन सा काम **repeat** कर रहा है? क्या कोई dict या set उसे याद रख सकता है? → [Arrays और hashing](pattern:arrays-hashing)
- क्या input **sorted** है, या sort करने से मदद मिलेगी? → [Two pointers](pattern:two-pointers), [Binary search](pattern:binary-search)
- क्या बात किसी **contiguous** subarray या substring की है? → [Sliding window](pattern:sliding-window), prefix sums
- क्या मुझे **सबसे recent unmatched** चीज़ चाहिए? → [Stack](pattern:stack)
- क्या answer **monotonic** है ("अगर X चलता है, तो उससे बड़ा कुछ भी चलेगा")? → answer पर binary search
- क्या मुझे बार-बार **k smallest / largest** चाहिए? → [Heap](pattern:heap-priority-queue)

हर बार ये edge cases test कीजिए: empty input, एक element, सारे elements equal, negatives और zero, duplicates, पहले से sorted या reverse sorted, `k = 0` या `k` का `n` से बड़ा होना।

### अपने 25 minutes कैसे खर्च करें

| Minutes | क्या करना है |
|---|---|
| 0–3 | पढ़िए, clarify कीजिए, दो examples हाथ से लिखिए |
| 3–8 | Brute force और उसकी complexity बोलिए |
| 8–15 | ऊपर वाले सवालों से optimisation ढूँढिए |
| 15–23 | Code कीजिए |
| 23–25 | एक example और edge cases trace कीजिए |

25 minutes पर अटक गए? रुक जाइए। Problem page पर NeetCode का explanation देखिए, फिर अपने log में **key insight** एक sentence में लिखिए। कल उसे बिना देखे शुरू से दोबारा solve कीजिए।

## बोलते हुए सोचना

Interviewer आपके process को उतना ही grade करते हैं जितना आपके code को। पाँच minute की चुप्पी "अटक गया" जैसी लगती है। बताते रहिए कि आप क्या try कर रहे हैं, क्यों, और क्या rule out कर चुके हैं। सात steps को अपनी script की तरह use कीजिए।

:::interview[शुरू से एक problem narrate करना]
Problem: log entries `(user_id, timestamp)` की एक list दी है, वो user return करो जिसकी सबसे ज़्यादा entries हैं।

"मैं इसे दोबारा बोलता हूँ: मुझे tuples की एक list मिलती है और मुझे वो user_id return करना है जो सबसे ज़्यादा बार आता है। क्या list empty हो सकती है? और tie होने पर, क्या मैं tied users में से कोई भी return कर सकता हूँ? OK।

Brute force यह है: हर distinct user के लिए पूरी list scan करो और count करो। जब ज़्यादातर users distinct हों, तो यह O(n²) है।

इसकी जगह मैं इसे एक pass में कर सकता हूँ: user से count का एक dictionary, फिर max ले लो। यह O(n) time और u distinct users के लिए O(u) space है। n अगर 10^5 तक है, तो यह आराम से fast है।

मैं इसे code करता हूँ, फिर example trace करता हूँ। Edge cases: empty list पर None return होगा, और single entry पर वही user। Final answer: O(n) time, O(u) space।"
:::

## Interviews के लिए Python idioms

### Counting और grouping

```python
from collections import Counter, defaultdict

counts = Counter("mississippi")      # Counter({'i': 4, 's': 4, 'p': 2, 'm': 1})
counts.most_common(2)                # [('i', 4), ('s', 4)]
counts["z"]                          # 0, missing keys don't raise

by_len = defaultdict(list)
for w in ["hi", "yo", "hey"]:
    by_len[len(w)].append(w)         # {2: ['hi', 'yo'], 3: ['hey']}
```

### Queues: `deque`

```python
from collections import deque

q = deque([1, 2, 3])
q.append(4)          # right end, O(1)
q.popleft()          # 1, left end, O(1); never use list.pop(0) for a queue
```

### Heaps: `heapq` एक min-heap है

```python
import heapq

h = [5, 1, 8, 3]
heapq.heapify(h)             # O(n), in place
heapq.heappush(h, 2)         # O(log n)
heapq.heappop(h)             # 1, the smallest
heapq.nlargest(2, [5, 1, 8]) # [8, 5]

max_heap = []
heapq.heappush(max_heap, -8) # max-heap trick: push negatives,
-heapq.heappop(max_heap)     # and negate again when you pop → 8
```

### Sorted lists: `bisect`

```python
import bisect

a = [1, 3, 3, 7]
bisect.bisect_left(a, 3)     # 1: first index where 3 could be inserted
bisect.bisect_right(a, 3)    # 3: the index just after the last 3
```

### Key के साथ sorting

```python
people = [("asha", 31), ("ravi", 25), ("meera", 31)]
sorted(people, key=lambda p: (-p[1], p[0]))
# [('asha', 31), ('meera', 31), ('ravi', 25)]  age descending, then name
```

### Index bugs के बिना loops

```python
for i, x in enumerate(nums):       # index and value together
    ...
for a, b in zip(xs, ys):           # walk two sequences in step
    ...
for a, b in zip(nums, nums[1:]):   # adjacent pairs (the slice copies: O(n) extra)
    ...
```

### छोटी चीज़ें जो time बचाती हैं

```python
best = float("inf")          # "nothing yet" for a minimum; float("-inf") for a maximum
best = min(best, 42)

q, r = divmod(17, 5)         # (3, 2)
ord("c") - ord("a")          # 2: letter → 0–25 index
rev = s[::-1]                # O(n) copy, fine once, costly inside a loop
key = tuple(sorted_list)     # lists can't be dict keys; tuples can
```

:::tip[Integer division]
`//` negative infinity की तरफ़ floor करता है: `-7 // 2` का result `-4` है। जब problem कहे "truncate toward zero", तो उसकी जगह `int(a / b)` use कीजिए।
:::

## खुद को जाँचें

:::question[`x in my_list` का cost `x in my_set` के मुकाबले कितना है?]
`x in my_list` एक linear scan है, O(n)। `x in my_set` एक hash lookup है, average में O(1)। List को set में बदलने का cost एक बार O(n) है, जो कुछ lookups के बाद ही वसूल हो जाता है।
:::

:::question[`list.append` O(1) क्यों है, जबकि कभी-कभी यह पूरी list copy करता है?]
भरने पर list एक fixed fraction से बढ़ती है, इसलिए जैसे-जैसे वो बढ़ती है, copies कम होती जाती हैं। n appends में कुल copying लगभग 2n steps से कम है, इसलिए हर append का average (amortized) cost O(1) है, भले ही कोई एक append O(n) हो सकता है।
:::

:::question[Constraints कहते हैं `n <= 10^5`। आपको कौन सी complexity target करनी चाहिए, और इससे क्या rule out होता है?]
O(n log n) या O(n) target कीजिए। O(n²) लगभग 10¹⁰ steps होगा, जो Python में बहुत ज़्यादा slow है। तो sorting, hash maps, two pointers, sliding window, heaps या binary search सोचिए, nested loops नहीं।
:::

:::question[एक recursive function n levels गहरा जाता है पर कोई list नहीं बनाता। उसकी space complexity क्या है?]
O(n)। हर pending call एक stack frame रखता है, इसलिए depth ही space है। Python में लगभग 1,000 levels पर default recursion limit भी hit हो जाती है, इसलिए गहरी recursion को iterative rewrite की ज़रूरत पड़ सकती है।
:::

:::question[Loop में `+=` से string बनाना बुरा idea क्यों है, और इसकी जगह क्या करना चाहिए?]
Strings immutable हैं, इसलिए हर `+=` अब तक बनी पूरी string copy कर सकता है, जिससे worst case में O(n²) हो जाता है। Pieces को एक list में append कीजिए और end में एक बार `"".join(pieces)` call कीजिए, जो O(n) है।
:::

:::question[List को sort करके फिर एक बार scan करने की overall complexity क्या है?]
O(n log n + n), जो simplify होकर O(n log n) बनता है। Sort dominate करता है; सिर्फ़ सबसे बड़ा term रखिए।
:::

:::question[Python में max-heap कैसे बनाते हैं?]
`heapq` सिर्फ़ min-heap देता है। Negated values push कीजिए (`heappush(h, -x)`) और pop करते समय फिर से negate कीजिए (`-heappop(h)`)। Tuples के लिए, जिस field से sort करना है उसे negate कीजिए।
:::

:::question[नए problem को approach करने के सात steps क्या हैं?]
Clarify, examples, brute force (उसकी complexity के साथ), optimise, code, examples और edge cases पर code trace करके test, फिर time और space complexity बताना। हर step बोलकर narrate कीजिए।
:::
