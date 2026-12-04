---
title: 1-D Dynamic Programming
summary: Turn a brute-force recursion into memoisation, then a bottom-up table, then O(1) space, and apply a five-step DP recipe to the common 1-D patterns, in Python.
week: 15
order: 15
minutes: 28
tags: [dsa, dynamic-programming, memoization, recursion, python]
---

Dynamic programming sounds scary, but it's one idea: **write the brute-force recursion, notice it solves the same subproblems again and again, and store each answer the first time.** Everything else (tables, loop order, space tricks) is housekeeping on top of that.

"1-D" means the state is a single number, usually an index `i` into the input or an amount `t`, so the table is a single list.

## How to recognise it

- **"How many ways…"**, **"minimum/maximum cost/score/length…"**, **"is it possible to…"**.
- At each step you make a **choice** (take or skip, which piece, which coin), and the choice **affects what's possible later**.
- Your brute-force recursion **recomputes the same arguments** (draw the recursion tree and look for repeats).
- A greedy idea failed on a small counter-example (see [greedy](pattern:greedy)).
- Constraints like n ≤ 10³ to 10⁴, so O(n) or O(n²) is expected and exponential isn't.

## From recursion to DP, in four steps

We'll use the **Tribonacci** numbers (LeetCode 1137): `T(0) = 0`, `T(1) = T(2) = 1`, and `T(n) = T(n−1) + T(n−2) + T(n−3)`.

### Step 1: plain recursion

```python
def trib(n):
    if n == 0:
        return 0
    if n <= 2:
        return 1
    return trib(n - 1) + trib(n - 2) + trib(n - 3)
```

It's correct, but each call branches three ways, so it's about O(3ⁿ). The tree shows why. `T(3)` is solved twice and `T(2)` four times, and it gets exponentially worse as n grows:

```mermaid
flowchart TD
  A["T(5)"] --> B["T(4)"]
  A --> C["T(3)"]
  A --> D["T(2)"]
  B --> E["T(3)"]
  B --> F["T(2)"]
  B --> G["T(1)"]
  C --> H["T(2)"]
  C --> I["T(1)"]
  C --> J["T(0)"]
  E --> K["T(2)"]
  E --> L["T(1)"]
  E --> M["T(0)"]
```

**Overlapping subproblems** (the same call repeated) plus **optimal substructure** (the answer is built from answers to smaller versions) is exactly when DP applies.

### Step 2: memoisation (top-down)

Cache each result the first time it's computed. In Python, one decorator does it:

```python
from functools import cache

@cache
def trib(n):
    if n == 0:
        return 0
    if n <= 2:
        return 1
    return trib(n - 1) + trib(n - 2) + trib(n - 3)
```

Now each `n` is computed once: **O(n) time, O(n) space** (cache plus recursion depth). This is often the fastest way to a correct answer in an interview: write the recursion, add `@cache`.

:::tip[@cache on LeetCode]
Define the cached function **inside** the method, so each test case gets a fresh cache, and pass only hashable arguments (ints, strings, tuples, not lists). If an argument never changes (like the input list), don't pass it at all; read it from the enclosing scope.
:::

### Step 3: tabulation (bottom-up)

Flip it around: fill a table from the base cases upward, so every value you need is already there.

```python
def tribonacci(n):
    dp = [0, 1, 1] + [0] * max(0, n - 2)   # dp[i] = T(i)
    for i in range(3, n + 1):
        dp[i] = dp[i - 1] + dp[i - 2] + dp[i - 3]
    return dp[n]
```

```text
i      0  1  2  3  4  5  6
dp[i]  0  1  1  2  4  7  13
```

It's still O(n) time and space, but there's no recursion, so no recursion-limit risk for large n.

### Step 4: space optimisation

`dp[i]` only reads the previous three values, so keep three variables instead of a list:

```python
def tribonacci(n):
    a, b, c = 0, 1, 1                 # T(i), T(i+1), T(i+2)
    for _ in range(n):
        a, b, c = b, c, a + b + c     # slide the window forward
    return a
```

**O(n) time, O(1) space.** Only do this step once the table version is correct. It's an optimisation, not where you start.

::video{id="oBt53YbR9Kk" title="Dynamic Programming - Learn to Solve Algorithmic Problems & Coding Challenges — freeCodeCamp.org"}

Alvin's course (in JavaScript) is the best visual explanation of memoisation and tabulation around. Watch the Fibonacci and grid-traveller sections and the memoisation recipe first. Later sections ("bestSum", "canConstruct") are close cousins of [Coin Change](problem:coin-change) and [Word Break](problem:word-break), so save those until after you've attempted them.

## The DP recipe

Answer these five questions **in words** before writing code. They're the whole design.

