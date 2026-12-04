---
title: Binary Search
summary: एक template और उसका invariant चुनकर bug-free binary search लिखें, lower और upper bounds के लिए bisect use करें, और जब भी कोई yes/no test monotonic हो तो answer space पर binary search करें।
week: 6
order: 5
minutes: 24
tags: [dsa, python, binary-search, bisect]
source_hash: 199cac577322
---

Binary search हर step पर search space को आधा कर देता है, इसलिए `n = 1,000,000` के लिए लगभग 20 steps लगते हैं। Idea simple है; bugs details में छिपे होते हैं (`<` या `<=`? `mid` या `mid + 1`?)। यह lesson आपको साफ़ invariants वाले कुछ templates देता है, ताकि आप अंदाज़ा लगाना बंद कर दें।

::video{id="GU7DpgHINWQ" title="Binary Search tutorial (C++ and Python) — Errichto Algorithms"}

## इसे कैसे पहचानें

- Input **sorted** है (या rotation के बाद sorted), और आपको कोई position या value चाहिए।
- Problem **O(log n)** माँगता है, या `n` बहुत बड़ा है (10⁹), जिससे `O(n)` भी बहुत slow है।
- "Find the **first / last** position where…", "the **smallest X** such that…", "the **largest X** such that…"
- किसी candidate answer पर एक yes/no test है जो **monotonic** है: एक बार true हुआ तो true ही रहता है (या इसका उल्टा)। "अगर capacity 15 चलती है, तो capacity 16 भी चलेगी।"
- एक matrix जिसकी rows sorted हैं और आपस में जुड़कर एक sorted sequence बनाती हैं।

## Core idea: एक invariant और सिकुड़ती range

Binary search एक range `[lo, hi]` रखता है जिसमें answer का होना **ज़रूरी** है। हर step `mid` को देखता है, साबित करता है कि एक half में answer नहीं हो सकता, और उस half को फेंक देता है।

```text
target = 23
index:  0  1  2  3   4   5   6   7   8
nums:  [2, 5, 8, 12, 16, 23, 38, 56, 72]

step  lo  hi  mid  nums[mid]  decision
1     0   8   4    16         16 < 23 → discard 0..4, lo = 5
2     5   8   6    38         38 > 23 → discard 6..8, hi = 5
3     5   5   5    23         found at index 5
```

Bugs तब आते हैं जब आप साफ़ नहीं होते कि **`[lo, hi]` का मतलब क्या है**। एक मतलब चुनिए और हर update को उसे बनाए रखने दीजिए।

## Template 1: exact value ढूँढना

Range `[lo, hi]` **inclusive** है: इसके अंदर की हर चीज़ अब भी एक candidate है।

```python
def binary_search(nums: list[int], target: int) -> int:
    lo, hi = 0, len(nums) - 1            # inclusive: candidates are lo..hi
    while lo <= hi:                      # range non-empty while lo <= hi
        mid = (lo + hi) // 2
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            lo = mid + 1                 # mid ruled out: skip past it
        else:
            hi = mid - 1
    return -1
```

क्योंकि `mid` check हो चुका है, दोनों updates उसे **exclude** करते हैं (`mid ± 1`)। यही guarantee करता है कि loop खत्म होगा।

## Template 2: पहला index जहाँ condition true हो जाए

यह ज़्यादा powerful template है। Range `[lo, hi)` **half-open** है, और answer कहीं `lo..hi` में है (जहाँ `hi` का मतलब है "कोई नहीं")।

**Lower bound**: पहला index `i` जिसमें `nums[i] >= target` हो।

```python
def lower_bound(nums: list[int], target: int) -> int:
    lo, hi = 0, len(nums)                # the answer could be len(nums): "not found"
    while lo < hi:                       # stop when lo == hi: one candidate left
        mid = (lo + hi) // 2
        if nums[mid] < target:
            lo = mid + 1                 # mid is too small: answer is to its right
        else:
            hi = mid                     # mid might BE the answer: keep it
    return lo
```

