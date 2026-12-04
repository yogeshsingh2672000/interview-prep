---
title: Arrays और Hashing
summary: Dicts और sets से बार-बार की searching को O(1) lookups में बदलें, और counting, grouping, prefix-sum, bucket और in-place patterns को देखते ही पहचानें।
week: 1
order: 1
minutes: 22
tags: [dsa, python, arrays, hashing, prefix-sum]
source_hash: a6d5320c4b1c
---

"Brute force को fast बनाओ" वाले ज़्यादातर moves यहीं से शुरू होते हैं। Brute force array को बार-बार search करता है; hash map **याद रखता है** कि आप पहले क्या देख चुके हैं, इसलिए हर search एक `O(1)` lookup बन जाता है। यह lesson यही move और इसके रिश्तेदार cover करता है: counting, grouping, prefix sums, bucket sort और in-place marking।

::video{id="shs0KM3wKv8" title="Data Structures: Hash Tables — HackerRank"}

## इसे कैसे पहचानें

जब problem ये बातें कहे या इशारा करे, तो dict या set उठाइए:

- "क्या यह हमने **पहले** देखा है?", "क्या कोई **duplicate** है?", "क्या कोई **matching** element मौजूद है?"
- "हर value कितनी **बार** आती है?", "सबसे ज़्यादा / सबसे कम **frequent**"
- "जो items किसी तरह से **equivalent** हैं, उन्हें group करो"
- "किसी **subarray** का sum (या count)", ख़ासकर negative numbers के साथ
- आपका brute force एक **nested loop** है जिसमें inner loop बस कुछ search कर रहा है

आख़िरी signal सबसे बड़ा है। अगर inner loop पूछ रहा है "क्या X यहाँ है?", तो set इसका जवाब `O(1)` में देता है।

## Core idea: जो देखा है उसे याद रखो

```mermaid
flowchart LR
  A["Next element x"] --> B{"Is what x needs already in seen?"}
  B -- yes --> C["Found an answer"]
  B -- no --> D["Store x in seen"]
  D --> A
```

Nested-loop version हर pair को compare करता है, `O(n²)`। One-pass version loop की जगह dict में पीछे देखता है: `O(n)` extra space के बदले `O(n)` time।

## Template 1: seen set या seen map

जब सिर्फ़ "क्या मैंने इसे देखा है?" चाहिए, तो **set** use कीजिए। जब उसके बारे में कुछ और भी चाहिए, जैसे उसका index, उसका count, या वो आख़िरी बार कहाँ दिखा, तो **dict** use कीजिए।

```python
def first_repeated(s: str) -> str | None:
    seen: set[str] = set()
    for ch in s:
        if ch in seen:
            return ch          # the first character to appear a second time
        seen.add(ch)
    return None
```

एक dict version: क्या दो equal values ज़्यादा से ज़्यादा `k` positions की दूरी पर हैं? (LeetCode 219, Contains Duplicate II.)

```python
def contains_nearby_duplicate(nums: list[int], k: int) -> bool:
    last_seen: dict[int, int] = {}          # value -> latest index
    for i, x in enumerate(nums):
        if x in last_seen and i - last_seen[x] <= k:
            return True
        last_seen[x] = i                    # overwrite: the latest index is the closest
    return False
```

Loop के अंदर order मायने रखता है: **पहले check करो, फिर store करो**। पहले store करने से एक element ख़ुद से ही match हो जाएगा।

## Template 2: frequency counting

`Counter` एक dict है जिसकी default value 0 होती है। इसे `O(n)` में बनाइए, फिर सवालों के जवाब `O(1)` में दीजिए।

```python
from collections import Counter

def can_build(note: str, magazine: str) -> bool:     # LeetCode 383, Ransom Note
    have = Counter(magazine)
    for ch in note:
        if have[ch] == 0:
            return False
        have[ch] -= 1
    return True
```

जब alphabet छोटा और fixed हो (मान लीजिए lowercase letters), तो 26 counts की एक list भी उतनी ही अच्छी है और थोड़ी fast भी:

```python
counts = [0] * 26
for ch in "banana":
    counts[ord(ch) - ord("a")] += 1      # a → 0, b → 1, …
```

## Template 3: canonical key से grouping

"Equivalent items को group करो" का मतलब है: एक ऐसी **key** ढूँढो जो group के हर member के लिए same हो और अलग-अलग groups के लिए अलग। फिर `defaultdict(list)` के साथ यह एक pass का काम है।

Example: उन strings को group करो जो एक-दूसरे के shifts हैं ("abc", "bcd" और "xyz" सब +1, +1 step करते हैं)।

