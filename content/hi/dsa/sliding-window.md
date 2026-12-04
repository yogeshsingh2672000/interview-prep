---
title: Sliding Window
summary: O(n) में "best contiguous subarray या substring" वाले problems solve करें, window को right से बढ़ाकर, left से छोटा करके, और चलते-चलते उसकी state up to date रखकर।
week: 4
order: 3
minutes: 22
tags: [dsa, python, sliding-window, strings, arrays]
source_hash: a191b7a72794
---

Sliding window **contiguous** ranges के लिए एक [two-pointer](pattern:two-pointers) technique है। Window `nums[l..r]` है। आप `r` को एक-एक step आगे बढ़ाते हैं, और `l` को तभी आगे बढ़ाते हैं जब window कोई rule तोड़ दे। हर index window में एक बार आता है और एक बार जाता है, इसलिए सारे `O(n²)` subarrays check करने की जगह पूरा scan `O(n)` में हो जाता है।

::video{id="MK-NZ4hN7rs" title="Sliding Window Technique - Algorithmic Mental Models — Ryan Schachte"}

## इसे कैसे पहचानें

- Answer एक **contiguous** subarray या substring है (subsequence नहीं)।
- सवाल **longest**, **shortest**, **maximum sum**, या ऐसी ranges की **गिनती** पूछता है।
- Window पर कोई **constraint** है: "at most k distinct", "no repeats", "sum ≥ target", "contains all of these characters"।
- Window का **fixed size** k है ("every block of k days")।
- Rule **monotonic** है: अगर कोई window invalid है, तो उसे contain करने वाली हर बड़ी window भी invalid है (या इसका उल्टा)। इसी से shrink करना safe बनता है।

## Core idea

```text
nums:   [2, 3, 1, 2, 4, 3]
              l        r
             [1, 2, 4]          window = nums[l..r], state = sum 7

expand:  r += 1  → add nums[r] to the state
shrink:  while the window breaks the rule: remove nums[l], then l += 1
record:  update the answer whenever the window is in the state you want
```

```mermaid
flowchart LR
  A["Move r right, add nums[r]"] --> B{"Window breaks the rule?"}
  B -- yes --> C["Remove nums[l], move l right"]
  C --> B
  B -- no --> D["Record answer for window l..r"]
  D --> A
```

`l` कभी पीछे नहीं जाता, इसलिए भले ही `for` के अंदर एक `while` है, पूरे run में कुल काम ज़्यादा से ज़्यादा `2n` steps है।

## Window state

State वो सब कुछ है जो window को `O(1)` में judge करने के लिए चाहिए:

| Window के बारे में rule | कौन सी state रखनी है |
|---|---|
| Sum / average | running `window_sum` |
| कोई repeated character नहीं | एक `set`, या last positions का dict |
| ज़्यादा से ज़्यादा k distinct values | एक `Counter`, और `len(counter)` |
| हर required char contain करे | needs का एक `Counter` plus "कितने satisfied हैं" वाला एक integer |
| Window के अंदर max / min | एक monotonic deque (इस lesson के end में देखिए) |

`nums[r]` को add करना और `nums[l]` को remove करना, दोनों को state `O(1)` में update करनी चाहिए।

## Template 1: fixed-size window

```python
def best_fixed_window(nums: list[int], k: int) -> int:
    window_sum = sum(nums[:k])              # the first full window
    best = window_sum
    for r in range(k, len(nums)):
        window_sum += nums[r]               # element entering on the right
        window_sum -= nums[r - k]           # element leaving on the left
        best = max(best, window_sum)
    return best
```

Concrete use: length `k` के किसी भी substring में सबसे ज़्यादा vowels (LeetCode 1456)।

```python
def max_vowels(s: str, k: int) -> int:
    vowels = set("aeiou")
    count = sum(ch in vowels for ch in s[:k])
    best = count
    for r in range(k, len(s)):
        count += s[r] in vowels             # True adds 1, False adds 0
        count -= s[r - k] in vowels
        best = max(best, count)
    return best
```

## Template 2: variable window, longest valid

**जब तक invalid है** shrink कीजिए, फिर record कीजिए। Inner loop के बाद window valid है, इसलिए वो एक candidate है।

```python
def longest_valid(nums: list[int]) -> int:
    l = 0
    best = 0
    for r, x in enumerate(nums):
        add(x)                       # update the state with the new element
        while window_is_invalid():
            remove(nums[l])
            l += 1
        best = max(best, r - l + 1)  # nums[l..r] is valid here
    return best
```

## Template 3: variable window, shortest valid

**जब तक valid है** shrink कीजिए, और loop के अंदर record कीजिए। आपको वो सबसे छोटी window चाहिए जो अब भी rule को satisfy करे।