**Upper bound**: पहला index जिसमें `nums[i] > target` हो। सिर्फ़ एक character बदलिए: `nums[mid] <= target`।

```text
nums = [1, 3, 3, 3, 7], target = 3
lower_bound → 1   (first 3)
upper_bound → 4   (just past the last 3)
count of 3s = upper − lower = 3
```

Python ये दोनों `bisect` के रूप में देता है:

```python
from bisect import bisect_left, bisect_right

bisect_left([1, 3, 3, 3, 7], 3)     # 1  (lower bound)
bisect_right([1, 3, 3, 3, 7], 3)    # 4  (upper bound)
bisect_left([1, 3, 3, 3, 7], 4)     # 4  (where 4 would be inserted)
```

Python 3.10+ में (जो LeetCode का version है), `bisect` `key=` भी लेता है, जैसे पहले field से sorted list पर `bisect_right(pairs, t, key=lambda p: p[0])`।

## Off-by-one checklist

| Decision | Template 1 (exact) | Template 2 (first true) |
|---|---|---|
| Initial `hi` | `len(nums) - 1` | `len(nums)` (या सबसे बड़ा possible answer) |
| Loop condition | `lo <= hi` | `lo < hi` |
| जब mid "बहुत छोटा" हो | `lo = mid + 1` | `lo = mid + 1` |
| जब mid "काफ़ी बड़ा" हो | `hi = mid - 1` | `hi = mid` (mid ख़ुद answer हो सकता है) |
| Result | loop के अंदर `mid`, या -1 | loop के बाद `lo` (`hi` के बराबर) |

:::warning[Infinite-loop का जाल]
`mid = (lo + hi) // 2` के साथ `mid` **नीचे** round होता है, इसलिए जब `hi = lo + 1` हो, तो `lo = mid` करने से `lo` बदलता ही नहीं। Loop कभी खत्म नहीं होता। ऊपर वाले templates हमेशा `lo = mid + 1` use करके इससे बचते हैं। अगर कभी आपको `lo = mid` चाहिए, तो ऊपर round कीजिए: `mid = (lo + hi + 1) // 2`।
:::

Python integers overflow नहीं होते, इसलिए `(lo + hi) // 2` safe है। Java या C++ में आप `lo + (hi - lo) // 2` लिखते; पूछा जाए तो बताइए कि आपको पता है ऐसा क्यों।

## Worked example 1: first और last position

> एक sorted array और एक target। Target की `[first, last]` positions return करो, या `[-1, -1]`, O(log n) में। (LeetCode 34.)

दो bound searches सीधे इसका जवाब दे देते हैं:

```python
from bisect import bisect_left, bisect_right

def search_range(nums: list[int], target: int) -> list[int]:
    first = bisect_left(nums, target)
    if first == len(nums) or nums[first] != target:
        return [-1, -1]                       # target isn't present
    last = bisect_right(nums, target) - 1
    return [first, last]
```

`lower_bound([5, 7, 7, 8, 8, 10], 8)` का dry run:

```text
lo  hi  mid  nums[mid]  8 > nums[mid]?   update
0   6   3    8          no               hi = 3
0   3   1    7          yes              lo = 2
2   3   2    7          yes              lo = 3
3   3   stop → first = 3
```

Upper bound 5 return करता है, तो `last = 4`। Answer `[3, 4]`। `lower_bound` हाथ से लिखने के लिए तैयार रहिए: interviewer अक्सर `bisect` use न करने को कहते हैं।

## Template 3: answer पर binary search

कभी-कभी आप array को search कर ही नहीं रहे होते। आप **possible answers की एक range** search कर रहे होते हैं, और आपके पास एक test `ok(x)` होता है जो monotonic है:

```text
x:      1      2      3      4      5      6      7
ok(x):  False  False  False  True   True   True   True
                             ^ want the first True
```

```python
def first_true(lo: int, hi: int, ok) -> int:
    """Smallest x in [lo, hi] with ok(x) True. Assumes ok(hi) is True."""
    while lo < hi:
        mid = (lo + hi) // 2
        if ok(mid):
            hi = mid          # mid works; maybe something smaller works too
        else:
            lo = mid + 1      # mid fails, so everything below it fails too
    return lo
```

