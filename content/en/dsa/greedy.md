---
title: Greedy
summary: Recognise when a locally best choice is safe, justify it with an exchange argument, use running-best (Kadane-style) and furthest-reach scans, and spot when greedy fails and DP is needed.
week: 14
order: 14
minutes: 20
tags: [dsa, greedy, kadane, sorting, python]
---

A greedy algorithm makes the choice that looks best **right now** and never goes back to reconsider it. When it works, it's usually the simplest and fastest solution: one sort and one pass, O(n log n) or O(n).

The hard part isn't the code. It's **knowing the greedy choice is safe**. This lesson gives you a way to convince yourself (and an interviewer), the common greedy shapes, and the warning signs that mean you need [dynamic programming](pattern:dp-1d) instead.

## How to recognise it

- An **optimisation** question (min or max) over choices that can be **ordered naturally**: by deadline, end time, size, cost or ratio.
- A natural "best next step": the smallest thing that fits, the earliest thing that finishes, the furthest you can reach.
- Large constraints (n up to 10⁵ or more) where O(n²) DP would be too slow, which hints that a linear or n log n idea exists.
- Each decision **doesn't change the options** left for later in a complicated way.

Greedy ideas are easy to invent and easy to get wrong, so always try to **break your greedy** with a small counter-example before coding it.

## Why a greedy choice can be safe: the exchange argument

Here's the standard intuition. Take any optimal solution. If it differs from your greedy choice at the first step, **swap** the greedy choice in. If the result is still valid and no worse, then some optimal solution starts with the greedy choice. Repeat the argument step by step, and greedy is optimal.

### Example: Assign Cookies (LeetCode 455)

Each child `i` has a greed factor `g[i]` and is content with any cookie of size `>= g[i]`. Each child gets at most one cookie. Maximise the number of content children.

**Greedy:** sort both lists. Serve the least greedy child first, with the **smallest cookie that satisfies them**.

```python
def findContentChildren(g, s):
    g.sort()
    s.sort()
    child = 0
    for cookie in s:                          # smallest cookies first
        if child < len(g) and cookie >= g[child]:
            child += 1                        # this cookie satisfies the next child
    return child
```

**Exchange argument:** suppose an optimal answer gives the least greedy child a bigger cookie than necessary. Swap it for the smallest sufficient cookie. That child is still content, and the bigger cookie is now free for a greedier child. The result is never worse, so the greedy choice is safe.

O(n log n + m log m) for the sorts, then one pass.

::video{id="bC7o8P_Ste4" title="Greedy Algorithms Tutorial – Solve Coding Challenges — freeCodeCamp.org"}

This course works through about ten InterviewBit greedy problems and keeps asking "why is the greedy choice safe here?". Watch a few rather than all of it in one sitting. Its "Disjoint Intervals" problem is close to [Non-overlapping Intervals](problem:non-overlapping-intervals), so save that one until after you've attempted it.

## Shape 1: carry a running best (the Kadane idea)

Many array problems ask for the best **contiguous** stretch, or the best pair `i < j`. Brute force tries every pair: O(n²). The greedy insight is to scan left to right and **carry one number that summarises the best of the past**, so each new element needs only O(1) work.

**Kadane's algorithm** is the famous example, for the maximum-sum contiguous subarray. Its decision at each index is:

> Should the best subarray ending **here** extend the one ending at the previous index, or **restart** here?

If the running sum of the subarray behind you is negative, it can only drag down anything you build next, so drop it and restart. Otherwise, extend. Track the best value seen at any index. That's one pass, O(n) time and O(1) space. You'll write it yourself in your plan, so here are two *other* problems with the same "carry the best of the past" shape.

:::note[Where Kadane goes next]
- **Circular arrays** (Maximum Sum Circular Subarray, LeetCode 918): the best wrap-around subarray equals `total − (minimum subarray)`. Run the same idea twice (once for max, once for min) and handle the all-negative case.
- **Products** (Maximum Product Subarray, a stretch problem in your plan): a negative number flips the biggest product into the smallest, so carry **both** the max and the min ending here.
:::

### Worked example 1: Best Sightseeing Pair (LeetCode 1014)

The score of spots `i < j` is `values[i] + values[j] + i − j`. Return the maximum score.

Brute force over all pairs is O(n²). Regroup the formula by index:

`score = (values[i] + i) + (values[j] − j)`

For a fixed `j`, the best partner is just the **largest `values[i] + i` seen so far**. Carry that one number.

```python
def maxScoreSightseeingPair(values):
    best_left = values[0] + 0                 # best values[i] + i for i < j
    best = float("-inf")
    for j in range(1, len(values)):
        best = max(best, best_left + values[j] - j)   # pair j with the best i so far
        best_left = max(best_left, values[j] + j)     # j may be a future i
    return best
```

