---
title: Backtracking
summary: Generate subsets, combinations and permutations with one choose, explore, un-choose template, handle duplicates and pruning, and backtrack on grids, in Python.
week: 11
order: 10
minutes: 22
tags: [dsa, backtracking, recursion, dfs, combinatorics, python]
---

Backtracking is **DFS over a tree of decisions.** You build a candidate answer one choice at a time. When the candidate is complete, you record it. When it can't possibly work, you give up on that branch early. Either way, you **undo your last choice** and try the next one.

It's brute force, but organised brute force: every possibility is explored exactly once, and pruning cuts off whole subtrees you can prove are useless.

:::tip[Spoiler guard]
The subsets and permutations templates are essentially the answers to Subsets (Monday) and Permutations (Wednesday). For an honest 25-minute attempt, either try those problems before reading "Three templates", or read it now and rebuild the code from the decision tree on the day without looking back.
:::

## How to recognise it

- The output is **"all"** of something: all subsets, combinations, permutations, partitions, valid strings, placements.
- "Find **any** arrangement that satisfies these constraints" (N-Queens, Sudoku, a word in a grid).
- **Small inputs:** n ≤ 10 to 20 is a strong hint that exponential time is expected.
- The output itself is exponential in size, so no algorithm can be faster than listing it.

If the question asks for the **count** or **best** value rather than the list, and subproblems repeat, it's probably [dynamic programming](pattern:dp-1d) instead.

## The template: choose, explore, un-choose

```python
def solve(inputs):
    results, path = [], []

    def backtrack(start):                     # start (or index) = where choices begin
        if is_complete(path):                 # goal
            results.append(path[:])           # COPY: path keeps changing
            return
        for choice in candidates(start):
            if not is_valid(choice, path):    # constraint: prune
                continue
            path.append(choice)               # choose
            backtrack(next_start(choice))     # explore
            path.pop()                        # un-choose

    backtrack(0)
    return results
```

Answer three questions before you code. They're the "three keys" from the video below:

1. **Choice:** what decision do I make at each level?
2. **Constraints:** when is a partial path already invalid, so I can stop?
3. **Goal:** when is a path a complete answer?

::video{id="Zq4upTEaQyM" title="The Backtracking Blueprint: The Legendary 3 Keys To Backtracking Algorithms — Back To Back SWE"}

## The decision tree

Here's every combination of 2 numbers from `1..4`. Each node is the current `path`, each edge is one `append`, and returning up an edge is the `pop`.

```mermaid
flowchart TD
  R["[]"] --> A["[1]"]
  R --> B["[2]"]
  R --> C["[3]"]
  R --> D["[4] pruned: nothing left to pair with"]
  A --> A2["[1,2] keep"]
  A --> A3["[1,3] keep"]
  A --> A4["[1,4] keep"]
  B --> B3["[2,3] keep"]
  B --> B4["[2,4] keep"]
  C --> C4["[3,4] keep"]
```

Two observations do most of the work:

- **Starting each loop at `start`** (not 0) means you only pick numbers bigger than the last one. That's why `[2,1]` never appears, so order doesn't create duplicates.
- **Pruning** removes the `[4]` branch before it's explored: it needs one more number and none are left.

## Three templates: subsets, combinations, permutations

### Subsets: every node is an answer

```python
def subsets(nums):
    res, path = [], []

    def backtrack(start):
        res.append(path[:])                   # record at EVERY node
        for i in range(start, len(nums)):
            path.append(nums[i])
            backtrack(i + 1)                  # later elements only
            path.pop()

    backtrack(0)
    return res
```

### Combinations: only paths of size k are answers

```python
def combine(n, k):
    res, path = [], []

    def backtrack(start):
        if len(path) == k:                    # goal
            res.append(path[:])
            return
        need = k - len(path)
        for x in range(start, n - need + 2):  # prune: leave room for the rest
            path.append(x)
            backtrack(x + 1)
            path.pop()

    backtrack(1)
    return res
```

The bound `n - need + 2` says: if I pick `x`, the numbers `x..n` must still cover the `need` slots left. Without it the code is still correct, just slower. It explores branches like `[4]` and then finds nothing.

### Permutations: order matters, so track what's used

```python
def permute(nums):
    res, path = [], []
    used = [False] * len(nums)

    def backtrack():
        if len(path) == len(nums):
            res.append(path[:])
            return
        for i in range(len(nums)):            # from 0 every time: order matters
            if used[i]:
                continue
            used[i] = True
            path.append(nums[i])
            backtrack()
            path.pop()
            used[i] = False                   # un-choose BOTH pieces of state

    backtrack()
    return res
```

| | Loop starts at | Records when | Number of answers |
|---|---|---|---|
| Subsets | `start` | every node | 2ⁿ |
| Combinations (size k) | `start` | `len(path) == k` | C(n, k) |
| Permutations | 0, skipping `used` | `len(path) == n` | n! |
| Reuse allowed (unlimited picks) | `start`, recurse with `i` instead of `i + 1` | target reached | depends |