```python
from collections import defaultdict

def group_shifted(words: list[str]) -> list[list[str]]:
    groups: defaultdict[tuple[int, ...], list[str]] = defaultdict(list)
    for w in words:
        key = tuple((ord(c) - ord(w[0])) % 26 for c in w)   # distances from the first letter
        groups[key].append(w)
    return list(groups.values())
```

```text
word   key          group
abc    (0, 1, 2)    A
bcd    (0, 1, 2)    A
az     (0, 25)      B
ba     (0, 25)      B   (b→a wraps around: -1 % 26 = 25)
a      (0,)         C
z      (0,)         C
```

और canonical keys जो आपको मिलेंगी:

| Equivalence | Key |
|---|---|
| Normalise करने के बाद same email | local part बिना dots या `+tag` के, plus domain |
| Same "shape" (`egg` और `add`) | first-occurrence positions का tuple, जैसे `(0, 1, 1)` |
| Origin से गुज़रने वाली same line पर points | reduced fraction `(dy // g, dx // g)` जहाँ `g = gcd(dy, dx)`, plus एक sign rule |

Key का **hashable** होना ज़रूरी है: tuples, strings और numbers चलते हैं; lists और sets नहीं।

## Prefix sums (और prefix products)

Prefix array running totals store करता है, इसलिए `O(n)` में build होने के बाद कोई भी range sum `O(1)` में मिल जाता है।

```python
from itertools import accumulate

nums = [3, 1, 4, 1, 5]
prefix = [0] + list(accumulate(nums))   # [0, 3, 4, 8, 9, 14]
# sum of nums[l..r] inclusive = prefix[r + 1] - prefix[l]
prefix[4] - prefix[1]                   # 1 + 4 + 1 = 6
```

शुरू वाले `0` का मतलब है "कुछ नहीं का sum", जिससे index 0 से शुरू होने वाली ranges का special case हट जाता है।

अक्सर आपको पूरा array नहीं, सिर्फ़ एक **running** total चाहिए। "Left side vs right side" वाले सवाल इसका classic case हैं। यह रहा pivot index (LeetCode 724): वो index जहाँ उसके left का sum उसके right के sum के बराबर हो।

```python
def pivot_index(nums: list[int]) -> int:
    total = sum(nums)
    left = 0
    for i, x in enumerate(nums):
        if left == total - left - x:     # right sum = total − left − x
            return i
        left += x
    return -1
```

**Prefix products** भी ऐसे ही काम करते हैं: `0` की जगह `1` से शुरू कीजिए और multiply कीजिए। एक trap यह है कि zero को "divide करके हटाया" नहीं जा सकता, इसलिए total को divide करने के बजाय running products बनाना prefer कीजिए।

## Worked example 1: subarray sum equals K

> उन contiguous subarrays को count करो जिनका sum ठीक `k` है। Numbers negative हो सकते हैं। (LeetCode 560.)

**Brute force:** हर `(start, end)` pair try करो: `O(n²)`।

**Insight:** `nums[i+1..j]` का sum `prefix[j] − prefix[i]` है। हम चाहते हैं कि यह `k` के बराबर हो, तो हर `j` पर हम पूछते हैं: *पहले के कितने prefixes `running − k` के बराबर हैं?* यह prefix counts वाले dict में एक lookup है।

```python
def subarray_sum(nums: list[int], k: int) -> int:
    count = 0
    running = 0
    seen = {0: 1}                  # prefix sum -> how many times it has occurred
    for x in nums:
        running += x
        count += seen.get(running - k, 0)
        seen[running] = seen.get(running, 0) + 1
    return count
```

`nums = [1, -1, 1, 1]`, `k = 2` के साथ dry run:

```text
x    running   need (running-k)   seen before update      count
1    1         -1                 {0:1}                   0
-1   0         -2                 {0:1, 1:1}              0
1    1         -1                 {0:2, 1:1}              0
1    2          0                 {0:2, 1:2}              0 + 2 = 2
```

आख़िरी step पर prefix `0` **दो बार** देखा जा चुका है (शुरुआत से पहले, और `[1, -1]` के बाद), इसलिए यहाँ sum 2 वाले दो subarrays खत्म होते हैं: `[1, 1]` और `[1, -1, 1, 1]`। इसीलिए dict counts store करता है, सिर्फ़ presence नहीं।

Complexity: `O(n)` time, `O(n)` space। Sliding window क्यों नहीं? Negative numbers के साथ window बढ़ाने से sum हमेशा नहीं बढ़ता, इसलिए आप तय नहीं कर सकते कि उसे कब shrink करना है।

## Bucket sort: जब values bounded हों

