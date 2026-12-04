---
title: Two Pointers
summary: Walk an array or string with two indexes, either converging from both ends or moving in the same direction, to replace O(n²) pair checks with one O(n) pass.
week: 2
order: 2
minutes: 20
tags: [dsa, python, two-pointers, arrays, strings]
---

Two pointers means keeping **two indexes** into the same sequence and moving them according to a rule, so that each step **rules out** some possibilities for good. Done right, a pass touches every element at most a constant number of times: `O(n)` time and usually `O(1)` extra space.

::video{id="On03HWe2tZM" title="Visual introduction Two Pointer Algorithm — Josh's DevBox"}

## How to recognise it

- The input is **sorted**, or sorting it wouldn't break anything.
- You're looking for a **pair** (or triplet) that meets a condition: a sum, a difference, a product.
- The problem compares things **from both ends**: palindromes, reversing, "the widest", "the outermost".
- You must modify an array **in place** with `O(1)` extra space: remove, compact, partition.
- Your brute force is "for every `i`, for every `j > i`", and there's an ordering that tells you which pointer to move.

## Two shapes

```text
Opposite direction (converging)          Same direction (read / write)

 lo →                     ← hi            write   read →
 [1, 2, 4, 6, 8, 9, 11, 15]              [1, 1, 2, 3, 3, 4]
                                          ^w ^r
 Stop when lo meets hi.                   read scans everything;
                                          write marks where the next kept item goes.
```

A third shape, **fast and slow** (one pointer moves twice as fast), mostly lives in linked lists; see [Linked list](pattern:linked-list).

## The core idea: each move rules something out

Take a sorted array and two pointers at its ends. Look at `nums[lo] + nums[hi]`:

- **Too small?** `nums[lo]` paired with the *largest* remaining value is still too small, so `nums[lo]` can't be in any answer. Move `lo` right.
- **Too big?** `nums[hi]` paired with the *smallest* remaining value is still too big, so `nums[hi]` is out. Move `hi` left.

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

Every step discards one element permanently, so there are at most `n` steps. That's the entire trick: **find the rule that proves one end is useless.**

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

`should_move_lo` is the part you design for each problem. Every iteration must move at least one pointer, or the loop never ends.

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

`read` visits every element once; `write` only advances when something is kept. Everything before `write` is finished output.

## Worked example 1: squares of a sorted array

> Given a sorted array (it may contain negatives), return the squares, also sorted. (LeetCode 977.)

**Brute force:** square everything and sort: `O(n log n)`.

**Insight:** the largest square is always at **one of the two ends** (a big negative or a big positive). So fill the output from the back, taking the larger end each time.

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

Dry run with `[-4, -1, 0, 3, 10]`:

```text
write  lo  hi  |nums[lo]|  |nums[hi]|  take       out
4      0   4   4           10          10² = 100  [_, _, _, _, 100]
3      0   3   4           3           4² = 16    [_, _, _, 16, 100]
2      1   3   1           3           3² = 9     [_, _, 9, 16, 100]
1      1   2   1           0           1² = 1     [_, 1, 9, 16, 100]
0      2   2   0           0           0² = 0     [0, 1, 9, 16, 100]
```

`O(n)` time, `O(1)` extra space beyond the output.

## Worked example 2: count pairs with a sum below a target

> Count pairs `i < j` with `nums[i] + nums[j] < target`. (LeetCode 2824.)

Pairs don't care about original positions, so **sorting first is safe**. Then:

- If `nums[lo] + nums[hi] < target`, then `nums[lo]` also works with **every** index between `lo` and `hi` (those values are smaller than `nums[hi]`). Count them all at once, then move `lo`.
- Otherwise `nums[hi]` is too big even with the smallest partner, so move `hi`.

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

Dry run with `nums = [-1, 1, 2, 3, 1]`, `target = 2`; sorted it's `[-1, 1, 1, 2, 3]`:

```text
lo  hi  nums[lo]+nums[hi]   action
0   4   -1 + 3 = 2          not < 2 → hi = 3
0   3   -1 + 2 = 1          < 2 → count += 3 (pairs with idx 1, 2, 3) → 3, lo = 1
1   3    1 + 2 = 3          not < 2 → hi = 2
1   2    1 + 1 = 2          not < 2 → hi = 1
stop (lo == hi)             answer 3
```

`O(n log n)` for the sort plus `O(n)` for the scan. Counting a batch with `hi - lo` is what beats the `O(n²)` brute force.

## Worked example 3: remove duplicates in place

> A sorted array; keep one copy of each value in the front, in place, and return how many there are. (LeetCode 26.)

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

The same template does "move all zeroes to the end" if you **swap** instead of overwrite, which keeps the order of the non-zero elements.

## Pairs and triplets without duplicates

When the input has repeated values and the question wants **unique** pairs, sort first, then skip equal neighbours after recording a match:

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

`unique_pairs_with_sum([2, 1, 3, 2, 2, 1, 3], 4)` returns `[(1, 3), (2, 2)]`, with no repeats.

**Triplets** reduce to pairs: fix one element with an outer loop, then run the pair search on the part to its right. Skip the outer element too when it equals the previous one. That costs `O(n²)` overall, which beats the `O(n³)` brute force.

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

