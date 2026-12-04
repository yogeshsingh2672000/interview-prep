---
title: Binary Search
summary: Write bug-free binary searches by choosing one template and its invariant, use bisect for lower and upper bounds, and binary-search the answer space whenever a yes/no test is monotonic.
week: 6
order: 5
minutes: 24
tags: [dsa, python, binary-search, bisect]
---

Binary search halves the search space at every step, so `n = 1,000,000` takes about 20 steps. The idea is simple; the bugs are in the details (`<` or `<=`? `mid` or `mid + 1`?). This lesson gives you a small set of templates with clear invariants, so you stop guessing.

::video{id="GU7DpgHINWQ" title="Binary Search tutorial (C++ and Python) — Errichto Algorithms"}

## How to recognise it

- The input is **sorted** (or sorted after a rotation), and you need a position or a value.
- The problem demands **O(log n)**, or `n` is huge (10⁹) so even `O(n)` is too slow.
- "Find the **first / last** position where…", "the **smallest X** such that…", "the **largest X** such that…"
- There's a yes/no test on a candidate answer that is **monotonic**: once it's true it stays true (or the reverse). "If capacity 15 works, capacity 16 works too."
- A matrix whose rows are sorted and chain together into one sorted sequence.

## The core idea: an invariant and a shrinking range

Binary search keeps a range `[lo, hi]` where the answer **must** be. Each step looks at `mid`, proves one half can't contain the answer, and throws that half away.

```text
target = 23
index:  0  1  2  3   4   5   6   7   8
nums:  [2, 5, 8, 12, 16, 23, 38, 56, 72]

step  lo  hi  mid  nums[mid]  decision
1     0   8   4    16         16 < 23 → discard 0..4, lo = 5
2     5   8   6    38         38 > 23 → discard 6..8, hi = 5
3     5   5   5    23         found at index 5
```

The bugs come from being vague about **what `[lo, hi]` means**. Pick one meaning and make every update preserve it.

## Template 1: find an exact value

The range `[lo, hi]` is **inclusive**: everything in it is still a candidate.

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

Because `mid` has been checked, both updates **exclude** it (`mid ± 1`). That's what guarantees the loop terminates.

## Template 2: first index where a condition becomes true

This is the more powerful template. The range `[lo, hi)` is **half-open**, and the answer is somewhere in `lo..hi` (with `hi` meaning "none").

**Lower bound**: the first index `i` with `nums[i] >= target`.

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

**Upper bound**: the first index with `nums[i] > target`. Change one character: `nums[mid] <= target`.

```text
nums = [1, 3, 3, 3, 7], target = 3
lower_bound → 1   (first 3)
upper_bound → 4   (just past the last 3)
count of 3s = upper − lower = 3
```

Python ships both as `bisect`:

```python
from bisect import bisect_left, bisect_right

bisect_left([1, 3, 3, 3, 7], 3)     # 1  (lower bound)
bisect_right([1, 3, 3, 3, 7], 3)    # 4  (upper bound)
bisect_left([1, 3, 3, 3, 7], 4)     # 4  (where 4 would be inserted)
```