Sorting का cost `O(n log n)` है। पर जिस चीज़ से आप sort कर रहे हैं, अगर वो **एक छोटा integer है जिसका maximum पता है**, तो आप सीधे buckets के array में `O(n)` में index कर सकते हैं। Frequencies इसका classic case हैं: कोई भी value `n` से ज़्यादा बार नहीं आ सकती।

## Worked example 2: characters को frequency से sort करना

> String के characters को इस हिसाब से sort करके return करो कि वो कितनी बार आते हैं, सबसे frequent पहले। (LeetCode 451.)

```python
from collections import Counter

def frequency_sort(s: str) -> str:
    counts = Counter(s)
    buckets: list[list[str]] = [[] for _ in range(len(s) + 1)]
    for ch, c in counts.items():
        buckets[c].append(ch)               # bucket index = frequency
    out = []
    for freq in range(len(s), 0, -1):       # highest frequency first
        for ch in buckets[freq]:
            out.append(ch * freq)
    return "".join(out)
```

`"banana"` के साथ dry run:

```text
counts:   {b: 1, a: 3, n: 2}
buckets:  index 0: []   1: [b]   2: [n]   3: [a]   4–6: []
walk 6→1: a*3, n*2, b*1  →  "aaannb"
```

Complexity: `O(n)` time और space। Sorting वाला version (`sorted(counts.items(), key=…)`) `u` distinct characters के लिए `O(n + u log u)` है, जिसे mention करना भी ठीक है।

## In-place tricks

जब values एक known range में हों, जैसे `1..n`, तो **array ख़ुद अपना hash map बन सकता है**: value `v` index `v − 1` पर "रहती" है, और आप उसका sign flip करके उसे mark करते हैं।

`1..n` में से हर missing number ढूँढो (LeetCode 448), `O(1)` extra space के साथ:

```python
def find_disappeared(nums: list[int]) -> list[int]:
    for x in nums:
        i = abs(x) - 1              # where value |x| lives
        if nums[i] > 0:
            nums[i] = -nums[i]      # mark "|x| was seen"
    return [i + 1 for i, x in enumerate(nums) if x > 0]
```

```text
start               [ 3,  1,  3,  1]
x=3  → mark idx 2   [ 3,  1, -3,  1]
x=1  → mark idx 0   [-3,  1, -3,  1]
x=-3 → idx 2 done   [-3,  1, -3,  1]
x=1  → idx 0 done   [-3,  1, -3,  1]
positive at idx 1, 3 → missing [2, 4]
```

`abs(x)` use कीजिए, क्योंकि जो value आप पढ़ रहे हैं वो शायद पहले ही flip हो चुकी हो। बाकी in-place moves: swap करके सही position पर रखना, और write pointer से overwrite करना ([Two pointers](pattern:two-pointers) में cover किया गया है)।

## Complexity एक नज़र में

| Technique | Time | Extra space |
|---|---|---|
| Seen set / map | O(n) | O(n) |
| Counter | O(n) | O(u) distinct values |
| Key से grouping | O(n · key cost) | O(n) |
| Prefix sums | O(n) build, हर query O(1) | O(n), या running के लिए O(1) |
| Bucket sort | O(n) | O(n) |
| Sign marking | O(n) | O(1) |

## Common variations

- **Index vs count vs last position store करना:** code करने से पहले तय कीजिए कि dict की value क्या होनी चाहिए।
- **Prefix sum + dict** "count / longest subarray with sum k" के लिए (counts store कीजिए, या "longest" के लिए first index)।
- **Prefix sum modulo m** "subarray sum divisible by m" के लिए: `running % m` store कीजिए।
- **दो sets या tuples का एक set** "इस row / column में देखा" के लिए: `(row, value)` जैसा tuple एक valid key है।
- **Frequency से top-k:** पहले count कीजिए, फिर buckets या heap।

:::warning[Common bugs]
- List को dict key की तरह use करना: `TypeError: unhashable type`। उसे `tuple` में convert कीजिए।
- Loop के अंदर `x in some_list`: यह एक छुपा हुआ O(n) है, जिससे पूरा काम O(n²) बन जाता है।
- One-pass lookup में check करने से पहले store करना, जिससे element ख़ुद से match हो जाता है।
- Prefix-sum counting में `seen = {0: 1}` भूल जाना, जिससे index 0 से शुरू होने वाले subarrays छूट जाते हैं।
- Plain dict पर missing key के लिए `d[key]` पढ़ने से `KeyError` आता है। `d.get(key, 0)`, `Counter` या `defaultdict` use कीजिए। याद रखिए कि `defaultdict` से missing key *पढ़ने* पर वो चुपचाप create हो जाती है।
- Dict पर loop करते हुए उसका size बदलना: `RuntimeError`। इसकी जगह `list(d.items())` पर loop कीजिए।
:::

