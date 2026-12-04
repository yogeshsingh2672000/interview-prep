---
title: Two Pointers
summary: Array या string पर दो indexes के साथ चलें, या तो दोनों ends से अंदर की तरफ़ या एक ही direction में, ताकि O(n²) pair checks की जगह एक O(n) pass से काम हो जाए।
week: 2
order: 2
minutes: 20
tags: [dsa, python, two-pointers, arrays, strings]
source_hash: 6ea568906ba9
---

Two pointers का मतलब है एक ही sequence में **दो indexes** रखना और उन्हें एक rule के हिसाब से move करना, ताकि हर step कुछ possibilities को हमेशा के लिए **rule out** कर दे। सही से किया जाए, तो एक pass हर element को ज़्यादा से ज़्यादा constant बार touch करता है: `O(n)` time और आमतौर पर `O(1)` extra space।

::video{id="On03HWe2tZM" title="Visual introduction Two Pointer Algorithm — Josh's DevBox"}

## इसे कैसे पहचानें

- Input **sorted** है, या उसे sort करने से कुछ नहीं बिगड़ता।
- आप एक **pair** (या triplet) ढूँढ रहे हैं जो किसी condition को पूरा करे: एक sum, एक difference, एक product।
- Problem चीज़ों को **दोनों ends से** compare करता है: palindromes, reversing, "the widest", "the outermost"।
- आपको array को `O(1)` extra space के साथ **in place** modify करना है: remove, compact, partition।
- आपका brute force है "हर `i` के लिए, हर `j > i` के लिए", और कोई ordering है जो बताती है कि कौन सा pointer move करना है।

## दो shapes

```text
Opposite direction (converging)          Same direction (read / write)

 lo →                     ← hi            write   read →
 [1, 2, 4, 6, 8, 9, 11, 15]              [1, 1, 2, 3, 3, 4]
                                          ^w ^r
 Stop when lo meets hi.                   read scans everything;
                                          write marks where the next kept item goes.
```

एक तीसरा shape, **fast और slow** (एक pointer दोगुनी speed से चलता है), ज़्यादातर linked lists में मिलता है; देखिए [Linked list](pattern:linked-list)।

## Core idea: हर move कुछ rule out करता है

एक sorted array लीजिए और उसके दोनों ends पर दो pointers। `nums[lo] + nums[hi]` देखिए:

- **बहुत छोटा?** `nums[lo]` को बचे हुए *सबसे बड़े* value के साथ जोड़ने पर भी sum छोटा है, तो `nums[lo]` किसी भी answer में नहीं हो सकता। `lo` को right move कीजिए।
- **बहुत बड़ा?** `nums[hi]` को बचे हुए *सबसे छोटे* value के साथ जोड़ने पर भी sum बड़ा है, तो `nums[hi]` बाहर है। `hi` को left move कीजिए।

```mermaid
flowchart TD
  A["Compare nums[lo] and nums[hi]"] --> B{"Which end can no longer be part of an answer?"}
  B -- "lo is hopeless" --> C["lo += 1"]
  B -- "hi is hopeless" --> D["hi -= 1"]
  C --> E{"Pointers still apart?"}
  D --> E
  E -- yes --> A
  E -- no --> F["Done: O(n) steps"]
```

हर step एक element को हमेशा के लिए discard करता है, इसलिए ज़्यादा से ज़्यादा `n` steps होते हैं। पूरी trick बस यही है: **वो rule ढूँढो जो साबित करे कि एक end बेकार है।**

## Template 1: opposite direction

```python
def converge(nums: list[int]) -> None:
    lo, hi = 0, len(nums) - 1
    while lo < hi:                      # stop when they meet
        # 1. use nums[lo], nums[hi]: record or return an answer
        # 2. move the pointer that can no longer help
        if should_move_lo(nums[lo], nums[hi]):
            lo += 1
        else:
            hi -= 1
```

`should_move_lo` वो हिस्सा है जो आप हर problem के लिए design करते हैं। हर iteration में कम से कम एक pointer move होना चाहिए, वरना loop कभी खत्म नहीं होगा।

## Template 2: same direction (read / write)

```python
def compact(nums: list[int]) -> int:
    write = 0
    for read in range(len(nums)):
        if keep(nums[read]):            # decide using what's already written
            nums[write] = nums[read]
            write += 1
    return write                        # nums[:write] is the result
```

`read` हर element को एक बार visit करता है; `write` तभी आगे बढ़ता है जब कुछ keep होता है। `write` से पहले की हर चीज़ finished output है।

## Worked example 1: squares of a sorted array