In Python 3.10+ (LeetCode's version), `bisect` also accepts `key=`, e.g. `bisect_right(pairs, t, key=lambda p: p[0])` on a list sorted by its first field.

## The off-by-one checklist

| Decision | Template 1 (exact) | Template 2 (first true) |
|---|---|---|
| Initial `hi` | `len(nums) - 1` | `len(nums)` (or the largest possible answer) |
| Loop condition | `lo <= hi` | `lo < hi` |
| When mid is "too small" | `lo = mid + 1` | `lo = mid + 1` |
| When mid is "big enough" | `hi = mid - 1` | `hi = mid` (mid may be the answer) |
| Result | `mid` inside the loop, or -1 | `lo` (equals `hi`) after the loop |

:::warning[The infinite-loop trap]
With `mid = (lo + hi) // 2`, `mid` rounds **down**, so `lo = mid` can leave `lo` unchanged when `hi = lo + 1`. The loop never ends. The templates above avoid it by always using `lo = mid + 1`. If you ever need `lo = mid`, round up instead: `mid = (lo + hi + 1) // 2`.
:::

Python integers don't overflow, so `(lo + hi) // 2` is safe. In Java or C++ you'd write `lo + (hi - lo) // 2`; mention that you know why if asked.

## Worked example 1: first and last position

> A sorted array and a target. Return `[first, last]` positions of the target, or `[-1, -1]`, in O(log n). (LeetCode 34.)

Two bound searches answer it directly:

```python
from bisect import bisect_left, bisect_right

def search_range(nums: list[int], target: int) -> list[int]:
    first = bisect_left(nums, target)
    if first == len(nums) or nums[first] != target:
        return [-1, -1]                       # target isn't present
    last = bisect_right(nums, target) - 1
    return [first, last]
```

Dry run of `lower_bound([5, 7, 7, 8, 8, 10], 8)`:

```text
lo  hi  mid  nums[mid]  8 > nums[mid]?   update
0   6   3    8          no               hi = 3
0   3   1    7          yes              lo = 2
2   3   2    7          yes              lo = 3
3   3   stop → first = 3
```

Upper bound returns 5, so `last = 4`. Answer `[3, 4]`. Be ready to write `lower_bound` by hand: interviewers often ask you not to use `bisect`.

## Template 3: binary search on the answer

Sometimes you aren't searching an array at all. You're searching a **range of possible answers**, and you have a test `ok(x)` that is monotonic:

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

This is Template 2 with `nums[mid] >= target` replaced by any monotonic `ok(mid)`. The recipe:

1. What's the **smallest** and **largest** sensible answer? Those are `lo` and `hi`.
2. Can I write `ok(x)` ("is answer x good enough?") in about `O(n)`?
3. Is `ok` monotonic? If yes: `O(n · log(hi − lo))` total.

For "**largest** x such that…", flip it: find the first x where the condition **fails**, then subtract 1.

## Worked example 2: capacity to ship packages

> Packages with `weights` must ship **in order** within `days` days. Each day the ship carries consecutive packages up to its capacity. Return the minimum capacity. (LeetCode 1011.)

**Monotonic test:** if capacity `c` ships everything in time, any bigger capacity does too. So find the first `c` where `can_ship(c)` is true.

**Bounds:** the capacity must be at least `max(weights)` (the heaviest package must fit) and never needs more than `sum(weights)` (everything in one day).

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

Dry run with `weights = [3, 2, 2, 4, 1, 4]`, `days = 3` (so `lo = 4`, `hi = 16`):

```text
lo  hi  mid  daily loads with capacity mid     days  ok?   update
4   16  10   [3,2,2] [4,1,4]                   2     yes   hi = 10
4   10  7    [3,2,2] [4,1] [4]                 3     yes   hi = 7
4   7   5    [3,2] [2] [4,1] [4]               4     no    lo = 6
6   7   6    [3,2] [2,4] [1,4]                 3     yes   hi = 6
6   6   stop → 6
```

Complexity: `O(n · log(sum − max))` time, `O(1)` space. The same shape solves "minimum speed", "minimum largest split sum", "smallest divisor such that…".

## Rotated sorted arrays (concept)

A sorted array rotated at some pivot is two sorted runs:

```text
sorted:   [1, 2, 3, 4, 5, 6, 7]
rotated:  [5, 6, 7, 1, 2, 3, 4]
           └─ run A ┘ └─ run B ─┘   every value in A > every value in B
```

The key fact: **pick any `mid`, and at least one of `[lo..mid]` and `[mid..hi]` is fully sorted.** You can tell which by comparing `nums[mid]` with an endpoint (`nums[lo]` or `nums[hi]`). In the sorted half, a simple range check tells you whether the thing you want can be there; if not, it's in the other half. That keeps the halving, so it's still `O(log n)`.

Draw the two runs as two rising line segments and place `mid` on each one in turn. That picture is worth more than memorising branches.

## 2-D matrix as a 1-D array

If each row is sorted and each row's first value is greater than the previous row's last, the matrix is **one sorted list** wrapped onto rows. Map a flat index `i` to a cell:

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

Then any 1-D template works on `0 .. rows*cols - 1` without building a flat copy. Cost: `O(log(rows · cols))`.

## Complexity

| Use | Time | Space |
|---|---|---|
| Exact / lower / upper bound | O(log n) | O(1) iterative |
| On the answer | O(cost of `ok`) × O(log range) | whatever `ok` needs |
| Recursive version | O(log n) | O(log n) call stack |

## Common variations

- **Count of a value** = `bisect_right − bisect_left`.
- **Insert position** = lower bound.
- **Closest value**: lower bound, then compare the elements at `i` and `i − 1`.
- **Search in a list of timestamps**: keep a list per key in time order and use `bisect_right(…) − 1` for "latest at or before t".
- **Peak finding**: compare `nums[mid]` with `nums[mid + 1]` and move toward the higher side; the array need not be sorted.
- **Real-valued answers** (e.g. square roots to 6 decimals): loop a fixed number of times, such as 100, with `lo = mid` / `hi = mid`.
- **Binary search on a partition** of two sorted arrays, the hardest classic variant.

:::warning[Common bugs]
- Mixing templates: `while lo < hi` with `hi = mid - 1`, or `while lo <= hi` with `hi = mid`. Pick one template and keep all its parts.
- `hi = len(nums) - 1` in a lower-bound search, so "insert at the end" can never be returned.
- `lo = mid` with a rounded-down `mid`: an infinite loop.
- Wrong bounds for answer search: a `lo` that's too small can be harmless, but an `hi` for which `ok(hi)` is false returns a wrong answer.
- Reading `nums[first]` after `bisect_left` without checking `first < len(nums)` first.
- A non-monotonic `ok`: if "works" can flip back to "fails", binary search silently returns garbage.
:::

## Problems in your plan

Hints only.

- [Binary Search](problem:binary-search): Template 1, written from memory.
- [Search a 2D Matrix](problem:search-a-2d-matrix): flat index mapping, then Template 1.
- [Koko Eating Bananas](problem:koko-eating-bananas): binary search on the answer. What are the smallest and largest possible speeds, and what is `ok`?
- [Find Minimum In Rotated Sorted Array](problem:find-minimum-in-rotated-sorted-array): two sorted runs. Comparing `nums[mid]` with `nums[hi]` tells you which run `mid` is in.
- [Search In Rotated Sorted Array](problem:search-in-rotated-sorted-array): identify the sorted half, then check whether the target fits inside it.
- [Time Based Key Value Store](problem:time-based-key-value-store): per-key lists kept in timestamp order; "latest at or before t" is an upper-bound search minus one.
- [Median of Two Sorted Arrays](problem:median-of-two-sorted-arrays) (stretch): binary search on where to partition the smaller array.

:::interview[Narrating binary search on the answer]
"Instead of searching the array, I'll search over possible capacities. The smallest sensible capacity is the heaviest package and the largest is the total weight. If a capacity works, every larger capacity works too, so the 'can ship' test is monotonic and I can binary search for the first capacity where it's true. The test is a greedy O(n) pass that starts a new day whenever the next package won't fit. Overall that's O(n log(sum of weights)) time and O(1) extra space. I'll use the lo < hi template with hi = mid when the test passes, so lo ends on the smallest valid capacity."
:::

## Check yourself

:::question[What problem signals suggest binary search?]
Sorted (or rotated sorted) input, a required O(log n), a huge n or value range, phrases like "first or last position" or "minimum X such that", and any yes/no test on a candidate answer that is monotonic.
:::

:::question[In the lower-bound template, why is `hi` initialised to `len(nums)` and updated with `hi = mid`?]
The answer can be `len(nums)` ("everything is smaller than target, insert at the end"), so it must be inside the range. `hi = mid` keeps mid as a candidate because `nums[mid] >= target` means mid might be the first such index.
:::

:::question[What causes an infinite loop in binary search, and how do you avoid it?]
Using `lo = mid` while `mid = (lo + hi) // 2` rounds down: when `hi = lo + 1`, mid equals lo and nothing changes. Always move with `lo = mid + 1`, or round mid up with `(lo + hi + 1) // 2` if you truly need `lo = mid`.
:::

:::question[What do `bisect_left` and `bisect_right` return for `[1, 3, 3, 3, 7]` and target 3?]
`bisect_left` returns 1 (the first 3) and `bisect_right` returns 4 (just past the last 3). Their difference, 3, is the count of 3s.
:::

:::question[What two things must be true to binary-search the answer space?]
You need bounds `lo` and `hi` that are guaranteed to contain the answer, and a monotonic test `ok(x)`: once it's true for some x it stays true for all larger x (or the reverse). Then the cost is the test's cost times log of the range.
:::

:::question[How do you treat a sorted 2-D matrix as a 1-D sorted array?]
Search flat indexes `0 .. rows*cols - 1` and map each to a cell with `r, c = divmod(i, cols)`. This works when each row is sorted and each row starts above the previous row's last value.
:::

:::question[In a rotated sorted array, what fact keeps binary search O(log n)?]
For any mid, at least one of the halves `lo..mid` and `mid..hi` is fully sorted, and comparing `nums[mid]` with an endpoint tells you which. A range check on the sorted half tells you whether to keep it or discard it.
:::

:::question[What is the time complexity of the ship-packages solution, and why?]
O(n · log(sum − max)). The binary search runs about log(sum − max) iterations over the capacity range, and each calls an O(n) greedy check over the weights.
:::
