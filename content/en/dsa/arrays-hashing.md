---
title: Arrays and Hashing
summary: Use dicts and sets to turn repeated searching into O(1) lookups, and recognise the counting, grouping, prefix-sum, bucket and in-place patterns on sight.
week: 1
order: 1
minutes: 22
tags: [dsa, python, arrays, hashing, prefix-sum]
---

Most "make the brute force faster" moves start here. The brute force searches the array again and again; a hash map **remembers** what you've already seen, so each search becomes an `O(1)` lookup. This lesson covers that move and its relatives: counting, grouping, prefix sums, bucket sort and in-place marking.

::video{id="shs0KM3wKv8" title="Data Structures: Hash Tables — HackerRank"}

## How to recognise it

Reach for a dict or set when the problem says or implies:

- "Have we seen this **before**?", "is there a **duplicate**?", "does a **matching** element exist?"
- "How many **times** does each value appear?", "most / least **frequent**"
- "Group items that are **equivalent** in some way"
- "Sum (or count) of a **subarray**", especially with negative numbers
- Your brute force is a **nested loop** where the inner loop just searches for something

That last signal is the big one. If the inner loop asks "is X in here?", a set answers it in `O(1)`.

## The core idea: remember what you've seen

```mermaid
flowchart LR
  A["Next element x"] --> B{"Is what x needs already in seen?"}
  B -- yes --> C["Found an answer"]
  B -- no --> D["Store x in seen"]
  D --> A
```

The nested-loop version compares every pair, `O(n²)`. The one-pass version looks backwards through a dict instead of a loop, `O(n)` time for `O(n)` extra space.

## Template 1: a seen set or seen map

Use a **set** when you only need "have I seen it?". Use a **dict** when you also need something about it: its index, its count, where it was last seen.

```python
def first_repeated(s: str) -> str | None:
    seen: set[str] = set()
    for ch in s:
        if ch in seen:
            return ch          # the first character to appear a second time
        seen.add(ch)
    return None
```

A dict version: are there two equal values at most `k` positions apart? (LeetCode 219, Contains Duplicate II.)

```python
def contains_nearby_duplicate(nums: list[int], k: int) -> bool:
    last_seen: dict[int, int] = {}          # value -> latest index
    for i, x in enumerate(nums):
        if x in last_seen and i - last_seen[x] <= k:
            return True
        last_seen[x] = i                    # overwrite: the latest index is the closest
    return False
```

The order inside the loop matters: **check first, then store**. Storing first would let an element match itself.

## Template 2: frequency counting

`Counter` is a dict that defaults to 0. Build it in `O(n)`, then answer questions in `O(1)`.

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

When the alphabet is small and fixed (say, lowercase letters), a list of 26 counts is just as good and a little faster:

```python
counts = [0] * 26
for ch in "banana":
    counts[ord(ch) - ord("a")] += 1      # a → 0, b → 1, …
```

## Template 3: grouping by a canonical key

"Group equivalent items" means: find a **key** that is identical for every member of a group and different between groups. Then it's one pass with `defaultdict(list)`.

Example: group strings that are shifts of each other ("abc", "bcd" and "xyz" all step +1, +1).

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

Other canonical keys you'll meet:

| Equivalence | Key |
|---|---|
| Same email after normalising | local part without dots or `+tag`, plus the domain |
| Same "shape" (`egg` and `add`) | tuple of first-occurrence positions, e.g. `(0, 1, 1)` |
| Points on the same line through the origin | reduced fraction `(dy // g, dx // g)` with `g = gcd(dy, dx)`, plus a sign rule |

The key must be **hashable**: tuples, strings and numbers work; lists and sets don't.

## Prefix sums (and prefix products)

A prefix array stores running totals, so any range sum costs `O(1)` after an `O(n)` build.

