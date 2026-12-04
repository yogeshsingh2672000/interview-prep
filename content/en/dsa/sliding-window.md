---
title: Sliding Window
summary: Solve "best contiguous subarray or substring" problems in O(n) by growing a window on the right, shrinking it on the left, and keeping its state up to date as you go.
week: 4
order: 3
minutes: 22
tags: [dsa, python, sliding-window, strings, arrays]
---

A sliding window is a [two-pointer](pattern:two-pointers) technique for **contiguous** ranges. The window is `nums[l..r]`. You move `r` forward one step at a time, and move `l` forward only when the window breaks a rule. Each index enters the window once and leaves once, so the whole scan is `O(n)` instead of checking all `O(n²)` subarrays.

::video{id="MK-NZ4hN7rs" title="Sliding Window Technique - Algorithmic Mental Models — Ryan Schachte"}

## How to recognise it

- The answer is a **contiguous** subarray or substring (not a subsequence).
- The question asks for the **longest**, **shortest**, **maximum sum**, or **number of** such ranges.
- There's a **constraint** on the window: "at most k distinct", "no repeats", "sum ≥ target", "contains all of these characters".
- The window has a **fixed size** k ("every block of k days").
- The rule is **monotonic**: if a window is invalid, every bigger window containing it is invalid too (or the reverse). This is what makes shrinking safe.

## The core idea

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

`l` never moves backwards, so even though there's a `while` inside the `for`, the total work across the whole run is at most `2n` steps.

## Window state

The state is whatever you need to judge the window in `O(1)`:

| Rule about the window | State to keep |
|---|---|
| Sum / average | running `window_sum` |
| No repeated characters | a `set`, or a dict of last positions |
| At most k distinct values | a `Counter`, and `len(counter)` |
| Contains every required char | a `Counter` of needs plus a "how many are satisfied" integer |
| Max / min inside the window | a monotonic deque (see the end of this lesson) |

Adding `nums[r]` and removing `nums[l]` must each update the state in `O(1)`.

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

Concrete use: the most vowels in any substring of length `k` (LeetCode 1456).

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

Shrink **while invalid**, then record. After the inner loop the window is valid, so it's a candidate.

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

Shrink **while valid**, recording inside the loop. You want the smallest window that still satisfies the rule.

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

The only difference between Templates 2 and 3 is **where you record** and **what the `while` tests**. Get those two right and the rest is mechanical.

## Worked example 1: minimum size subarray sum

> Positive integers `nums` and a `target`. Return the length of the shortest contiguous subarray whose sum is at least `target`, or 0. (LeetCode 209.)

"Shortest" plus "sum ≥ target" with positive numbers is Template 3. The state is a running sum.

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

Dry run with `target = 7`, `nums = [2, 3, 1, 2, 4, 3]`:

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

`O(n)` time, `O(1)` space. This works only because the numbers are **positive**: adding always grows the sum and removing always shrinks it.

## Worked example 2: fruit into baskets

> `fruits[i]` is the type of tree `i`. You have two baskets, each holding one type. Moving left to right from any start, pick one fruit per tree until you meet a third type. What's the most fruit you can pick? (LeetCode 904.)

Strip the story away: **the longest subarray with at most 2 distinct values.** Template 2, with a `Counter` as the state.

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

Dry run with `[1, 2, 3, 2, 2]`:

```text
r  f  basket after add       shrink?                           window   best
0  1  {1:1}                  no                                [1]      1
1  2  {1:1, 2:1}             no                                [1,2]    2
2  3  {1:1, 2:1, 3:1}        3 types → drop 1, del it, l=1     [2,3]    2
3  2  {2:2, 3:1}             no                                [2,3,2]  3
4  2  {2:3, 3:1}             no                                [2,3,2,2] 4
answer: 4
```

## The "at most K" trick for "exactly K"

"Count subarrays with **exactly** k distinct values" is awkward: when the window has exactly k, adding an element might keep it at k or push it to k+1, and there's no clean shrink rule.

"**At most** k" is easy: for each `r`, every subarray ending at `r` that starts in `[l, r]` is valid, which is `r - l + 1` subarrays. Then:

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

`subarrays_with_k_distinct([1, 2, 1, 2, 3], 2)` returns 7. The same trick counts subarrays with exactly k odd numbers, or a binary array's subarrays with sum exactly k.

## When a window doesn't work

The shrink step needs monotonicity. With **negative numbers**, adding an element can lower the sum, so "sum ≥ target" gives you no rule for when to shrink. Use prefix sums with a dict instead (see [Arrays and hashing](pattern:arrays-hashing)).