```python
def shortest_valid(nums: list[int]) -> int:
    l = 0
    best = float("inf")
    for r, x in enumerate(nums):
        add(x)
        while window_is_valid():
            best = min(best, r - l + 1)  # record before shrinking
            remove(nums[l])
            l += 1
    return 0 if best == float("inf") else best
```

Templates 2 और 3 में फ़र्क सिर्फ़ इतना है कि **आप कहाँ record करते हैं** और **`while` क्या test करता है**। ये दो चीज़ें सही कर लीजिए, बाकी सब mechanical है।

## Worked example 1: minimum size subarray sum

> Positive integers `nums` और एक `target`। उस सबसे छोटे contiguous subarray की length return करो जिसका sum कम से कम `target` हो, वरना 0। (LeetCode 209.)

Positive numbers के साथ "shortest" plus "sum ≥ target" का मतलब Template 3 है। State एक running sum है।

```python
def min_subarray_len(target: int, nums: list[int]) -> int:
    l = 0
    window_sum = 0
    best = float("inf")
    for r, x in enumerate(nums):
        window_sum += x
        while window_sum >= target:          # valid → record, then try smaller
            best = min(best, r - l + 1)
            window_sum -= nums[l]
            l += 1
    return 0 if best == float("inf") else best
```

`target = 7`, `nums = [2, 3, 1, 2, 4, 3]` के साथ dry run:

```text
r  x  sum after add  inner loop (record, then shrink)                 best
0  2  2              —                                                inf
1  3  5              —                                                inf
2  1  6              —                                                inf
3  2  8              len 4 (0..3) → drop 2, sum 6, l=1                4
4  4  10             len 4 (1..4) → drop 3, sum 7, l=2
                     len 3 (2..4) → drop 1, sum 6, l=3                3
5  3  9              len 3 (3..5) → drop 2, sum 7, l=4
                     len 2 (4..5) → drop 4, sum 3, l=5                2
answer: 2  ([4, 3])
```

`O(n)` time, `O(1)` space। यह सिर्फ़ इसलिए काम करता है क्योंकि numbers **positive** हैं: add करने से sum हमेशा बढ़ता है और remove करने से हमेशा घटता है।

## Worked example 2: fruit into baskets

> `fruits[i]` tree `i` का type है। आपके पास दो baskets हैं, हर एक में एक type आता है। किसी भी start से left से right चलते हुए, हर tree से एक fruit उठाओ जब तक तीसरा type न मिल जाए। आप ज़्यादा से ज़्यादा कितने fruit उठा सकते हो? (LeetCode 904.)

Story हटा दीजिए: **ज़्यादा से ज़्यादा 2 distinct values वाला longest subarray।** Template 2, state के रूप में एक `Counter` के साथ।

```python
from collections import Counter

def total_fruit(fruits: list[int]) -> int:
    basket: Counter[int] = Counter()
    l = 0
    best = 0
    for r, f in enumerate(fruits):
        basket[f] += 1
        while len(basket) > 2:               # invalid: three types in the window
            left = fruits[l]
            basket[left] -= 1
            if basket[left] == 0:
                del basket[left]             # so len(basket) counts distinct types
            l += 1
        best = max(best, r - l + 1)
    return best
```

`[1, 2, 3, 2, 2]` के साथ dry run:

```text
r  f  basket after add       shrink?                           window   best
0  1  {1:1}                  no                                [1]      1
1  2  {1:1, 2:1}             no                                [1,2]    2
2  3  {1:1, 2:1, 3:1}        3 types → drop 1, del it, l=1     [2,3]    2
3  2  {2:2, 3:1}             no                                [2,3,2]  3
4  2  {2:3, 3:1}             no                                [2,3,2,2] 4
answer: 4
```

## "Exactly K" के लिए "at most K" वाली trick

"**Exactly** k distinct values वाले subarrays count करो" थोड़ा awkward है: जब window में exactly k हों, तो एक element add करने से वो k पर रह सकती है या k+1 पर जा सकती है, और shrink का कोई साफ़ rule नहीं है।

"**At most** k" आसान है: हर `r` के लिए, `r` पर खत्म होने वाला हर subarray जो `[l, r]` में शुरू होता है, valid है, यानी `r - l + 1` subarrays। फिर:

```text
exactly(k) = at_most(k) − at_most(k − 1)
```