यह Template 2 ही है, जिसमें `nums[mid] >= target` की जगह कोई भी monotonic `ok(mid)` आ गया है। Recipe:

1. **सबसे छोटा** और **सबसे बड़ा** sensible answer क्या है? वही `lo` और `hi` हैं।
2. क्या मैं `ok(x)` ("क्या answer x काफ़ी अच्छा है?") लगभग `O(n)` में लिख सकता हूँ?
3. क्या `ok` monotonic है? अगर हाँ: कुल `O(n · log(hi − lo))`।

"**Largest** x such that…" के लिए इसे पलट दीजिए: पहला x ढूँढिए जहाँ condition **fail** होती है, फिर 1 घटा दीजिए।

## Worked example 2: capacity to ship packages

> `weights` वाले packages को `days` दिनों के अंदर **order में** ship करना है। हर दिन ship अपनी capacity तक लगातार packages ले जाता है। Minimum capacity return करो। (LeetCode 1011.)

**Monotonic test:** अगर capacity `c` से सब कुछ समय पर ship हो जाता है, तो कोई भी बड़ी capacity भी कर देगी। तो पहला `c` ढूँढिए जहाँ `can_ship(c)` true है।

**Bounds:** capacity कम से कम `max(weights)` होनी चाहिए (सबसे भारी package fit होना चाहिए) और कभी `sum(weights)` से ज़्यादा की ज़रूरत नहीं (सब कुछ एक दिन में)।

```python
def ship_within_days(weights: list[int], days: int) -> int:
    def can_ship(capacity: int) -> bool:          # greedy check, O(n)
        needed, load = 1, 0
        for w in weights:
            if load + w > capacity:               # doesn't fit: start a new day
                needed += 1
                load = 0
            load += w
        return needed <= days

    lo, hi = max(weights), sum(weights)
    while lo < hi:
        mid = (lo + hi) // 2
        if can_ship(mid):
            hi = mid
        else:
            lo = mid + 1
    return lo
```

`weights = [3, 2, 2, 4, 1, 4]`, `days = 3` के साथ dry run (तो `lo = 4`, `hi = 16`):

```text
lo  hi  mid  daily loads with capacity mid     days  ok?   update
4   16  10   [3,2,2] [4,1,4]                   2     yes   hi = 10
4   10  7    [3,2,2] [4,1] [4]                 3     yes   hi = 7
4   7   5    [3,2] [2] [4,1] [4]               4     no    lo = 6
6   7   6    [3,2] [2,4] [1,4]                 3     yes   hi = 6
6   6   stop → 6
```

Complexity: `O(n · log(sum − max))` time, `O(1)` space। यही shape "minimum speed", "minimum largest split sum", "smallest divisor such that…" को solve करता है।

## Rotated sorted arrays (concept)

किसी pivot पर rotate किया गया sorted array दो sorted runs होता है:

```text
sorted:   [1, 2, 3, 4, 5, 6, 7]
rotated:  [5, 6, 7, 1, 2, 3, 4]
           └─ run A ┘ └─ run B ─┘   every value in A > every value in B
```

Key fact: **कोई भी `mid` चुनिए, `[lo..mid]` और `[mid..hi]` में से कम से कम एक पूरी तरह sorted होगा।** `nums[mid]` को किसी endpoint (`nums[lo]` या `nums[hi]`) से compare करके आप बता सकते हैं कि कौन सा। Sorted half में एक simple range check बता देता है कि जो आप ढूँढ रहे हैं वो वहाँ हो सकता है या नहीं; अगर नहीं, तो वो दूसरे half में है। इससे halving बनी रहती है, इसलिए यह अब भी `O(log n)` है।

दोनों runs को दो ऊपर जाती line segments की तरह draw कीजिए और `mid` को बारी-बारी हर एक पर रखिए। यह picture branches रटने से कहीं ज़्यादा काम की है।

## 2-D matrix को 1-D array की तरह