Also, if the question says **subsequence** (elements needn't be adjacent), it's not a window problem at all.

## Window maximum: the monotonic deque (concept)

> Return the maximum of every window of size k. (LeetCode 239.)

Recomputing `max()` per window costs `O(n·k)`. Instead, keep a deque of **indexes** whose values are **decreasing** from front to back:

- Before adding `x`, pop from the back every index whose value is `≤ x`. Those elements are older *and* smaller, so they can never be a window max again.
- Pop from the front if that index has slid out of the window.
- The front is always the current window's max.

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

Each index is pushed and popped at most once: `O(n)` time, `O(k)` space. The same "pop what can never matter again" idea drives the monotonic [stack](pattern:stack).

## Complexity

| Variant | Time | Space |
|---|---|---|
| Fixed window | O(n) | O(1) or O(alphabet) |
| Variable window | O(n): `l` and `r` each move at most n times | size of the state |
| Exactly k via at-most | O(n): two passes | O(k) |
| Monotonic deque max | O(n) | O(k) |

## Common variations

- **Fixed window with a Counter**: compare the window's counts with a target's counts as the window slides (add one char, remove one char).
- **"Matches" counter**: instead of comparing whole Counters each step, keep an integer of how many character requirements are currently satisfied.
- **Window validity via a formula**: e.g. "window length − count of its most common element ≤ k".
- **Store last-seen positions** in a dict to jump `l` directly instead of stepping it.
- **Jumping `l`**: sometimes the left pointer doesn't step but leaps straight to `r`, because nothing before `r` can ever be useful again.

:::warning[Common bugs]
- Off-by-one in the length: the window `l..r` has `r - l + 1` elements.
- Recording in the wrong place: longest-valid records *after* the shrink loop; shortest-valid records *inside* it.
- Using `if` instead of `while` to shrink, which leaves the window still invalid.
- Leaving zero counts in a Counter, so `len(counter)` over-counts distinct values. Delete keys that hit 0.
- Applying a sum window to arrays with negatives. Use prefix sums instead.
- In the fixed template, forgetting the first window or the case `k > len(nums)`.
:::

## Problems in your plan

Hints only.

- [Best Time to Buy And Sell Stock](problem:best-time-to-buy-and-sell-stock): two pointers, left = buy day, right = sell day. When is it worth moving the left pointer?
- [Longest Substring Without Repeating Characters](problem:longest-substring-without-repeating-characters): Template 2 (longest valid) with a set or last-seen dict as the state.
- [Longest Repeating Character Replacement](problem:longest-repeating-character-replacement): Template 2 with a Counter; validity is a formula on the window length and its most frequent character.
- [Permutation In String](problem:permutation-in-string): fixed-size window with character counts.
- [Minimum Window Substring](problem:minimum-window-substring): Template 3 (shortest valid) with a "needs" Counter and a matches counter.

:::interview[Narrating a variable window]
"I need the shortest contiguous subarray with sum at least the target. Brute force tries every start and end, O(n²). Because all numbers are positive, extending the window only increases the sum and shrinking only decreases it, so I can use a sliding window. I'll move the right pointer forward adding to a running sum, and while the sum meets the target I'll record the length and shrink from the left. Each element enters and leaves the window once, so it's O(n) time and O(1) space. If the numbers could be negative this wouldn't work, and I'd switch to prefix sums."
:::

## Check yourself

:::question[Which words in a problem statement point to a sliding window?]
"Contiguous subarray" or "substring", together with longest, shortest, maximum or count, and a constraint on the window such as at most k distinct, no repeats, or sum at least X. A fixed size k is also a strong signal.
:::

:::question[Why is a sliding window O(n) even though there is a while loop inside the for loop?]
The left pointer only moves forward and never past the right pointer. Across the whole run it moves at most n times in total, so the combined work of all the inner loops is O(n), giving O(n) overall.
:::

:::question[In the longest-valid template, where do you update the answer? And in the shortest-valid template?]
Longest valid: shrink while the window is invalid, then record `r - l + 1` after the loop. Shortest valid: while the window is valid, record inside the loop, then shrink to try a smaller window.
:::

:::question[Why does a "sum at least target" window fail when the array has negative numbers?]
The shrink rule depends on monotonicity: adding must not decrease the sum and removing must not increase it. With negatives that breaks, so you can't tell when to move the left pointer. Use prefix sums with a hash map instead.
:::

:::question[How do you count subarrays with exactly k distinct values?]
Compute `at_most(k) - at_most(k - 1)`. In `at_most`, use a variable window with a Counter, shrink while there are more than k distinct values, and add `r - l + 1` (the number of valid subarrays ending at r) for each r.
:::

:::question[What does the monotonic deque store for "sliding window maximum", and why is it O(n)?]
Indexes whose values decrease from front to back. Before pushing a new value, pop smaller-or-equal values from the back (they can never be the max again); pop the front if it left the window. The front is the max. Each index is pushed and popped at most once, so it's O(n).
:::

:::question[Why must you delete keys whose count drops to 0 in the window's Counter?]
Because `len(counter)` is used as the number of distinct values in the window. A key left at 0 still counts, so the window would look invalid when it isn't.
:::