```python
from collections import Counter

def subarrays_with_k_distinct(nums: list[int], k: int) -> int:   # LeetCode 992
    def at_most(k: int) -> int:
        count: Counter[int] = Counter()
        l = 0
        total = 0
        for r, x in enumerate(nums):
            count[x] += 1
            while len(count) > k:
                count[nums[l]] -= 1
                if count[nums[l]] == 0:
                    del count[nums[l]]
                l += 1
            total += r - l + 1        # subarrays ending at r: starts l..r
        return total

    return at_most(k) - at_most(k - 1)
```

`subarrays_with_k_distinct([1, 2, 1, 2, 3], 2)` 7 return करता है। यही trick exactly k odd numbers वाले subarrays, या binary array के exactly k sum वाले subarrays भी count करती है।

## जब window काम नहीं करती

Shrink step को monotonicity चाहिए। **Negative numbers** के साथ, एक element add करने से sum घट सकता है, इसलिए "sum ≥ target" से यह rule नहीं मिलता कि shrink कब करना है। इसकी जगह dict के साथ prefix sums use कीजिए (देखिए [Arrays और hashing](pattern:arrays-hashing))।

और अगर सवाल **subsequence** कहता है (elements का adjacent होना ज़रूरी नहीं), तो यह window problem है ही नहीं।

## Window maximum: monotonic deque (concept)

> Size k की हर window का maximum return करो। (LeetCode 239.)

हर window के लिए `max()` दोबारा निकालने का cost `O(n·k)` है। इसकी जगह **indexes** का एक deque रखिए जिनकी values front से back तक **decreasing** हों:

- `x` add करने से पहले, back से हर वो index pop कीजिए जिसकी value `≤ x` है। वो elements पुराने *और* छोटे हैं, इसलिए वो फिर कभी window max नहीं बन सकते।
- अगर front वाला index window से बाहर slide हो गया है, तो उसे front से pop कीजिए।
- Front हमेशा current window का max होता है।

```python
from collections import deque

def max_sliding_window(nums: list[int], k: int) -> list[int]:
    dq: deque[int] = deque()            # indexes; values decreasing front → back
    out = []
    for r, x in enumerate(nums):
        while dq and nums[dq[-1]] <= x:
            dq.pop()                    # smaller and older: never the max again
        dq.append(r)
        if dq[0] <= r - k:
            dq.popleft()                # front index left the window
        if r >= k - 1:
            out.append(nums[dq[0]])
    return out
```

```text
nums = [1, 3, -1, -3, 5, 3], k = 3       (deque shown as values)
r=0  x=1   deque [1]
r=1  x=3   pop 1 → [3]
r=2  x=-1  [3, -1]          window full → max 3
r=3  x=-3  [3, -1, -3]      → max 3
r=4  x=5   pop -3, -1, 3 → [5]            → max 5
r=5  x=3   [5, 3]           → max 5
```

हर index ज़्यादा से ज़्यादा एक बार push और एक बार pop होता है: `O(n)` time, `O(k)` space। "जो फिर कभी काम का नहीं होगा उसे pop कर दो" वाला यही idea monotonic [stack](pattern:stack) को भी चलाता है।

## Complexity

| Variant | Time | Space |
|---|---|---|
| Fixed window | O(n) | O(1) या O(alphabet) |
| Variable window | O(n): `l` और `r` दोनों ज़्यादा से ज़्यादा n बार move करते हैं | state का size |
| At-most से exactly k | O(n): दो passes | O(k) |
| Monotonic deque max | O(n) | O(k) |

## Common variations

- **Counter के साथ fixed window**: window slide होते समय उसके counts को target के counts से compare कीजिए (एक char add, एक char remove)।
- **"Matches" counter**: हर step पर पूरे Counters compare करने की जगह, एक integer रखिए कि अभी कितनी character requirements satisfied हैं।
- **Formula से window validity**: जैसे "window length − उसके सबसे common element का count ≤ k"।
- **Last-seen positions** को dict में store कीजिए ताकि `l` को step-by-step चलाने की जगह सीधे jump कराया जा सके।
- **`l` को jump कराना**: कभी-कभी left pointer step नहीं करता बल्कि सीधे `r` पर छलांग लगाता है, क्योंकि `r` से पहले का कुछ भी फिर कभी काम का नहीं होगा।

:::warning[Common bugs]
- Length में off-by-one: window `l..r` में `r - l + 1` elements होते हैं।
- गलत जगह record करना: longest-valid shrink loop के *बाद* record करता है; shortest-valid उसके *अंदर*।
- Shrink करने के लिए `while` की जगह `if` use करना, जिससे window अब भी invalid रह जाती है।
- Counter में zero counts छोड़ देना, जिससे `len(counter)` distinct values को ज़्यादा गिनता है। जो keys 0 पर पहुँचें, उन्हें delete कीजिए।
- Negatives वाले arrays पर sum window लगाना। इसकी जगह prefix sums use कीजिए।
- Fixed template में पहली window या `k > len(nums)` वाला case भूल जाना।
:::