```python
from itertools import accumulate

nums = [3, 1, 4, 1, 5]
prefix = [0] + list(accumulate(nums))   # [0, 3, 4, 8, 9, 14]
# sum of nums[l..r] inclusive = prefix[r + 1] - prefix[l]
prefix[4] - prefix[1]                   # 1 + 4 + 1 = 6
```

The leading `0` means "the sum of nothing", which removes the special case for ranges starting at index 0.

Often you only need a **running** total, not the whole array. "Left side vs right side" questions are the classic case. Here's the pivot index (LeetCode 724): the index where the sum to its left equals the sum to its right.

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

**Prefix products** work the same way: start from `1` instead of `0` and multiply. One trap is that you can't "divide out" a zero, so prefer building running products over dividing a total.

## Worked example 1: subarray sum equals K

> Count the contiguous subarrays whose sum is exactly `k`. Numbers may be negative. (LeetCode 560.)

**Brute force:** try every `(start, end)` pair: `O(n²)`.

**Insight:** the sum of `nums[i+1..j]` is `prefix[j] − prefix[i]`. We want that to equal `k`, so at each `j` we ask: *how many earlier prefixes equal `running − k`?* That's a lookup in a dict of prefix counts.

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

Dry run with `nums = [1, -1, 1, 1]`, `k = 2`:

```text
x    running   need (running-k)   seen before update      count
1    1         -1                 {0:1}                   0
-1   0         -2                 {0:1, 1:1}              0
1    1         -1                 {0:2, 1:1}              0
1    2          0                 {0:2, 1:2}              0 + 2 = 2
```

At the last step the prefix `0` has been seen **twice** (before the start, and after `[1, -1]`), so two subarrays end here with sum 2: `[1, 1]` and `[1, -1, 1, 1]`. That's why the dict stores counts, not just presence.

Complexity: `O(n)` time, `O(n)` space. Why not a sliding window? With negative numbers, growing the window doesn't always increase the sum, so you can't decide when to shrink it.

## Bucket sort: when the values are bounded

Sorting costs `O(n log n)`. But if the thing you sort by is a **small integer with a known maximum**, you can index straight into an array of buckets in `O(n)`. Frequencies are the classic case: no value can appear more than `n` times.

## Worked example 2: sort characters by frequency

> Return the string's characters sorted by how often they appear, most frequent first. (LeetCode 451.)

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

Dry run with `"banana"`:

```text
counts:   {b: 1, a: 3, n: 2}
buckets:  index 0: []   1: [b]   2: [n]   3: [a]   4–6: []
walk 6→1: a*3, n*2, b*1  →  "aaannb"
```

Complexity: `O(n)` time and space. The sorting version (`sorted(counts.items(), key=…)`) is `O(n + u log u)` for `u` distinct characters, which is also fine to mention.

## In-place tricks

When values are in a known range such as `1..n`, **the array can be its own hash map**: value `v` "lives" at index `v − 1`, and you mark it by flipping the sign.

Find every number in `1..n` that's missing (LeetCode 448) with `O(1)` extra space:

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

Use `abs(x)`, because the value you read may already have been flipped. Other in-place moves: swapping into position, and overwriting with a write pointer (covered in [Two pointers](pattern:two-pointers)).

## Complexity at a glance

| Technique | Time | Extra space |
|---|---|---|
| Seen set / map | O(n) | O(n) |
| Counter | O(n) | O(u) distinct values |
| Grouping by key | O(n · key cost) | O(n) |
| Prefix sums | O(n) build, O(1) per query | O(n), or O(1) running |
| Bucket sort | O(n) | O(n) |
| Sign marking | O(n) | O(1) |

## Common variations

- **Store index vs count vs last position:** decide what the dict value must be before you code.
- **Prefix sum + dict** for "count / longest subarray with sum k" (store counts, or the first index for "longest").
- **Prefix sum modulo m** for "subarray sum divisible by m": store `running % m`.
- **Two sets or a set of tuples** for "seen in this row / column": a tuple like `(row, value)` is a valid key.
- **Top-k by frequency:** count first, then buckets or a heap.