## Handling duplicates: sort, then skip

If the input has repeated values, the templates above produce repeated answers. For example, subsets of `[1, 2, 2]` include `[1, 2]` twice: once with the first 2 and once with the second.

The fix: **sort**, so equal values sit next to each other, then **never pick the same value twice at the same tree level**.

For subset and combination style (start index):

```python
for i in range(start, len(nums)):
    if i > start and nums[i] == nums[i - 1]:
        continue                  # same value already tried at this level
    ...
```

`i > start` (not `i > 0`) is what makes it "same level". Picking the second 2 **deeper** in the tree, right after the first, is allowed, and that's how `[2, 2]` survives.

For permutation style (used array), the equivalent rule is: of a run of equal values, only use them **in order**.

```python
for i in range(len(nums)):
    if used[i]:
        continue
    if i > 0 and nums[i] == nums[i - 1] and not used[i - 1]:
        continue                  # an equal twin to the left hasn't been placed yet
    ...
```

This is Permutations II (LeetCode 47). On `[1, 1, 2]` it gives 3 results (`112, 121, 211`) instead of 6.

## Worked example 1: Combination Sum III (LeetCode 216), pruning

Find all combinations of **k distinct numbers from 1 to 9** that add up to **n**.

- **Choice:** the next number, bigger than the last one picked.
- **Constraints:** stop if the number is larger than what's left to reach. Because choices are increasing, every later number is larger too, so `break` rather than `continue`.
- **Goal:** `k` numbers picked and the remainder is exactly 0.

```python
def combinationSum3(k, n):
    res, path = [], []

    def backtrack(start, remaining):
        if len(path) == k:
            if remaining == 0:
                res.append(path[:])
            return                            # k numbers used: stop either way
        for x in range(start, 10):
            if x > remaining:
                break                         # sorted choices: the rest are bigger too
            path.append(x)
            backtrack(x + 1, remaining - x)
            path.pop()

    backtrack(1, n)
    return res
```

Dry run for `k = 3, n = 7`:

```mermaid
flowchart TD
  R["[] rem 7"] --> A["[1] rem 6"]
  R --> B["[2] rem 5"]
  R --> C["[3] rem 4"]
  A --> A2["[1,2] rem 4"]
  A --> A3["[1,3] rem 3"]
  A2 --> A23["[1,2,3] rem 1: size 3, fail"]
  A2 --> A24["[1,2,4] rem 0: keep"]
  A3 --> A3x["next is 4 > 3: break"]
  B --> B3["[2,3] rem 2"]
  B3 --> B3x["next is 4 > 2: break"]
  C --> C4["[3,4] rem 0, size 2: next is 5 > 0, break"]
```

```text
path        remaining   what happens
[1]         6           try 2..6
[1,2]       4           try 3, 4; at 5 > 4 -> break
[1,2,3]     1           size 3 but remaining != 0 -> discard
[1,2,4]     0           size 3 and remaining 0 -> record [1,2,4]
[1,3]       3           4 > 3 -> break immediately
[1,4] ...   2, 1, 0     each breaks immediately (next number too big)
[2] ...                 [2,3] rem 2 -> break; [2,4], [2,5] dead
[3]         4           [3,4] rem 0 but only 2 numbers -> 5 > 0, break
[4] .. [7]              too big to finish with 2 more increasing numbers
result: [[1, 2, 4]]
```

Without pruning this explores all C(9, 3) = 84 triples. With the `break`, it explores a few dozen nodes.

## Worked example 2: Path with Maximum Gold (LeetCode 1219), grid backtracking

A grid holds gold amounts (0 means empty). You may start and stop at any cell with gold, move up, down, left or right, never step on a 0, and never visit a cell twice in one path. Return the most gold you can collect.

On a grid the "path" is the set of visited cells. The **choose / un-choose** step becomes **mark visited / restore**:

```python
def getMaximumGold(grid):
    rows, cols = len(grid), len(grid[0])

    def dfs(r, c):
        if r < 0 or c < 0 or r == rows or c == cols or grid[r][c] == 0:
            return 0
        gold = grid[r][c]
        grid[r][c] = 0                          # choose: mark visited
        best = 0
        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            best = max(best, dfs(r + dr, c + dc))   # explore
        grid[r][c] = gold                       # un-choose: restore
        return gold + best

    return max(dfs(r, c) for r in range(rows) for c in range(cols))
```

Setting the cell to 0 reuses the existing "can't step on 0" check as the visited check, so no extra set is needed. Restoring it is essential: other starting cells need the original grid.

Dry run on `[[0,6,0],[5,8,7],[0,9,0]]`, starting at 9:

```text
dfs(9)  mark 9 -> try neighbours
  dfs(8)  mark 8 -> neighbours 6, 5, 7, and 9 (now 0)
    dfs(6) -> 6 (its only gold neighbour, 8, is marked)
    dfs(5) -> 5
    dfs(7) -> 7
  best = 7 -> restore 8 -> return 8 + 7 = 15
restore 9 -> return 9 + 15 = 24
```