## आपके plan के problems

सिर्फ़ hints।

- [Best Time to Buy And Sell Stock](problem:best-time-to-buy-and-sell-stock): two pointers, left = buy day, right = sell day। Left pointer move करना कब फ़ायदेमंद है?
- [Longest Substring Without Repeating Characters](problem:longest-substring-without-repeating-characters): Template 2 (longest valid), state के रूप में एक set या last-seen dict के साथ।
- [Longest Repeating Character Replacement](problem:longest-repeating-character-replacement): Counter के साथ Template 2; validity window length और उसके सबसे frequent character पर एक formula है।
- [Permutation In String](problem:permutation-in-string): character counts के साथ fixed-size window।
- [Minimum Window Substring](problem:minimum-window-substring): Template 3 (shortest valid), एक "needs" Counter और एक matches counter के साथ।

:::interview[Variable window को narrate करना]
"मुझे वो सबसे छोटा contiguous subarray चाहिए जिसका sum कम से कम target हो। Brute force हर start और end try करता है, O(n²)। क्योंकि सारे numbers positive हैं, window बढ़ाने से sum सिर्फ़ बढ़ता है और shrink करने से सिर्फ़ घटता है, इसलिए मैं sliding window use कर सकता हूँ। मैं right pointer को आगे बढ़ाते हुए running sum में add करूँगा, और जब तक sum target को meet करे, length record करके left से shrink करूँगा। हर element window में एक बार आता है और एक बार जाता है, तो यह O(n) time और O(1) space है। अगर numbers negative हो सकते, तो यह काम नहीं करता, और मैं prefix sums पर switch कर देता।"
:::

## खुद को जाँचें

:::question[Problem statement के कौन से words sliding window की तरफ़ इशारा करते हैं?]
"Contiguous subarray" या "substring", साथ में longest, shortest, maximum या count, और window पर कोई constraint जैसे at most k distinct, no repeats, या sum at least X। Fixed size k भी एक strong signal है।
:::

:::question[For loop के अंदर while loop होने के बावजूद sliding window O(n) क्यों है?]
Left pointer सिर्फ़ आगे बढ़ता है और कभी right pointer से आगे नहीं जाता। पूरे run में वो कुल मिलाकर ज़्यादा से ज़्यादा n बार move करता है, इसलिए सारे inner loops का combined काम O(n) है, और overall O(n)।
:::

:::question[Longest-valid template में answer कहाँ update करते हैं? और shortest-valid template में?]
Longest valid: जब तक window invalid है shrink कीजिए, फिर loop के बाद `r - l + 1` record कीजिए। Shortest valid: जब तक window valid है, loop के अंदर record कीजिए, फिर छोटी window try करने के लिए shrink कीजिए।
:::

:::question[Array में negative numbers हों, तो "sum at least target" वाली window fail क्यों होती है?]
Shrink rule monotonicity पर depend करता है: add करने से sum घटना नहीं चाहिए और remove करने से बढ़ना नहीं चाहिए। Negatives के साथ यह टूट जाता है, इसलिए आप नहीं बता सकते कि left pointer कब move करना है। इसकी जगह hash map के साथ prefix sums use कीजिए।
:::

:::question[Exactly k distinct values वाले subarrays कैसे count करते हैं?]
`at_most(k) - at_most(k - 1)` compute कीजिए। `at_most` में Counter के साथ एक variable window use कीजिए, जब तक k से ज़्यादा distinct values हों shrink कीजिए, और हर r के लिए `r - l + 1` (r पर खत्म होने वाले valid subarrays की गिनती) add कीजिए।
:::

:::question["Sliding window maximum" के लिए monotonic deque क्या store करता है, और यह O(n) क्यों है?]
ऐसे indexes जिनकी values front से back तक decrease होती हैं। नई value push करने से पहले, back से छोटी-या-बराबर values pop कीजिए (वो फिर कभी max नहीं बन सकतीं); अगर front window से बाहर चला गया है तो उसे pop कीजिए। Front ही max है। हर index ज़्यादा से ज़्यादा एक बार push और एक बार pop होता है, इसलिए यह O(n) है।
:::

:::question[Window के Counter में जिन keys का count 0 हो जाए, उन्हें delete करना क्यों ज़रूरी है?]
क्योंकि `len(counter)` को window में distinct values की गिनती के रूप में use किया जाता है। 0 पर छोड़ी गई key भी गिनी जाती है, इसलिए window invalid दिखेगी जबकि वो है नहीं।
:::
