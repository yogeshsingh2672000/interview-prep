---
title: Big-O and How to Practise
summary: Estimate the time and space cost of any Python solution, read the constraints to pick a target complexity, and follow one repeatable method for every new problem, out loud.
week: 1
order: 0
minutes: 25
tags: [dsa, python, big-o, complexity, method]
---

Before any pattern, you need two tools: a way to **measure** a solution (Big-O) and a **method** for attacking a problem you've never seen. This lesson gives you both, plus the Python costs and idioms interviewers expect you to know cold.

::video{id="BgLTDT03QtU" title="Big-O Notation - For Coding Interviews — NeetCode"}

## What Big-O measures

Big-O describes **how the work grows as the input grows**. It doesn't measure seconds. It counts basic steps (a comparison, an addition, a dictionary lookup) as a function of the input size `n`, and keeps only the part that dominates when `n` gets large.

Two rules do almost all the work:

1. **Drop constants.** `3n + 5` steps is `O(n)`. Looping over a list twice is still `O(n)`.
2. **Keep only the biggest term.** `n² + n + 100` is `O(n²)`. At `n = 100,000` the `n` term is noise.

```python
def min_and_max(nums: list[int]) -> tuple[int, int]:
    lo = min(nums)       # n steps
    hi = max(nums)       # n steps
    return lo, hi        # 2n + 1 steps → O(n)
```

Different inputs get different letters. A loop over `a` followed by a loop over `b` is `O(a + b)`. A loop over `a` nested inside a loop over `b` is `O(a · b)`. Don't collapse them into one `n` unless they're the same size.

By default, interviewers mean the **worst case**. When the average case differs (hash maps, quicksort), say both.

## The common classes, with Python

Read across a row to feel why `O(n²)` dies at `n = 100,000`:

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

Indexing a list, reading `len()`, and looking up a dict key are all `O(1)`.

### O(log n): halving

```python
def halvings(n: int) -> int:
    steps = 0
    while n > 1:
        n //= 2              # the problem shrinks by half each step
        steps += 1
    return steps             # about log₂(n) steps
```

Whenever each step throws away a constant fraction of what's left, think `log n`. Binary search is the classic case (see [Binary Search](pattern:binary-search)).

### O(n): one pass

```python
def count_negatives(nums: list[int]) -> int:
    count = 0
    for x in nums:           # touch each element once
        if x < 0:
            count += 1
    return count
```

### O(n log n): sort, then something linear

```python
def smallest_gap(nums: list[int]) -> int:
    nums = sorted(nums)                                   # O(n log n)
    return min(b - a for a, b in zip(nums, nums[1:]))     # O(n)
```

Total: `O(n log n + n)`, which is `O(n log n)`. Sorting is the most common way to land here.

### O(n²): all pairs

```python
def count_bigger_pairs(nums: list[int]) -> int:
    count = 0
    for i in range(len(nums)):
        for j in range(i + 1, len(nums)):    # every pair (i, j) once
            if nums[i] > nums[j]:
                count += 1
    return count
```

`n(n−1)/2` pairs is still `O(n²)`; the `½` is a constant. A nested loop over the same input is the usual sign, and it's almost always your brute force.

### O(2ⁿ): branching recursion

```python
def fib(n: int) -> int:
    if n < 2:
        return n
    return fib(n - 1) + fib(n - 2)    # each call spawns two more
```

The call tree roughly doubles at each level, and the same sub-calls are repeated:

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

Generating every subset is also `O(2ⁿ)`, and every ordering is `O(n!)`. Caching repeated sub-calls (memoization) collapses this kind of recursion to `O(n)`; you'll meet that in [1-D dynamic programming](pattern:dp-1d).

## Time vs space

**Time** counts steps. **Space** counts the *extra* memory your algorithm allocates on top of the input. Interviewers usually don't count the output itself; say so when it matters.