## आपके plan के problems

सिर्फ़ hints: कौन सा variant लागू होता है, यह नहीं कि उसे पूरा कैसे करना है।

- [Contains Duplicate](problem:contains-duplicate): seen set, एक pass।
- [Valid Anagram](problem:valid-anagram): frequency counting। दोनों counts के बारे में क्या सच होना चाहिए?
- [Two Sum](problem:two-sum): seen map। हर number के लिए, कौन सी पहले वाली value उसे पूरा करेगी, और map को क्या return करना चाहिए?
- [Group Anagrams](problem:group-anagrams): canonical key से grouping। किसी word के सारे anagrams में common क्या है?
- [Top K Frequent Elements](problem:top-k-frequent-elements): counting, फिर bucket sort (या heap)।
- [Product of Array Except Self](problem:product-of-array-except-self): prefix products। `i` के left वाली हर चीज़ और right वाली हर चीज़ के बारे में सोचिए; division नहीं।
- [Valid Sudoku](problem:valid-sudoku): हर row, column और box के लिए seen sets। कौन सी key एक box को identify करती है?
- [Longest Consecutive Sequence](problem:longest-consecutive-sequence): set lookups। कैसे पता चलेगा कि कोई number एक run को *शुरू* करता है?

:::interview[Subarray sum equals K को narrate करना]
"Brute force हर start और end check करता है, O(n²)। मैं notice करता हूँ कि किसी subarray का sum दो prefix sums का difference होता है। तो जब मैं running sum के साथ array पर चलता हूँ, मुझे यह जानना है कि पहले के कितने prefixes running minus k के बराबर हैं। मैं prefix sum से count का एक dictionary रखूँगा, जिसमें empty prefix के लिए zero को एक बार seen के रूप में seed करूँगा। हर step एक lookup और एक update है, तो यह O(n) time और O(n) space है। यहाँ मैं sliding window use नहीं कर सकता क्योंकि numbers negative हो सकते हैं, इसलिए window sum monotonic नहीं है।"
:::

## खुद को जाँचें

:::question[Brute force में कौन सा signal बताता है कि hash map मदद करेगा?]
एक nested loop जिसमें inner loop सिर्फ़ कुछ search करता है ("क्या X के बराबर कोई element है?")। Inner loop को set या dict lookup से replace कीजिए, O(n²) से O(n) पर आ जाइए, और बदले में O(n) extra space दीजिए।
:::

:::question["Seen" structure के लिए set कब use करें, और dict कब?]
Set तब, जब सिर्फ़ membership चाहिए ("क्या मैंने इसे देखा है?")। Dict तब, जब जो देखा उसके बारे में extra information चाहिए: उसका index, कितनी बार, या वो आख़िरी बार कहाँ आया।
:::

:::question[Equivalent items को एक pass में कैसे group करते हैं?]
एक canonical key ढूँढिए जो group के हर item के लिए same हो और अलग groups में अलग हो, फिर `defaultdict(list)` लेकर हर item को उसकी key के नीचे append कीजिए। Key hashable होनी चाहिए, इसलिए lists को tuples में convert कीजिए।
:::

:::question[`nums[l..r]` का sum O(1) में कैसे निकालते हैं?]
एक बार O(n) में `prefix = [0] + running totals` precompute कीजिए। फिर `nums[l..r]` inclusive का sum `prefix[r + 1] - prefix[l]` है।
:::

:::question[Sum k वाले subarrays count करने के लिए sliding window की जगह prefix counts का dict क्यों चाहिए?]
Negative numbers के साथ window बढ़ाने पर उसका sum घट भी सकता है, इसलिए shrink कब करना है इसका कोई rule नहीं है। इसकी जगह, हर index पर `running - k` के बराबर वाले पहले के prefixes count कीजिए। Index 0 से शुरू होने वाले subarrays के लिए dict को `{0: 1}` से seed कीजिए।
:::

:::question[Bucket sort O(n log n) को कब हरा सकता है?]
जब sort key एक bounded छोटा integer हो, जैसे frequency (ज़्यादा से ज़्यादा n)। Key से indexed buckets का एक array बनाइए, items उसमें डालिए, और buckets पर order में चलिए: O(n) time और space।
:::

:::question[`1..n` में missing numbers O(1) extra space में कैसे ढूँढ सकते हैं?]
Array को ही उसका hash map बना दीजिए: हर value v के लिए, index `abs(v) - 1` वाले element का sign flip कीजिए। जिन indices की values positive रह जाती हैं, वो missing numbers से match करते हैं। हमेशा `abs()` से पढ़िए, क्योंकि values पहले ही flip हो चुकी हो सकती हैं।
:::