अगर हर row sorted है और हर row की पहली value पिछली row की आख़िरी value से बड़ी है, तो matrix असल में rows पर लपेटी हुई **एक sorted list** है। एक flat index `i` को cell पर map कीजिए:

```python
rows, cols = len(matrix), len(matrix[0])
r, c = divmod(i, cols)        # r = i // cols, c = i % cols; i runs 0 .. rows*cols - 1
value = matrix[r][c]
```

```text
3 × 4 matrix, flat index i → (row, col)
i:  0     1     2     3     4     5     6     7     8     9     10    11
   (0,0) (0,1) (0,2) (0,3) (1,0) (1,1) (1,2) (1,3) (2,0) (2,1) (2,2) (2,3)
```

फिर कोई भी 1-D template `0 .. rows*cols - 1` पर बिना flat copy बनाए काम करता है। Cost: `O(log(rows · cols))`।

## Complexity

| Use | Time | Space |
|---|---|---|
| Exact / lower / upper bound | O(log n) | O(1) iterative |
| Answer पर | O(`ok` का cost) × O(log range) | जितना `ok` को चाहिए |
| Recursive version | O(log n) | O(log n) call stack |

## Common variations

- **किसी value का count** = `bisect_right − bisect_left`।
- **Insert position** = lower bound।
- **Closest value**: lower bound, फिर `i` और `i − 1` वाले elements compare कीजिए।
- **Timestamps की list में search**: हर key के लिए time order में एक list रखिए और "t पर या उससे पहले का latest" के लिए `bisect_right(…) − 1` use कीजिए।
- **Peak finding**: `nums[mid]` को `nums[mid + 1]` से compare कीजिए और ऊँची side की तरफ़ जाइए; array का sorted होना ज़रूरी नहीं।
- **Real-valued answers** (जैसे 6 decimals तक square roots): loop को fixed बार चलाइए, जैसे 100 बार, `lo = mid` / `hi = mid` के साथ।
- दो sorted arrays के **partition पर binary search**, सबसे मुश्किल classic variant।

:::warning[Common bugs]
- Templates mix करना: `while lo < hi` के साथ `hi = mid - 1`, या `while lo <= hi` के साथ `hi = mid`। एक template चुनिए और उसके सारे हिस्से साथ रखिए।
- Lower-bound search में `hi = len(nums) - 1`, जिससे "end पर insert करो" कभी return ही नहीं हो सकता।
- Rounded-down `mid` के साथ `lo = mid`: एक infinite loop।
- Answer search के लिए गलत bounds: बहुत छोटा `lo` शायद नुकसान न करे, पर ऐसा `hi` जिसके लिए `ok(hi)` false है, गलत answer return करेगा।
- `bisect_left` के बाद पहले `first < len(nums)` check किए बिना `nums[first]` पढ़ना।
- Non-monotonic `ok`: अगर "works" वापस "fails" में पलट सकता है, तो binary search चुपचाप garbage return करता है।
:::

## आपके plan के problems

सिर्फ़ hints।

- [Binary Search](problem:binary-search): Template 1, memory से लिखा हुआ।
- [Search a 2D Matrix](problem:search-a-2d-matrix): flat index mapping, फिर Template 1।
- [Koko Eating Bananas](problem:koko-eating-bananas): answer पर binary search। सबसे छोटी और सबसे बड़ी possible speeds क्या हैं, और `ok` क्या है?
- [Find Minimum In Rotated Sorted Array](problem:find-minimum-in-rotated-sorted-array): दो sorted runs। `nums[mid]` को `nums[hi]` से compare करने पर पता चलता है कि `mid` किस run में है।
- [Search In Rotated Sorted Array](problem:search-in-rotated-sorted-array): sorted half पहचानिए, फिर check कीजिए कि target उसके अंदर fit होता है या नहीं।
- [Time Based Key Value Store](problem:time-based-key-value-store): हर key की list timestamp order में रखी गई; "t पर या उससे पहले का latest" एक upper-bound search minus one है।
- [Median of Two Sorted Arrays](problem:median-of-two-sorted-arrays) (stretch): छोटे array को कहाँ partition करना है, उस पर binary search।