> एक sorted array दिया है (इसमें negatives हो सकते हैं), squares return करो, वो भी sorted। (LeetCode 977.)

**Brute force:** सबको square करो और sort करो: `O(n log n)`।

**Insight:** सबसे बड़ा square हमेशा **दोनों ends में से किसी एक** पर होता है (एक बड़ा negative या एक बड़ा positive)। तो output को पीछे से भरो, हर बार बड़ा वाला end लेकर।

```python
def sorted_squares(nums: list[int]) -> list[int]:
    n = len(nums)
    out = [0] * n
    lo, hi = 0, n - 1
    for write in range(n - 1, -1, -1):        # fill largest first
        if abs(nums[lo]) > abs(nums[hi]):
            out[write] = nums[lo] ** 2
            lo += 1
        else:
            out[write] = nums[hi] ** 2
            hi -= 1
    return out
```

`[-4, -1, 0, 3, 10]` के साथ dry run:

```text
write  lo  hi  |nums[lo]|  |nums[hi]|  take       out
4      0   4   4           10          10² = 100  [_, _, _, _, 100]
3      0   3   4           3           4² = 16    [_, _, _, 16, 100]
2      1   3   1           3           3² = 9     [_, _, 9, 16, 100]
1      1   2   1           0           1² = 1     [_, 1, 9, 16, 100]
0      2   2   0           0           0² = 0     [0, 1, 9, 16, 100]
```

`O(n)` time, output के अलावा `O(1)` extra space।

## Worked example 2: target से कम sum वाले pairs count करना

> ऐसे pairs `i < j` count करो जिनमें `nums[i] + nums[j] < target` हो। (LeetCode 2824.)

Pairs को original positions से कोई मतलब नहीं, इसलिए **पहले sort करना safe है**। फिर:

- अगर `nums[lo] + nums[hi] < target`, तो `nums[lo]` `lo` और `hi` के बीच के **हर** index के साथ भी चलेगा (वो values `nums[hi]` से छोटी हैं)। उन सबको एक साथ count करो, फिर `lo` move करो।
- वरना `nums[hi]` सबसे छोटे partner के साथ भी बहुत बड़ा है, तो `hi` move करो।

```python
def count_pairs_below(nums: list[int], target: int) -> int:
    nums = sorted(nums)
    lo, hi = 0, len(nums) - 1
    count = 0
    while lo < hi:
        if nums[lo] + nums[hi] < target:
            count += hi - lo        # lo pairs with every index in (lo, hi]
            lo += 1
        else:
            hi -= 1
    return count
```

`nums = [-1, 1, 2, 3, 1]`, `target = 2` के साथ dry run; sorted होकर यह `[-1, 1, 1, 2, 3]` है:

```text
lo  hi  nums[lo]+nums[hi]   action
0   4   -1 + 3 = 2          not < 2 → hi = 3
0   3   -1 + 2 = 1          < 2 → count += 3 (pairs with idx 1, 2, 3) → 3, lo = 1
1   3    1 + 2 = 3          not < 2 → hi = 2
1   2    1 + 1 = 2          not < 2 → hi = 1
stop (lo == hi)             answer 3
```

Sort के लिए `O(n log n)` plus scan के लिए `O(n)`। `hi - lo` से एक पूरा batch count करना ही `O(n²)` brute force को हराता है।

## Worked example 3: in place duplicates हटाना

> एक sorted array है; हर value की एक copy आगे रखो, in place, और return करो कि कितनी हैं। (LeetCode 26.)

```python
def remove_duplicates(nums: list[int]) -> int:
    if not nums:
        return 0
    write = 1                                 # nums[:write] is unique so far
    for read in range(1, len(nums)):
        if nums[read] != nums[write - 1]:     # new value → keep it
            nums[write] = nums[read]
            write += 1
    return write
```

```text
nums = [1, 1, 2, 3, 3]
read=1: 1 == nums[0]=1  skip                     [1, 1, 2, 3, 3] write=1
read=2: 2 != 1          nums[1]=2, write=2       [1, 2, 2, 3, 3]
read=3: 3 != 2          nums[2]=3, write=3       [1, 2, 3, 3, 3]
read=4: 3 == 3          skip
return 3 → nums[:3] = [1, 2, 3]
```

यही template "सारे zeroes को end में move करो" भी कर देता है, अगर आप overwrite की जगह **swap** करें, जिससे non-zero elements का order बना रहता है।

## Duplicates के बिना pairs और triplets