1. **State:** what does `dp[i]` mean? Write the sentence, for example "the max points I can earn from questions `i` onward".
2. **Transition:** how is `dp[i]` built from smaller states? This is where the choices go (`max`, `min`, `+`).
3. **Base cases:** the smallest states, which you know without computing.
4. **Order:** compute states so that dependencies are already done (left to right if `dp[i]` reads `dp[i−1]`, right to left if it reads `dp[i+1]`).
5. **Answer:** which state holds the final answer: `dp[n]`, `dp[0]`, or `max(dp)`?

If you're stuck on the state, ask: **"what do I need to know about the past (or future) to make the next decision?"** That's your state.

## Pattern 1: Fibonacci-like

`dp[i]` depends on a **fixed number of previous states** (Tribonacci above). Look for "you can move 1 or 2 steps", "each position depends on the last k positions". These almost always reduce to O(1) space.

## Pattern 2: take or skip

At each item, choose to **take** it (gain something, but with consequences for what's allowed next) or **skip** it.

### Worked example 1: Solving Questions With Brainpower (LeetCode 2140)

`questions[i] = [points, brainpower]`. Go through the questions in order. Solving question `i` earns `points` but forces you to skip the next `brainpower` questions. Skipping it costs nothing. Maximise the points.

1. **State:** `dp[i]` = the max points from questions `i..n−1`.
2. **Transition:** `dp[i] = max(dp[i + 1], points + dp[i + brainpower + 1])`, meaning skip it or take it. An index past the end counts as 0.
3. **Base:** `dp[n] = 0`, since there are no questions left.
4. **Order:** `dp[i]` reads larger indexes, so go **right to left**.
5. **Answer:** `dp[0]`.

```python
def mostPoints(questions):
    n = len(questions)
    dp = [0] * (n + 1)                          # dp[n] = 0
    for i in range(n - 1, -1, -1):
        points, skip = questions[i]
        take = points + dp[min(n, i + skip + 1)]
        dp[i] = max(dp[i + 1], take)            # skip it, or take it
    return dp[0]
```

Dry run: `questions = [[3,2],[4,3],[4,4],[2,5]]`.

```text
i   points  skip   skip it: dp[i+1]   take it: points + dp[...]   dp[i]
4   -       -      -                  -                           0
3   2       5      dp[4] = 0          2 + dp[4] = 2               2
2   4       4      dp[3] = 2          4 + dp[4] = 4               4
1   4       3      dp[2] = 4          4 + dp[4] = 4               4
0   3       2      dp[1] = 4          3 + dp[3] = 5               5
answer dp[0] = 5   (solve questions 0 and 3)
```

O(n) time, O(n) space. Because the jump length varies, you can't shrink this one to a few variables.

## Pattern 3: unbounded choices (knapsack-ish)

You build up a **target amount** using items you can reuse as often as you like. The state is the amount, and the transition tries every item as the **last** one used.

### Worked example 2: Combination Sum IV (LeetCode 377)

Given distinct positive `nums` and a `target`, count the **ordered** sequences that sum to `target` (so `1+2` and `2+1` are different).

1. **State:** `dp[t]` = the number of ordered sequences summing to `t`.
2. **Transition:** the last number is some `x` in `nums`, and before it is any sequence summing to `t − x`. So `dp[t] = sum(dp[t − x] for x in nums if x <= t)`.
3. **Base:** `dp[0] = 1`, the empty sequence. (It's 1, not 0, because it's what a sequence ending exactly at `t` builds on.)
4. **Order:** small `t` to large.
5. **Answer:** `dp[target]`.

```python
def combinationSum4(nums, target):
    dp = [1] + [0] * target                     # one way to make 0: choose nothing
    for t in range(1, target + 1):
        for x in nums:
            if x <= t:
                dp[t] += dp[t - x]              # x is the last number
    return dp[target]
```

Dry run: `nums = [1, 2, 3]`, `target = 4`.

```text
t   dp[t-1]  dp[t-2]  dp[t-3]   dp[t]
0   -        -        -         1
1   1        -        -         1
2   1        1        -         2
3   2        1        1         4
4   4        2        1         7
```

O(target × len(nums)) time, O(target) space.

:::note[Same shape, different questions]
- Want the **fewest** items instead of the number of sequences? It's the same states and the same "last item" idea, with a different way to combine and a different value for "impossible". Work out which in Coin Change.
- Want **combinations** (where `1+2` equals `2+1`)? Swap the loops: put items on the outside and amounts on the inside. Each item is then considered once, in a fixed order.
:::

## Pattern 4: string partition

Split a string into pieces where each piece must be valid (a dictionary word, a palindrome, a valid code). The state is a **position in the string**. The transition tries every possible **next piece** starting there.

### Worked example 3: Extra Characters in a String (LeetCode 2707)

Break `s` into non-overlapping dictionary words. Characters not covered by any word are "extra". Minimise the extra characters.

1. **State:** `dp[i]` = the min extra characters in the suffix `s[i:]`.
2. **Transition:** either `s[i]` is extra (`1 + dp[i + 1]`), or a dictionary word `s[i:j]` starts here (`dp[j]`). Take the min over all options.
3. **Base:** `dp[n] = 0`, the empty suffix.
4. **Order:** right to left.
5. **Answer:** `dp[0]`.

```python
def minExtraChar(s, dictionary):
    words = set(dictionary)
    n = len(s)
    dp = [0] * (n + 1)                          # dp[n] = 0
    for i in range(n - 1, -1, -1):
        dp[i] = 1 + dp[i + 1]                   # s[i] is an extra character
        for j in range(i + 1, n + 1):
            if s[i:j] in words:
                dp[i] = min(dp[i], dp[j])       # s[i:j] is a word: jump past it
    return dp[0]
```

Dry run: `s = "leetscode"`, `dictionary = ["leet", "code", "leetcode"]`.

```text
i  char  1 + dp[i+1]   word starting at i        dp[i]
9  -     -             -                         0
8  e     1             -                         1
7  d     2             -                         2
6  o     3             -                         3
5  c     4             "code" -> dp[9] = 0       0
4  s     1             -                         1
3  t     2             -                         2
2  e     3             -                         3
1  e     4             -                         4
0  l     5             "leet" -> dp[4] = 1       1
answer dp[0] = 1  ("leet" + extra "s" + "code")
```

O(n³) time in the worst case (O(n²) start/end pairs, each slice costing O(n)), O(n) space. That's fine for n ≤ 50. A [trie](pattern:tries) removes the slicing cost.

## Pattern 5: LIS-style, O(n²)

`dp[i]` = the best answer for a sequence that **ends at element `i`**. To compute it, look back at **every** earlier `j` that can come before `i`. The final answer is `max(dp)`, because the best sequence can end anywhere.

### Worked example 4: Largest Divisible Subset (LeetCode 368)

Return the largest subset where, for every pair, one divides the other.

After **sorting**, divisibility chains: if `a | b` and `b | c`, then `a | c`. So a valid subset is a chain where each element divides the next, and you only need to check the **last** element of a chain.

1. **State:** `dp[i]` = the length of the longest chain ending at `nums[i]`.
2. **Transition:** `dp[i] = 1 + max(dp[j])` over `j < i` with `nums[i] % nums[j] == 0` (or 1 if there's no such j).
3. **Base:** every `dp[i]` starts at 1, the element alone.
4. **Order:** left to right.
5. **Answer:** `max(dp)`. Since the problem asks for the subset itself, also store `parent[i]` and walk back.

```python
def largestDivisibleSubset(nums):
    nums.sort()
    n = len(nums)
    dp = [1] * n                     # dp[i] = longest chain ending at nums[i]
    parent = [-1] * n                # previous index in that chain
    for i in range(n):
        for j in range(i):
            if nums[i] % nums[j] == 0 and dp[j] + 1 > dp[i]:
                dp[i] = dp[j] + 1
                parent[i] = j
    i = max(range(n), key=lambda k: dp[k])    # where the best chain ends
    out = []
    while i != -1:
        out.append(nums[i])
        i = parent[i]
    return out[::-1]
```

Dry run: `nums = [3, 4, 16, 8]`, sorted to `[3, 4, 8, 16]`.

```text
i  nums[i]  divisible by earlier          dp[i]  parent
0  3        -                             1      -1
1  4        3? no                         1      -1
2  8        3? no   4? yes (dp 1)         2      1
3  16       3? no   4? yes  8? yes (dp 2) 3      2
best ends at i=3 -> 16 -> 8 -> 4 -> answer [4, 8, 16]
```

O(n²) time, O(n) space. Reconstructing via `parent` is a standard trick whenever the problem asks "which ones?" rather than "how many?".

## Complexity at a glance

| Pattern | States | Work per state | Time | Space (optimised) |
|---|---|---|---|---|
| Fibonacci-like | n | O(1) | O(n) | O(1) |
| Take or skip | n | O(1) | O(n) | O(n), or O(1) with fixed jumps |
| Unbounded (amount) | target | O(items) | O(target · items) | O(target) |
| String partition | n | O(n) pieces | O(n²) to O(n³) | O(n) |
| LIS-style | n | O(n) look-back | O(n²) | O(n) |

The general rule: **time = number of states × work per state.** Say that sentence in interviews.

## Common bugs

:::warning[DP traps]
- **Wrong base case:** counting problems usually need `dp[0] = 1` (one way to do nothing). Min problems need infinity for "impossible", not 0.
- **Off-by-one table size:** if the answer is `dp[n]`, the list needs `n + 1` slots.
- **Wrong iteration order:** reading `dp[i + 1]` while looping left to right reads a value that hasn't been computed yet (it's still 0).
- **`@cache` with a list argument** raises `TypeError: unhashable type: 'list'`. Pass indexes, or convert to a tuple.
- **A module-level `@cache` on LeetCode** keeps results from the previous test case. Define it inside the method.
- **Deep recursion with memoisation** (n around 10⁴ or more) can hit Python's recursion limit. Switch to the bottom-up table.
- **Space-optimising too early** and losing track of which variable is which. Get the table right first.
:::

## How to say it in an interview

:::interview[Narrating a DP solution]
"The brute force tries both choices at every index, which is exponential, but the same suffix gets solved many times, so this is DP. My state is dp[i], the best answer for the suffix starting at i. At index i I either skip, giving dp[i + 1], or take it, giving the points plus dp at wherever I land next, and I take the max. The base case is dp[n] = 0, an empty suffix. Since dp[i] depends on larger indexes, I'll fill the table from right to left and return dp[0]. There are n states with O(1) work each, so it's O(n) time and O(n) space. If the dependencies were only the next one or two states, I could reduce it to O(1) space with a couple of variables."
:::

## Problems in your plan

- [Climbing Stairs](problem:climbing-stairs): Fibonacci-like. How many ways are there to arrive at step i?
- [Min Cost Climbing Stairs](problem:min-cost-climbing-stairs): Fibonacci-like with min. Be careful about where the "top" is.
- [House Robber](problem:house-robber): take or skip with adjacent houses.
- [House Robber II](problem:house-robber-ii): take or skip on a circle. How can you reduce it to the straight-line version you already solved?
- [Coin Change](problem:coin-change): the unbounded shape, but minimising. Handle amounts that can't be reached.
- [Decode Ways](problem:decode-ways): string partition where each piece is 1 or 2 characters. `'0'` is the trap.
- [Word Break](problem:word-break): string partition with a yes or no answer. Can `s[i:]` be split?
- [Longest Increasing Subsequence](problem:longest-increasing-subsequence): LIS-style O(n²). An O(n log n) follow-up exists.
- Stretch: [Palindromic Substrings](problem:palindromic-substrings) and [Longest Palindromic Substring](problem:longest-palindromic-substring): expand around each centre (DP-adjacent).
- Stretch: [Maximum Product Subarray](problem:maximum-product-subarray): Kadane-style, carrying both the max and the min ending here.
- Stretch: [Partition Equal Subset Sum](problem:partition-equal-subset-sum): 0/1 knapsack. Track which sums are reachable, using each number once.

## Check yourself

:::question[What two properties mean a problem can be solved with DP?]
Overlapping subproblems: the brute-force recursion solves the same subproblem many times. Optimal substructure: the answer can be built from answers to smaller subproblems. Memoisation exploits the first, and the transition expresses the second.
:::

:::question[What are the five steps of the DP recipe?]
State (what `dp[i]` means, in words), transition (how `dp[i]` is built from smaller states), base cases, order of computation (so dependencies are ready), and which state holds the final answer.
:::

:::question[How do memoisation and tabulation differ?]
Memoisation is top-down: keep the recursion and cache results (for example with `@cache`), computing only the states that are actually reached. Tabulation is bottom-up: fill a table from the base cases in dependency order with loops, which avoids recursion limits and makes space optimisation easier. Both are usually the same Big-O.
:::

:::question[When can you reduce a 1-D DP table to O(1) space?]
When `dp[i]` depends only on a fixed number of nearby states, such as `dp[i−1]` and `dp[i−2]`. Keep just those values in variables and slide them forward. If the dependency jumps a variable distance (like `dp[i + brainpower + 1]`), you need the whole table.
:::

:::question[How do you estimate the time complexity of a DP solution?]
Number of states × work per state. For example, `dp[t]` for every amount up to the target, trying every item, is O(target × items). LIS-style DP has n states, each looking back over up to n earlier elements, so it's O(n²).
:::

:::question[Why is the base case dp[0] = 1 in "count the ways" problems?]
There's exactly one way to make nothing: choose nothing. Every complete way of reaching t ends by adding a last item to a way of reaching a smaller amount. When that smaller amount is 0, the empty choice must count as 1, or nothing would ever be counted.
:::

:::question[What Python pitfalls come with @cache on LeetCode?]
Arguments must be hashable, so lists raise `TypeError` (use indexes or tuples). A cache defined at module level persists across test cases, so define the cached function inside the method. Deep recursion can hit the recursion limit, so switch to tabulation for large n.
:::

:::question[In LIS-style DP, why is the answer max(dp) rather than dp[n−1]?]
`dp[i]` is defined as the best sequence ending exactly at index i, and the overall best sequence can end at any index, not necessarily the last one.
:::