:::interview[Answer पर binary search को narrate करना]
"Array को search करने की जगह, मैं possible capacities पर search करूँगा। सबसे छोटी sensible capacity सबसे भारी package है और सबसे बड़ी total weight है। अगर कोई capacity चलती है, तो हर बड़ी capacity भी चलेगी, इसलिए 'can ship' test monotonic है और मैं पहली capacity के लिए binary search कर सकता हूँ जहाँ यह true हो। Test एक greedy O(n) pass है जो जब भी अगला package fit न हो, नया दिन शुरू कर देता है। कुल मिलाकर यह O(n log(sum of weights)) time और O(1) extra space है। मैं lo < hi वाला template use करूँगा, test pass होने पर hi = mid के साथ, ताकि lo सबसे छोटी valid capacity पर खत्म हो।"
:::

## खुद को जाँचें

:::question[Problem के कौन से signals binary search की तरफ़ इशारा करते हैं?]
Sorted (या rotated sorted) input, ज़रूरी O(log n), बहुत बड़ा n या value range, "first or last position" या "minimum X such that" जैसे phrases, और किसी candidate answer पर कोई भी yes/no test जो monotonic हो।
:::

:::question[Lower-bound template में `hi` को `len(nums)` से initialise क्यों करते हैं और `hi = mid` से update क्यों?]
Answer `len(nums)` भी हो सकता है ("सब कुछ target से छोटा है, end पर insert करो"), इसलिए इसका range के अंदर होना ज़रूरी है। `hi = mid` mid को candidate बनाए रखता है क्योंकि `nums[mid] >= target` का मतलब है कि mid ही ऐसा पहला index हो सकता है।
:::

:::question[Binary search में infinite loop किस वजह से होता है, और इससे कैसे बचते हैं?]
`lo = mid` use करना, जबकि `mid = (lo + hi) // 2` नीचे round होता है: जब `hi = lo + 1` हो, तो mid, lo के बराबर होता है और कुछ नहीं बदलता। हमेशा `lo = mid + 1` से move कीजिए, या अगर सच में `lo = mid` चाहिए तो mid को `(lo + hi + 1) // 2` से ऊपर round कीजिए।
:::

:::question[`[1, 3, 3, 3, 7]` और target 3 के लिए `bisect_left` और `bisect_right` क्या return करते हैं?]
`bisect_left` 1 return करता है (पहला 3) और `bisect_right` 4 return करता है (आख़िरी 3 के ठीक बाद)। इनका difference, 3, 3s का count है।
:::

:::question[Answer space पर binary search करने के लिए कौन सी दो चीज़ें सच होनी चाहिए?]
आपको ऐसे bounds `lo` और `hi` चाहिए जिनमें answer का होना guaranteed हो, और एक monotonic test `ok(x)`: किसी x के लिए एक बार true होने पर वो हर बड़े x के लिए true रहे (या इसका उल्टा)। तब cost test के cost गुणा range का log है।
:::

:::question[Sorted 2-D matrix को 1-D sorted array की तरह कैसे treat करते हैं?]
Flat indexes `0 .. rows*cols - 1` पर search कीजिए और हर एक को `r, c = divmod(i, cols)` से एक cell पर map कीजिए। यह तब काम करता है जब हर row sorted हो और हर row पिछली row की आख़िरी value से ऊपर शुरू हो।
:::

:::question[Rotated sorted array में कौन सा fact binary search को O(log n) बनाए रखता है?]
किसी भी mid के लिए, halves `lo..mid` और `mid..hi` में से कम से कम एक पूरी तरह sorted होता है, और `nums[mid]` को किसी endpoint से compare करने पर पता चलता है कि कौन सा। Sorted half पर एक range check बताता है कि उसे रखना है या discard करना है।
:::

:::question[Ship-packages solution की time complexity क्या है, और क्यों?]
O(n · log(sum − max))। Binary search capacity range पर लगभग log(sum − max) iterations चलता है, और हर iteration weights पर एक O(n) greedy check call करता है।
:::