जब input में repeated values हों और सवाल **unique** pairs माँगे, तो पहले sort कीजिए, फिर match record करने के बाद equal neighbours को skip कीजिए:

```python
def unique_pairs_with_sum(nums: list[int], target: int) -> list[tuple[int, int]]:
    nums = sorted(nums)
    lo, hi = 0, len(nums) - 1
    pairs = []
    while lo < hi:
        s = nums[lo] + nums[hi]
        if s < target:
            lo += 1
        elif s > target:
            hi -= 1
        else:
            pairs.append((nums[lo], nums[hi]))
            lo += 1
            while lo < hi and nums[lo] == nums[lo - 1]:
                lo += 1                       # skip copies of the value just used
            hi -= 1
    return pairs
```

`unique_pairs_with_sum([2, 1, 3, 2, 2, 1, 3], 4)` बिना किसी repeat के `[(1, 3), (2, 2)]` return करता है।

**Triplets** pairs में बदल जाते हैं: एक outer loop से एक element fix करो, फिर उसके right वाले हिस्से पर pair search चलाओ। Outer element को भी skip करो जब वो पिछले वाले के बराबर हो। कुल cost `O(n²)` है, जो `O(n³)` brute force को हराता है।

## Palindrome checks

```python
def is_palindrome(s: str, lo: int, hi: int) -> bool:
    while lo < hi:
        if s[lo] != s[hi]:
            return False
        lo += 1
        hi -= 1
    return True
```

`s == s[::-1]` भी `O(n)` है, पर यह एक reversed copy allocate करता है। Pointer version `O(1)` space use करता है और variations के हिसाब से ढल जाता है। Example: **क्या ज़्यादा से ज़्यादा एक character delete करके string palindrome बन सकती है?** (LeetCode 680.)

```python
def valid_palindrome_one_delete(s: str) -> bool:
    lo, hi = 0, len(s) - 1
    while lo < hi:
        if s[lo] != s[hi]:
            # one mismatch allowed: skip the left char or skip the right char
            return is_palindrome(s, lo + 1, hi) or is_palindrome(s, lo, hi - 1)
        lo += 1
        hi -= 1
    return True
```

`"abca"`: `a == a`, फिर `b != c`। `b` को skip करके देखो (`"c"`, एक palindrome)। Answer `True`।

## पहले sort करना कब ठीक है?

Sorting से opposite-direction pointers खुल जाते हैं, पर तीन चीज़ें check कीजिए:

1. **क्या आपको original indexes चाहिए?** Sorting उन्हें बिगाड़ देता है। अगर positions return करनी हैं, तो `(value, index)` pairs sort कीजिए।
2. **क्या `O(n log n)` target के अंदर है?** `n ≤ 10^5` के लिए, हाँ।
3. **क्या answer में order मायने रखता है?** "Contiguous subarray" वाले problems sort करने से टूट जाते हैं। वो आमतौर पर [sliding window](pattern:sliding-window) या prefix sums होते हैं।

`list.sort()` in place sort करता है; `sorted()` एक नई list return करता है। Python का sort (Timsort) `O(n)` extra memory use कर सकता है, इसलिए पूछा जाए तो बोलिए "O(n log n) time, sort के लिए O(n) space"।

## Complexity

| Shape | Time | Extra space |
|---|---|---|
| Sorted input पर converging | O(n) | O(1) |
| Sort + converge | O(n log n) | sort के लिए O(1) से O(n) |
| Read / write compaction | O(n) | O(1) |
| Triplets (एक fix + pair search) | O(n²) | O(1) |

## Common variations

- **पीछे से भरना** जब सबसे बड़े items ends पर हों (sorted arrays को in place merge करना, squares)।
- **Greedy pointer moves:** "वो side move करो जो answer को limit कर रही है", widest या largest-area वाले सवालों में use होता है।
- जो characters गिने नहीं जाते (spaces, punctuation) उन्हें compare करने से पहले एक inner `while` से **skip करना**।
- **Three-way partition** (Dutch national flag): `lo`, `mid` और `hi` pointers एक pass में 0s, 1s और 2s को sort कर देते हैं।
- **दो arrays, हर एक पर एक pointer:** merging, intersections, "क्या `s`, `t` का subsequence है"।

:::warning[Common bugs]
- `while lo <= hi` जब दोनों pointers को **अलग** elements होना है (pairs): `lo < hi` use कीजिए।
- ऐसी branch जो कोई pointer move नहीं करती, जिससे loop हमेशा चलता रहता है।
- Dedupe skipping गलत जगह पर: match record करने के *बाद* skip कीजिए, और `lo < hi` से guard कीजिए ताकि आप `hi` से आगे न निकल जाएँ।
- तब sort करना जब problem को original indexes या contiguous order चाहिए।
- Bounds checks के बिना inner skip loops, जैसे `while not s[lo].isalnum(): lo += 1` end से बाहर भाग सकता है। हमेशा `lo < hi` जोड़िए।
:::