```python
def common_slow(a: list[int], b: list[int]) -> list[int]:
    return [x for x in a if x in b]          # O(a·b) time, O(1) extra space

def common_fast(a: list[int], b: list[int]) -> list[int]:
    b_set = set(b)                           # O(b) extra space
    return [x for x in a if x in b_set]      # O(a + b) time
```

This is the trade you'll make most often: **spend memory on a set or dict to remove a nested loop.**

## Amortized cost: why `append` is O(1)

A Python list is an array with spare room at the end. `append` writes into the next free slot: `O(1)`. When the room runs out, Python allocates a bigger array and copies everything across: `O(n)` for that one call.

Because the array grows by a fixed *fraction* each time, big copies are rare. Model it as doubling: `n` appends cost `n` writes plus copies of `1 + 2 + 4 + … + n < 2n`. That's under `3n` steps in total, so each append costs `O(1)` **on average over the sequence**. That is what "amortized O(1)" means.

Dicts and sets work the same way: inserts and lookups are `O(1)` on average, with occasional resizes amortized away. The true worst case (many keys colliding) is `O(n)`. In interviews, say "O(1) average" and move on.

What is *not* cheap: `lst.pop(0)` and `lst.insert(0, x)` shift every other element, `O(n)` every time. Use `collections.deque` for queues.

## Python cost cheat sheet

| Operation | Cost | Note |
|---|---|---|
| `lst[i]`, `lst[i] = x`, `len(lst)` | O(1) | |
| `lst.append(x)`, `lst.pop()` | O(1) amortized | end of the list only |
| `lst.pop(0)`, `lst.insert(0, x)` | O(n) | shifts everything |
| `x in lst`, `lst.index(x)`, `lst.remove(x)` | O(n) | linear scan |
| `lst[a:b]` | O(b − a) | slicing **copies** |
| `lst.sort()`, `sorted(lst)` | O(n log n) | stable; `sorted` makes a new list |
| `min`, `max`, `sum` | O(n) | |
| `d[k]`, `d[k] = v`, `k in d`, `del d[k]` | O(1) average | O(n) worst case |
| `s.add(x)`, `x in s`, `s.discard(x)` | O(1) average | |
| `s1 & s2` / `s1 \| s2` | O(min(len)) / O(len1 + len2) | |
| `dq.append`, `dq.appendleft`, `dq.pop`, `dq.popleft` | O(1) | `dq[i]` in the middle is O(n) |
| `heapq.heappush`, `heapq.heappop` | O(log n) | |
| `heapq.heapify(lst)`, `h[0]` | O(n), O(1) | `h[0]` peeks the minimum |
| `bisect.bisect_left` | O(log n) | but `bisect.insort` is O(n): the insert shifts |
| `str + str` | O(len of result) | strings are immutable: a new string every time |
| `"".join(parts)` | O(total length) | |
| `s[::-1]`, `s.split()`, `s.lower()`, `sorted(s)` | O(n), O(n), O(n), O(n log n) | each returns a new object |
| `Counter(iterable)` | O(n) | |

### Strings are immutable

```python
s = ""
for word in words:
    s += word            # may copy the whole string so far: O(n²) worst case

s = "".join(words)       # O(n): collect pieces, join once
```

CPython sometimes optimises `+=` in place, but don't rely on it. Build a list of pieces and join once at the end.

## Recursion uses stack space

Every recursive call keeps a stack frame alive until it returns. So **recursion depth is space**: depth `d` costs `O(d)` memory even if you never create a list.

```python
def total(nums: list[int], i: int = 0) -> int:
    if i == len(nums):
        return 0
    return nums[i] + total(nums, i + 1)    # depth n → O(n) stack space
```

Python's default recursion limit is about 1,000 frames, so `total(list(range(5000)))` raises `RecursionError`. Either rewrite it as a loop, or raise the limit with `sys.setrecursionlimit(10**6)` and say that you'd prefer the iterative version in production.

Stack space for common shapes:

- Recursive binary search: depth `log n`, so `O(log n)` space.
- DFS on a balanced tree: `O(log n)`. On a skewed tree (effectively a linked list): `O(n)`.
- Naive `fib`: `O(2ⁿ)` time but only `O(n)` space, because only one root-to-leaf path is on the stack at a time.

:::warning[Slicing inside recursion]
`total(nums[1:])` looks innocent, but every call copies the rest of the list: `O(n²)` time and memory. Pass an index (`i + 1`) or a pair of bounds instead of a slice.
:::

## Read the constraints to find the target

LeetCode lists constraints such as `1 <= nums.length <= 10^5`. That line tells you the complexity of the intended solution. Python manages very roughly 10⁷ simple operations per second, so aim for at most about 10⁷–10⁸ steps.

| Input size `n` up to | Target complexity | Typical tools |
|---|---|---|
| ~10 | O(n!) or O(2ⁿ · n) | permutations, backtracking |
| ~20 | O(2ⁿ) | subsets, bitmasks |
| ~500 | O(n³) | triple loops, some DP |
| ~5,000 | O(n²) | nested loops, 2-D DP |
| ~10⁵ to 10⁶ | O(n log n) or O(n) | sorting, hashing, two pointers, sliding window, heaps |
| 10⁹ and above | O(log n) or O(1) | binary search, maths |

Example: `n ≤ 10^5` means `O(n²)` is about 10¹⁰ steps, far too slow. You need `O(n log n)` or better, so start thinking about sorting, hash maps, two pointers or a sliding window.

Look at the **value** ranges too. If values go up to 10⁹ and the question asks for "the minimum X such that…", that hints at binary search over the answer.

## How to approach a new problem

Use the same seven steps every time, in practice and in interviews:

```mermaid
flowchart LR
  A["1. Clarify"] --> B["2. Examples"] --> C["3. Brute force"] --> D["4. Optimise"] --> E["5. Code"] --> F["6. Test"] --> G["7. Complexity"]
```

1. **Clarify.** Restate the problem in your own words. Ask about input size, empty input, duplicates, negatives, whether it's sorted, and what to return when there's no answer.
2. **Examples.** Write one normal example and one or two edge cases by hand, with the expected output. Solving one by hand often shows you the algorithm.
3. **Brute force.** Say the obvious solution and its complexity, even if it's slow. It proves you understand the problem and gives you a fallback.
4. **Optimise.** Compare the brute force with the target from the constraints, and ask the questions below.
5. **Code.** Clear names, small helpers, narrate as you type.
6. **Test.** Trace the *code* (not your intention) on the small example, then the edge cases.
7. **Complexity.** State time and space, and why.

Questions that unlock the optimisation:

- What work does the brute force **repeat**? Could a dict or set remember it? → [Arrays and hashing](pattern:arrays-hashing)
- Is the input **sorted**, or would sorting help? → [Two pointers](pattern:two-pointers), [Binary search](pattern:binary-search)
- Is it about a **contiguous** subarray or substring? → [Sliding window](pattern:sliding-window), prefix sums
- Do I need the **most recent unmatched** thing? → [Stack](pattern:stack)
- Is the answer **monotonic** ("if X works, anything bigger works")? → binary search on the answer
- Do I need the **k smallest / largest** repeatedly? → [Heap](pattern:heap-priority-queue)

Edge cases to test every time: empty input, one element, all elements equal, negatives and zero, duplicates, already sorted or reverse sorted, `k = 0` or `k` larger than `n`.

### Spending your 25 minutes

| Minutes | What to do |
|---|---|
| 0–3 | Read, clarify, write two examples by hand |
| 3–8 | Say the brute force and its complexity |
| 8–15 | Hunt for the optimisation with the questions above |
| 15–23 | Code it |
| 23–25 | Trace one example and the edge cases |

Stuck at 25 minutes? Stop. Watch NeetCode's explanation on the problem page, then write the **key insight** in your log as one sentence. Tomorrow, solve it again from scratch without looking.

## Thinking out loud

Interviewers grade your process as much as your code. Five silent minutes reads as "stuck". Narrate what you're trying, why, and what you've ruled out. Use the seven steps as your script.