Dry run: `values = [8, 1, 5, 2, 6]`.

```text
j   values[j]-j   best_left   score   best   new best_left (values[j]+j)
1   0             8           8       8      max(8, 2) = 8
2   3             8           11      11     max(8, 7) = 8
3   -1            8           7       11     max(8, 5) = 8
4   2             8           10      11     max(8, 10) = 10
answer 11 (i = 0, j = 2: 8 + 5 + 0 - 2)
```

Note the order inside the loop: use `best_left` **before** updating it with `j`, because `i` must be strictly less than `j`.

### Worked example 2: Gas Station (LeetCode 134)

Stations sit on a circle. Station `i` gives `gas[i]` fuel, and driving to station `i + 1` costs `cost[i]`. Starting with an empty tank, return the station you can start from to complete the loop, or −1. The answer is unique if it exists.

Two greedy facts:

1. If total gas < total cost, it's impossible. If total gas ≥ total cost, a valid start exists.
2. If you start at `s` and first run dry trying to reach `i + 1`, then **no station between `s` and `i` works either**. You arrived at each of them with a tank of at least 0, and starting there fresh gives you 0, which is no better. So jump the start to `i + 1`.

That second fact is the same "restart when the running total goes negative" move as Kadane's.

```python
def canCompleteCircuit(gas, cost):
    if sum(gas) < sum(cost):
        return -1                             # not enough fuel overall
    tank, start = 0, 0
    for i in range(len(gas)):
        tank += gas[i] - cost[i]
        if tank < 0:                          # can't reach i + 1 from start...
            start, tank = i + 1, 0            # ...nor from anything in between
    return start
```

Dry run: `gas = [1,2,3,4,5]`, `cost = [3,4,5,1,2]` (totals 15 and 15, so a start exists).

```text
i   gas-cost   tank   action
0   -2         -2     dry -> start = 1, tank = 0
1   -2         -2     dry -> start = 2, tank = 0
2   -2         -2     dry -> start = 3, tank = 0
3   +3          3
4   +3          6
answer: start = 3
```

O(n) time, O(1) space.

## Shape 2: furthest reach

Some problems are about **covering** or **reaching**: jump along an array, cover a time range with clips, water a garden with taps. The greedy idea is to keep track of **the furthest point you can reach so far**, and only commit to a new step when you're forced to.

Think in "layers", like BFS. Everything reachable with `k` steps forms a range `[.., cur_end]`. While scanning that range, remember the furthest point **any** of it can reach (`next_end`). When you hit `cur_end`, you must take one more step, and the best one goes to `next_end`. If `next_end` didn't move past where you are, you're stuck.

### Worked example 3: Video Stitching (LeetCode 1024)

You have video `clips` `[start, end]` and need to cover `[0, time]`. Clips may overlap and can be cut. Return the minimum number of clips, or −1.

```python
def videoStitching(clips, time):
    reach = [0] * (time + 1)                  # reach[s] = furthest end of a clip starting at s
    for start, end in clips:
        if start <= time:
            reach[start] = max(reach[start], end)

    count = cur_end = next_end = 0
    for t in range(time):                     # we must cover every [t, t + 1]
        next_end = max(next_end, reach[t])    # best reach from anything started by t
        if t == cur_end:                      # current clips end here: forced to add one
            if next_end <= t:
                return -1                     # nothing gets past t: a gap
            count += 1
            cur_end = next_end
    return count
```

Dry run: `clips = [[0,2],[4,6],[8,10],[1,9],[1,5],[5,9]]`, `time = 10`.

```text
reach: reach[0]=2, reach[1]=9, reach[4]=6, reach[5]=9, reach[8]=10

t    next_end   cur_end before   action
0    2          0                forced: take a clip -> count 1, cur_end 2
1    9          2
2    9          2                forced: count 2, cur_end 9
3-7  9          9
8    10         9
9    10         9                forced: count 3, cur_end 10
answer 3   ([0,2] + [1,9] + [8,10])
```

O(n + time) time. The same "layers of reach" loop solves the classic minimum-jumps problem, where the reach from index `i` is `i + nums[i]`.

## When greedy fails, and what to do

**Coin change with arbitrary coins.** Coins `[1, 3, 4]`, amount `6`:

```text
greedy (biggest coin first):  4 + 1 + 1  -> 3 coins
optimal:                      3 + 3      -> 2 coins
```