:::warning[Common bugs]
- Using a list as a dict key: `TypeError: unhashable type`. Convert to a `tuple`.
- `x in some_list` inside a loop: that's a hidden O(n), making the whole thing O(n²).
- Storing before checking in a one-pass lookup, so an element matches itself.
- Forgetting `seen = {0: 1}` in prefix-sum counting, which misses subarrays that start at index 0.
- Reading `d[key]` on a plain dict for a missing key raises `KeyError`. Use `d.get(key, 0)`, `Counter` or `defaultdict`. Remember that *reading* a missing key from a `defaultdict` silently creates it.
- Changing a dict's size while looping over it: `RuntimeError`. Loop over `list(d.items())` instead.
:::

## Problems in your plan

Hints only: which variant applies, not how to finish it.

- [Contains Duplicate](problem:contains-duplicate): seen set, one pass.
- [Valid Anagram](problem:valid-anagram): frequency counting. What must be true of the two counts?
- [Two Sum](problem:two-sum): seen map. For each number, what earlier value would complete it, and what must the map return?
- [Group Anagrams](problem:group-anagrams): grouping by canonical key. What do all anagrams of a word have in common?
- [Top K Frequent Elements](problem:top-k-frequent-elements): counting, then bucket sort (or a heap).
- [Product of Array Except Self](problem:product-of-array-except-self): prefix products. Think about everything to the left and everything to the right of `i`; no division.
- [Valid Sudoku](problem:valid-sudoku): seen sets per row, column and box. What key identifies a box?
- [Longest Consecutive Sequence](problem:longest-consecutive-sequence): set lookups. How do you know a number *starts* a run?

:::interview[Narrating subarray sum equals K]
"The brute force checks every start and end, O(n²). I notice that a subarray sum is a difference of two prefix sums. So as I walk the array with a running sum, I need to know how many earlier prefixes equal running minus k. I'll keep a dictionary from prefix sum to count, seeded with zero seen once for the empty prefix. Each step is one lookup and one update, so it's O(n) time and O(n) space. I can't use a sliding window here because the numbers can be negative, so the window sum isn't monotonic."
:::

## Check yourself

:::question[What signal in a brute force tells you a hash map will help?]
A nested loop where the inner loop only searches for something ("is there an element equal to X?"). Replace the inner loop with a set or dict lookup to go from O(n²) to O(n), paying O(n) extra space.
:::

:::question[When do you use a set, and when a dict, for the "seen" structure?]
A set when you only need membership ("have I seen it?"). A dict when you need extra information about what you saw: its index, how many times, or where it last appeared.
:::

:::question[How do you group equivalent items in one pass?]
Find a canonical key that's the same for every item in a group and different across groups, then `defaultdict(list)` and append each item under its key. The key must be hashable, so convert lists to tuples.
:::

:::question[How do you get the sum of `nums[l..r]` in O(1)?]
Precompute `prefix = [0] + running totals` once in O(n). Then the sum of `nums[l..r]` inclusive is `prefix[r + 1] - prefix[l]`.
:::

:::question[Why does counting subarrays with sum k need a dict of prefix counts rather than a sliding window?]
With negative numbers, extending a window can decrease its sum, so there's no rule for when to shrink. Instead, at each index count earlier prefixes equal to `running - k`. Seed the dict with `{0: 1}` for subarrays starting at index 0.
:::

:::question[When can bucket sort beat O(n log n)?]
When the sort key is a bounded small integer, such as a frequency (at most n). Make an array of buckets indexed by the key, drop items in, and walk the buckets in order: O(n) time and space.
:::

:::question[How can you find missing numbers in `1..n` with O(1) extra space?]
Use the array as its own hash map: for each value v, flip the sign of the element at index `abs(v) - 1`. Indices whose values stay positive correspond to the missing numbers. Always read with `abs()`, since values may already be flipped.
:::