:::interview[Narrating a problem from scratch]
Problem: given a list of log entries `(user_id, timestamp)`, return the user with the most entries.

"Let me restate it: I get a list of tuples and return the user_id that appears most often. Can the list be empty? And on a tie, can I return any of the tied users? OK.

The brute force is: for each distinct user, scan the whole list and count. That's O(n²) when most users are distinct.

I can do it in one pass instead: a dictionary from user to count, then take the max. That's O(n) time and O(u) space for u distinct users. With n up to 10^5 that's comfortably fast.

Let me code it, then trace the example. Edge cases: empty list returns None, and a single entry returns that user. Final answer: O(n) time, O(u) space."
:::

## Python idioms for interviews

### Counting and grouping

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

### Heaps: `heapq` is a min-heap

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

### Sorting with a key

```python
people = [("asha", 31), ("ravi", 25), ("meera", 31)]
sorted(people, key=lambda p: (-p[1], p[0]))
# [('asha', 31), ('meera', 31), ('ravi', 25)]  age descending, then name
```

### Loops without index bugs

```python
for i, x in enumerate(nums):       # index and value together
    ...
for a, b in zip(xs, ys):           # walk two sequences in step
    ...
for a, b in zip(nums, nums[1:]):   # adjacent pairs (the slice copies: O(n) extra)
    ...
```

### Small things that save time

```python
best = float("inf")          # "nothing yet" for a minimum; float("-inf") for a maximum
best = min(best, 42)

q, r = divmod(17, 5)         # (3, 2)
ord("c") - ord("a")          # 2: letter → 0–25 index
rev = s[::-1]                # O(n) copy, fine once, costly inside a loop
key = tuple(sorted_list)     # lists can't be dict keys; tuples can
```

:::tip[Integer division]
`//` floors toward negative infinity: `-7 // 2` is `-4`. When a problem says "truncate toward zero", use `int(a / b)` instead.
:::

## Check yourself

:::question[What is the cost of `x in my_list` compared with `x in my_set`?]
`x in my_list` is a linear scan, O(n). `x in my_set` is a hash lookup, O(1) on average. Converting a list to a set costs O(n) once, which pays off as soon as you do more than a handful of lookups.
:::

:::question[Why is `list.append` O(1) if it sometimes copies the whole list?]
The list grows by a fixed fraction when it fills up, so copies get rarer as it grows. Over n appends, total copying is under about 2n steps, so the average (amortized) cost per append is O(1), even though a single append can be O(n).
:::

:::question[The constraints say `n <= 10^5`. What complexity should you aim for, and what does that rule out?]
Aim for O(n log n) or O(n). O(n²) would be about 10¹⁰ steps, far too slow in Python. So think sorting, hash maps, two pointers, sliding window, heaps or binary search, not nested loops.
:::

:::question[A recursive function goes n levels deep but creates no lists. What is its space complexity?]
O(n). Each pending call holds a stack frame, so depth is space. In Python, about 1,000 levels also hits the default recursion limit, so deep recursion may need an iterative rewrite.
:::

:::question[Why is building a string with `+=` in a loop a bad idea, and what should you do instead?]
Strings are immutable, so each `+=` can copy everything built so far, giving O(n²) in the worst case. Append pieces to a list and call `"".join(pieces)` once at the end, which is O(n).
:::

:::question[What is the overall complexity of sorting a list and then scanning it once?]
O(n log n + n), which simplifies to O(n log n). The sort dominates; keep only the biggest term.
:::

:::question[How do you get a max-heap in Python?]
`heapq` only provides a min-heap. Push negated values (`heappush(h, -x)`) and negate again when you pop (`-heappop(h)`). For tuples, negate the field you sort by.
:::

:::question[What are the seven steps for approaching a new problem?]
Clarify, examples, brute force (with its complexity), optimise, code, test by tracing the code on examples and edge cases, then state the time and space complexity. Narrate every step out loud.
:::