Taking the 4 looks best locally, but it leaves 2, which can only be made badly. The choice **changes the shape of what's left** in a way greedy can't see. (Greedy happens to work for "nice" coin systems like 1, 5, 10, 25. That's a property of those specific coins, not of the algorithm.)

Other classic failures:

- **0/1 knapsack:** taking the best value-per-weight item first can block a better combination. (For the **fractional** knapsack, where you can take part of an item, greedy is correct.)
- **Longest path or "best total" with interacting choices:** picking one element changes which others are allowed.

**The rule of thumb:** if you can build a small counter-example, or the best choice depends on choices you haven't made yet, switch to [dynamic programming](pattern:dp-1d), which tries every option at each step but reuses overlapping subproblems.

:::tip[A quick sanity check]
Write a tiny brute force (try every option recursively) and compare it with your greedy on a few small random inputs. Two minutes of this finds most wrong greedy ideas. In an interview, do the same by hand with 2 or 3 tricky examples.
:::

## Complexity

| Shape | Typical time | Space |
|---|---|---|
| Sort, then one pass (cookies, intervals) | O(n log n) | O(1) to O(n) |
| Running best or Kadane-style scan | O(n) | O(1) |
| Furthest reach, layers | O(n) | O(1), or O(range) for a reach array |
| Greedy with a heap (scheduling) | O(n log n) | O(n) |

## Common bugs

:::warning[Greedy traps]
- **Trusting a greedy without testing it.** Try small counter-examples first, especially for "take the biggest" ideas.
- **Updating the running best before using it** (Best Sightseeing Pair), which lets `i == j` sneak in.
- **The all-negative case** in Kadane-style problems. Initialise the answer to the first element or `-inf`, not 0, if the answer must be non-empty.
- **Off-by-one at the end** of reach problems: are you covering index `n − 1` or the point `time`? Is landing exactly on the end enough?
- **Sorting by the wrong key:** start versus end time, or ascending versus descending.
:::

## How to say it in an interview

:::interview[Narrating a greedy solution]
"Brute force would try every combination, but I think a greedy choice is safe here: always take the option that finishes earliest. To justify it: if an optimal answer made a different first choice, I could swap in mine without breaking anything later, because mine leaves at least as much room. So some optimal answer agrees with greedy at every step. Let me sanity-check with a small tricky case first. That works, so the algorithm is a sort plus one pass: O(n log n) time and O(1) extra space. If I'd found a counter-example, I'd move to DP."
:::

## Problems in your plan

- [Maximum Subarray](problem:maximum-subarray): Kadane, choosing between extending and restarting at each index.
- [Jump Game](problem:jump-game): furthest reach. Track the furthest index reachable so far; when exactly do you get stuck?
- Related: [Non-overlapping Intervals](problem:non-overlapping-intervals) is greedy by end time (see [intervals](pattern:intervals)), and [Best Time to Buy and Sell Stock](problem:best-time-to-buy-and-sell-stock) (week 4) is a running-best scan in disguise.
- Stretch: [Maximum Product Subarray](problem:maximum-product-subarray) is Kadane carrying both the max and the min.

## Check yourself

:::question[What is an exchange argument?]
A way to show a greedy choice is safe. Take any optimal solution that differs from greedy's first choice, swap greedy's choice in, and show the result is still valid and no worse. Then some optimal solution makes the greedy choice, and repeating the argument proves greedy optimal overall.
:::

:::question[Describe the core decision in Kadane's algorithm without code.]
Scan left to right, keeping the best sum of a subarray ending at the current index. At each element, either extend the previous subarray or restart from this element, restarting when the previous running sum is negative because it would only lower the total. Track the maximum seen at any index. It's O(n) time and O(1) space.
:::

:::question[In Gas Station, why can you skip every station between the failed start and the failure point?]
You reached each of those stations with a tank of at least 0 when starting from the earlier start. Starting at one of them fresh gives a tank of exactly 0, which is no better, so you'd run dry at the same place. The next candidate start is the station right after the failure.
:::

:::question[How does the furthest-reach greedy compute the minimum number of steps?]
Treat each step as a layer. While scanning positions up to the current layer's end, track the furthest point reachable from any of them. When you reach the current end, you must take another step, so increment the count and move the end to that furthest point. If the furthest point hasn't advanced, the target is unreachable.
:::

:::question[Give a counter-example where greedy coin change fails.]
Coins [1, 3, 4] and amount 6. Greedy takes 4, then 1 and 1, for 3 coins. The optimal is 3 + 3, for 2 coins. The locally best coin leaves a remainder that's expensive to make, so this needs DP.
:::

:::question[What signals suggest DP rather than greedy?]
You can find a small counter-example to every greedy rule you try. The best choice now depends on choices you haven't made yet. Choices interact (taking one item blocks others). Or the problem asks you to count all ways rather than find one best.
:::