## आपके plan के problems

सिर्फ़ hints।

- [Valid Palindrome](problem:valid-palindrome): converging pointers, साथ में उन characters को skip करना जो गिने नहीं जाते।
- [Two Sum II Input Array Is Sorted](problem:two-sum-ii-input-array-is-sorted): converging pointers। जब sum बहुत छोटा हो, तो कौन सा end hopeless है?
- [3Sum](problem:3sum): sort करो, एक fix करो, बाकी पर pair search, plus दोनों levels पर dedupe।
- [Container With Most Water](problem:container-with-most-water): greedy rule के साथ converging pointers। कौन सी side area को limit करती है?
- [Trapping Rain Water](problem:trapping-rain-water): converging pointers जो हर side से देखी गई सबसे अच्छी wall track करते हैं। किस side का water level पहले से तय है?

:::interview[Converging-pointer solution को narrate करना]
"Brute force सारे pairs check करता है, O(n²)। Output में order मायने नहीं रखता, इसलिए मैं पहले O(n log n) में sort कर सकता हूँ। Array sorted होने के बाद, मैं हर end पर एक pointer रखूँगा। अगर current pair का sum target से कम है, तो left element pointers के बीच के हर element के साथ चलेगा, इसलिए मैं उन सबको एक साथ count करके left को आगे बढ़ा सकता हूँ। वरना right element सबसे छोटे partner के साथ भी बहुत बड़ा है, इसलिए मैं उसे drop कर देता हूँ। हर step एक element discard करता है, इसलिए scan O(n) है, और total O(n log n) time और sort के अलावा O(1) extra space है।"
:::

## खुद को जाँचें

:::question[Problem के कौन से features two pointers की तरफ़ इशारा करते हैं?]
Sorted input (या sorting allowed हो), किसी condition को पूरा करने वाले pair या triplet की search, दोनों ends से comparisons (palindromes), या O(1) extra space के साथ in-place modification। साथ ही सारे pairs पर brute force, जहाँ कोई ordering बताती हो कि कौन सी side discard करनी है।
:::

:::question[Converging-pointer scan O(n) क्यों है?]
हर iteration `lo` को right या `hi` को left move करके कम से कम एक element को हमेशा के लिए discard करता है, और मिलने पर दोनों रुक जाते हैं। तो ज़्यादा से ज़्यादा n iterations होते हैं, हर एक O(1)।
:::

:::question[Sorted array पर, जब `nums[lo] + nums[hi]` बहुत छोटा हो, तो `lo` move करना safe क्यों है?]
`nums[hi]` अभी game में बची सबसे बड़ी value है। अगर उस partner के साथ भी sum बहुत छोटा है, तो `nums[lo]` किसी के भी साथ target तक नहीं पहुँच सकता, इसलिए उसे discard किया जा सकता है।
:::

:::question[Read/write compaction template memory से लिखिए।]
`write = 0`; `for read in range(len(nums)):` अगर element keep करना है, तो `nums[write] = nums[read]` और `write += 1` कीजिए। `write` return कीजिए; `nums[:write]` result है। जब discard होने वाले items भी रखने हों (जैसे zeroes को end में move करना), तो overwrite की जगह swap कीजिए।
:::

:::question[Input में repeated values हों, तो duplicate pairs से कैसे बचते हैं?]
पहले sort कीजिए। Match record करने के बाद, `lo` (और `hi`) को अभी use हुए element के बराबर वाले हर element से आगे बढ़ाइए, `lo < hi` से guard करके। Triplets के लिए, fixed outer element को भी skip कीजिए जब वो पिछले वाले के बराबर हो।
:::

:::question[Two pointers use करने से पहले sort कब NOT करना चाहिए?]
जब आपको original indexes return करने हों (जब तक आप value-index pairs sort न करें), जब problem contiguous subarrays या substrings के बारे में हो (sorting adjacency खत्म कर देता है), या जब O(n log n) target complexity से ऊपर हो।
:::

:::question[Two pointers से दिए गए sum वाले सारे triplets ढूँढने की complexity क्या है?]
O(n²) time: एक O(n log n) sort, फिर n fixed elements में से हर एक के लिए एक O(n) converging scan। Sort और output के अलावा extra space O(1) है।
:::