`s == s[::-1]` is also `O(n)`, but it allocates a reversed copy. The pointer version uses `O(1)` space and adapts to variations. Example: **can the string become a palindrome by deleting at most one character?** (LeetCode 680.)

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

`"abca"`: `a == a`, then `b != c`. Try skipping `b` (`"c"`, a palindrome). Answer `True`.

## When is sorting first OK?

Sorting unlocks opposite-direction pointers, but check three things:

1. **Do you need original indexes?** Sorting scrambles them. Sort `(value, index)` pairs if you must return positions.
2. **Is `O(n log n)` within the target?** For `n ≤ 10^5`, yes.
3. **Does order matter in the answer?** "Contiguous subarray" problems break if you sort. Those are usually [sliding window](pattern:sliding-window) or prefix sums instead.

`list.sort()` sorts in place; `sorted()` returns a new list. Python's sort (Timsort) can use `O(n)` extra memory, so say "O(n log n) time, O(n) space for the sort" if asked.

## Complexity

| Shape | Time | Extra space |
|---|---|---|
| Converging on sorted input | O(n) | O(1) |
| Sort + converge | O(n log n) | O(1) to O(n) for the sort |
| Read / write compaction | O(n) | O(1) |
| Triplets (fix one + pair search) | O(n²) | O(1) |

## Common variations

- **Fill from the back** when the largest items sit at the ends (merging sorted arrays in place, squares).
- **Greedy pointer moves:** "move the side that limits the answer", used for widest or largest-area questions.
- **Skip characters** that don't count (spaces, punctuation) with an inner `while` before comparing.
- **Three-way partition** (Dutch national flag): `lo`, `mid` and `hi` pointers sort 0s, 1s and 2s in one pass.
- **Two arrays, one pointer each:** merging, intersections, "is `s` a subsequence of `t`".

:::warning[Common bugs]
- `while lo <= hi` when the two pointers must be **different** elements (pairs): use `lo < hi`.
- A branch that moves neither pointer, which loops forever.
- Dedupe skipping placed wrong: skip *after* recording a match, and guard with `lo < hi` so you don't run past `hi`.
- Sorting when the problem needs original indexes or contiguous order.
- Inner skip loops without bounds checks, e.g. `while not s[lo].isalnum(): lo += 1` can run off the end. Always add `lo < hi`.
:::

## Problems in your plan

Hints only.

- [Valid Palindrome](problem:valid-palindrome): converging pointers, with skipping of characters that don't count.
- [Two Sum II Input Array Is Sorted](problem:two-sum-ii-input-array-is-sorted): converging pointers. Which end is hopeless when the sum is too small?
- [3Sum](problem:3sum): sort, fix one, pair search on the rest, plus dedupe at both levels.
- [Container With Most Water](problem:container-with-most-water): converging pointers with a greedy rule. Which side limits the area?
- [Trapping Rain Water](problem:trapping-rain-water): converging pointers that track the best wall seen from each side. Which side's water level is already decided?

:::interview[Narrating a converging-pointer solution]
"The brute force checks all pairs, O(n²). Order doesn't matter in the output, so I can sort first in O(n log n). With the array sorted, I'll put one pointer at each end. If the current pair's sum is under the target, then the left element works with every element between the pointers, so I can count all of those at once and move left forward. Otherwise the right element is too big even with the smallest partner, so I drop it. Each step discards one element, so the scan is O(n), and the total is O(n log n) time and O(1) extra space apart from the sort."
:::

## Check yourself

:::question[What problem features suggest two pointers?]
Sorted input (or sorting is allowed), a search for a pair or triplet meeting a condition, comparisons from both ends (palindromes), or an in-place modification with O(1) extra space. Also a brute force over all pairs where an ordering tells you which side to discard.
:::

:::question[Why is the converging-pointer scan O(n)?]
Every iteration permanently discards at least one element by moving `lo` right or `hi` left, and they stop when they meet. So there are at most n iterations, each O(1).
:::

:::question[On a sorted array, why is it safe to move `lo` when `nums[lo] + nums[hi]` is too small?]
`nums[hi]` is the largest value still in play. If even that partner gives a sum that's too small, `nums[lo]` can't reach the target with anything, so it can be discarded.
:::

:::question[Write the read/write compaction template from memory.]
`write = 0`; `for read in range(len(nums)):` if the element should be kept, do `nums[write] = nums[read]` and `write += 1`. Return `write`; `nums[:write]` is the result. Swap instead of overwrite when the discarded items must be kept (e.g. moving zeroes to the end).
:::

:::question[How do you avoid duplicate pairs when the input has repeated values?]
Sort first. After recording a match, advance `lo` (and `hi`) past every element equal to the one just used, guarded by `lo < hi`. For triplets, also skip the fixed outer element when it equals the previous one.
:::

:::question[When should you NOT sort before using two pointers?]
When you must return original indexes (unless you sort value-index pairs), when the problem is about contiguous subarrays or substrings (sorting destroys adjacency), or when O(n log n) is above the target complexity.
:::

:::question[What is the complexity of finding all triplets with a given sum using two pointers?]
O(n²) time: an O(n log n) sort, then for each of the n fixed elements an O(n) converging scan. Extra space is O(1) apart from the sort and the output.
:::