Max over all starts = **24** (9 → 8 → 7).

## Complexity

Backtracking is exponential, so be ready to explain where the number comes from: **(number of nodes in the decision tree) × (work per node)**.

| Problem shape | Time | Why |
|---|---|---|
| Subsets of n | O(n · 2ⁿ) | 2ⁿ answers, O(n) to copy each |
| Combinations C(n, k) | O(k · C(n, k)) | C(n, k) answers, copy of size k |
| Permutations of n | O(n · n!) | n! answers, copy of size n |
| Grid path of length L | O(R · C · 3^L) | each step has at most 3 new directions |

Extra space is the recursion depth plus `path`: O(n), or O(L) on a grid, not counting the output.

## Common bugs

:::warning[Backtracking traps]
- **`res.append(path)` instead of `res.append(path[:])`.** Every saved answer is the same list object, which ends up empty after all the pops.
- **Forgetting to un-choose:** no `pop()`, `used[i]` never reset, or a grid cell never restored. Later branches see stale state.
- **`backtrack(start + 1)` instead of `backtrack(i + 1)`.** That lets earlier elements be reused out of order and produces duplicates.
- **Duplicate skip with `i > 0` instead of `i > start`.** That also skips valid answers that reuse an equal value deeper in the tree.
- **Skipping duplicates without sorting first,** so equal values aren't adjacent.
- **An early `return` between mark and restore** on a grid, which leaves the cell marked forever.
:::

:::tip[Strings don't need un-choosing]
If the path is a string, passing `path + ch` into the recursion creates a new string for each branch, so there's nothing to undo. It costs O(L) per step, which is fine for short outputs, like phone-letter combinations.
:::

## How to say it in an interview

:::interview[Narrating a backtracking solution]
"We need every valid combination, so the output itself is exponential and I'll use backtracking. The choice at each level is which number to add next; I'll only take numbers after the last one so I don't generate the same set in two orders. The constraint is the running sum: once it exceeds the target, every later number is bigger, so I can break out of the loop. The goal is reaching the target exactly. I'll append, recurse, then pop to undo, and I'll copy the path when I record it. Time is exponential, roughly the number of nodes in the decision tree times the copy cost, and extra space is O(depth) for the recursion."
:::

## Problems in your plan

- [Subsets](problem:subsets): the subsets template. Every node of the decision tree is an answer.
- [Combination Sum](problem:combination-sum): the combinations shape, but a number can be reused. Which index do you recurse with?
- [Permutations](problem:permutations): the `used[]` template (or swap-based).
- [Subsets II](problem:subsets-ii): subsets plus sort and skip at the same level.
- [Word Search](problem:word-search): grid backtracking with mark and restore; prune on the first wrong letter.
- [Letter Combinations of a Phone Number](problem:letter-combinations-of-a-phone-number): one level per digit; the choices are that digit's letters.
- Stretch: [Combination Sum II](problem:combination-sum-ii): each number used once, with duplicates in the input. Sort, skip, and break.
- Stretch: [Palindrome Partitioning](problem:palindrome-partitioning): the choice is where the next cut goes; recurse only if the piece is a palindrome.
- Revisit: [Generate Parentheses](problem:generate-parentheses) (week 5): backtracking where the open and close counts are the constraints.

## Check yourself

:::question[What are the three steps of the backtracking template?]
Choose (append the choice and update any state, such as marking it used), explore (recurse), un-choose (pop and restore that state). Undoing the choice lets the same `path` object be reused for the next branch.
:::

:::question[Why must you append path[:] rather than path to the results?]
`path` is one list that keeps being modified. Appending it stores a reference, so every saved answer would be the same object, which ends up empty after all the pops. `path[:]` (or `list(path)`) stores a snapshot.
:::

:::question[How do the subsets, combinations and permutations templates differ?]
Subsets loop from `start` and record at every node. Combinations loop from `start` and record only when the path has k items. Permutations loop from 0 every time, skip indexes marked in a `used` array, and record when the path has all n items.
:::

:::question[How do you avoid duplicate answers when the input has repeated values?]
Sort the input so equal values are adjacent. In start-index templates, skip `nums[i]` when `i > start` and `nums[i] == nums[i - 1]`, so the same value isn't tried twice at the same tree level. In permutations, skip an element when its equal left neighbour hasn't been used yet.
:::

:::question[When can you use break instead of continue while pruning?]
When the candidates are sorted and the constraint gets worse as candidates grow. For example, if the current number already exceeds the remaining target, every later number does too, so the whole rest of the loop can be skipped.
:::

:::question[What is the time complexity of generating all permutations of n items, and why?]
O(n · n!). There are n! permutations (leaves of the decision tree), and copying each one into the results costs O(n). The recursion depth, and so the extra space, is O(n), not counting the output.
:::

:::question[In grid backtracking, why must you restore a cell after exploring from it?]
Marking the cell prevents reusing it within the current path. But other paths, from other starting cells or other branches, may legitimately pass through it. If you don't restore it, those paths see a blocked cell and the answer is wrong.
:::
