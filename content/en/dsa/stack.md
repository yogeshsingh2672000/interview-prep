---
title: Stack
summary: Recognise when "the most recent unfinished thing" matters, and use a Python list as a stack for matching, expression evaluation, monotonic next-greater scans and stacks of pairs.
week: 5
order: 4
minutes: 22
tags: [dsa, python, stack, monotonic-stack]
---

A stack is **last in, first out** (LIFO): you can only touch the top. That sounds limiting, but it's exactly what you need whenever the **most recent unfinished thing** must be resolved first: the innermost bracket, the latest operand, the element still waiting for a bigger neighbour.

::video{id="wjI1WNcIntg" title="Data Structures: Stacks and Queues — HackerRank"}

## How to recognise it

- **Nesting or matching**: brackets, tags, "undo", paths with `..`.
- **Cancel with the previous item**: adjacent duplicates, collisions, backspaces.
- **Evaluate an expression** with operators and precedence.
- "For each element, find the **next / previous greater or smaller** element", or "how many days until…".
- You need an operation (like `min`) at **every stage** of pushes and pops.
- Your brute force scans **backwards or forwards from each element** to find something: `O(n²)`.

## Python stack basics

A plain `list` is a stack. All the operations you need are `O(1)`:

```python
stack: list[int] = []
stack.append(5)        # push
stack.append(7)
top = stack[-1]        # peek → 7 (IndexError if empty)
stack.pop()            # pop  → 7
if stack:              # empty check: never peek or pop without it
    ...
```

Never use `pop(0)`: that's `O(n)` and turns the list into a queue. For queues, use `collections.deque`.

## Use 1: matching and cancelling

When an item can only be resolved by the **most recent** unresolved item, keep the unresolved ones on a stack.

```python
def matching_template(tokens: list[str]) -> bool:
    stack: list[str] = []
    for t in tokens:
        if opens(t):
            stack.append(t)                       # wait for its partner
        else:
            if not stack or not pairs(stack[-1], t):
                return False                      # nothing (or the wrong thing) to close
            stack.pop()
    return not stack                              # leftovers were never closed
```

Example: remove all adjacent equal pairs repeatedly, so `"abbaca"` becomes `"ca"` (LeetCode 1047). Each character either cancels the top or waits.

```python
def remove_adjacent_duplicates(s: str) -> str:
    stack: list[str] = []
    for ch in s:
        if stack and stack[-1] == ch:
            stack.pop()           # cancels with the previous survivor
        else:
            stack.append(ch)
    return "".join(stack)
```

```text
ch   stack after
a    [a]
b    [a, b]
b    [a]          b cancels b
a    []           a cancels a  (the "chain reaction" is free)
c    [c]
a    [c, a]       → "ca"
```

**When the stack only ever holds one kind of item, a counter replaces it.** Fewest parentheses to add to make `s` valid (LeetCode 921):

```python
def min_add_to_make_valid(s: str) -> int:
    open_count = 0        # a stack of identical "(" only needs its size
    added = 0
    for ch in s:
        if ch == "(":
            open_count += 1
        elif open_count:
            open_count -= 1         # ")" closes the most recent "("
        else:
            added += 1              # unmatched ")": we must insert a "("
    return added + open_count       # every leftover "(" needs a ")"
```

Paths work the same way: in `"/a/./b/../../c"`, push folder names, ignore `.`, and pop on `..`. The result is `"/c"`.

## Use 2: evaluating expressions

Operators with **precedence** need memory: in `2 + 3 * 4` you can't add 2 + 3 before you've seen the `*`. A stack holds **terms waiting to be summed**: `+` and `-` push a new term, while `*` and `/` combine immediately with the top term.

Worked example: evaluate a string with non-negative integers and `+ - * /` (division truncates toward zero), no parentheses (LeetCode 227, Basic Calculator II).

```python
def calculate(s: str) -> int:
    stack: list[int] = []
    num = 0
    op = "+"                              # operator in front of the current number
    for i, ch in enumerate(s):
        if ch.isdigit():
            num = num * 10 + int(ch)      # build multi-digit numbers
        if ch in "+-*/" or i == len(s) - 1:
            if op == "+":
                stack.append(num)
            elif op == "-":
                stack.append(-num)
            elif op == "*":
                stack.append(stack.pop() * num)
            else:
                stack.append(int(stack.pop() / num))   # truncate toward zero
            op = ch
            num = 0
    return sum(stack)
```

Dry run with `"14-3/2"`:

```text
i  ch  num   action when an operator (or the end) arrives        stack
0  1   1
1  4   14
2  -   14    op was "+": push 14; op = "-"                        [14]
3  3   3
4  /   3     op was "-": push -3; op = "/"                        [14, -3]
5  2   2     end; op was "/": pop -3, int(-3 / 2) = -1, push       [14, -1]
sum → 13
```

Notice the `int(a / b)`: Python's `-3 // 2` is `-2` (it floors), but the problem wants truncation toward zero (`-1`).

Postfix notation (operands first, then the operator) is even simpler: push numbers, and on each operator pop two, apply it, and push the result. Mind the **order** of the two pops: the first pop is the *right* operand.

## Use 3: the monotonic stack

> For each element, find the next element to its right that is greater. (Next Greater Element.)

**Brute force:** for each `i`, scan right until something bigger appears: `O(n²)`.

**Insight:** keep a stack of indexes that are **still waiting** for their answer. Their values are always **decreasing** from bottom to top (if a bigger value had arrived, it would have answered them). When a new value `x` arrives, it answers every waiting element smaller than itself, and those are all on top.

```python
def next_greater(nums: list[int]) -> list[int]:
    result = [-1] * len(nums)
    stack: list[int] = []                    # indexes still waiting for an answer
    for i, x in enumerate(nums):
        while stack and nums[stack[-1]] < x:
            result[stack.pop()] = x          # x is the next greater for that index
        stack.append(i)
    return result
```

Dry run with `nums = [2, 1, 5, 3, 4]` (stack shown as `index:value`):

```text
i  x  pops (each gets answer x)       stack after         result
0  2  —                               [0:2]               [-1, -1, -1, -1, -1]
1  1  —  (2 is not < 1)               [0:2, 1:1]          [-1, -1, -1, -1, -1]
2  5  1:1 → 5,  0:2 → 5               [2:5]               [ 5,  5, -1, -1, -1]
3  3  —                               [2:5, 3:3]          [ 5,  5, -1, -1, -1]
4  4  3:3 → 4                         [2:5, 4:4]          [ 5,  5, -1,  4, -1]
end: indexes 2 and 4 never found a greater value → stay -1
```

Every index is pushed once and popped at most once, so it's `O(n)` time and `O(n)` space, even with the inner `while`.

Want the **distance** instead of the value? Store `i - popped_index`. Want something else? Change the comparison:

| You want, for each element… | Stack values (bottom → top) | Pop while | Answer comes from |
|---|---|---|---|
| Next greater (to the right) | decreasing | `nums[top] < x` | `x`, for each popped index |
| Next smaller | increasing | `nums[top] > x` | `x`, for each popped index |
| Previous greater (to the left) | decreasing | `nums[top] <= x` | the top **after** popping |
| Previous smaller | increasing | `nums[top] >= x` | the top **after** popping |

For a **circular** array, loop `i` over `range(2 * n)` and use `i % n`, only pushing during the first pass.

## Use 4: a stack of pairs

Sometimes each stack entry needs to carry **extra state** alongside its value: a running count, a running min, an index. Push tuples.

Worked example: stock span (LeetCode 901). For each new price, return how many consecutive days (including today) the price was ≤ today's price.

**Insight:** when today's price beats a previous day's, that day's whole span is absorbed into today's. Store `(price, span)` pairs so you can absorb a span in one pop instead of re-walking it.

```python
class StockSpanner:
    def __init__(self) -> None:
        self.stack: list[tuple[int, int]] = []    # (price, span), prices decreasing

    def next(self, price: int) -> int:
        span = 1
        while self.stack and self.stack[-1][0] <= price:
            span += self.stack.pop()[1]           # absorb that day's span
        self.stack.append((price, span))
        return span
```

```text
price  pops (price, span)          span    stack after
100    —                           1       [(100,1)]
80     —                           1       [(100,1), (80,1)]
60     —                           1       [(100,1), (80,1), (60,1)]
70     (60,1)                      2       [(100,1), (80,1), (70,2)]
60     —                           1       [(100,1), (80,1), (70,2), (60,1)]
75     (60,1), (70,2)              4       [(100,1), (80,1), (75,4)]
85     (75,4), (80,1)              6       [(100,1), (85,6)]
```

Each price is pushed and popped once: `O(1)` amortized per call.

## Complexity

| Use | Time | Space |
|---|---|---|
| Matching / cancelling | O(n) | O(n) |
| Expression evaluation | O(n) | O(n) |
| Monotonic stack | O(n) amortized: one push and at most one pop per element | O(n) |
| Stack of pairs | O(1) amortized per operation | O(n) |

## Common variations

- **Store indexes, not values**, whenever you need distances or positions; look the values up with `nums[i]`.
- **Sentinel at the end**: append a `0` or `-inf` so everything left on the stack gets popped and processed.
- **Largest rectangle in a histogram**: the "boss" monotonic stack problem; each bar pops when a shorter bar arrives, and its width is the gap between neighbours.
- **Stack of states for nesting**: push `(current_string, repeat_count)` when entering brackets, as in decoding `"3[a2[c]]"`.
- **Sorting before stacking**: some problems become a stack problem once items are processed in a sensible order (e.g. by position).
- **Iterative DFS**: an explicit stack replaces recursion (see trees and graphs later).

:::warning[Common bugs]
- Peeking or popping an empty stack: always guard with `if stack` / `while stack and …`.
- Forgetting to check that the stack is **empty at the end** of a matching problem: unclosed openers mean it's invalid.
- `<` vs `<=` in a monotonic stack: that choice decides how equal values are handled. Trace an example with duplicates.
- Storing values when you later need indexes (for distances), or the reverse.
- Pop order for binary operators: `b = stack.pop(); a = stack.pop(); push(a - b)`, not `b - a`.
- Using `//` when the problem says "truncate toward zero". Use `int(a / b)`.
:::

## Problems in your plan

Hints only.

- [Valid Parentheses](problem:valid-parentheses): matching template; you'll want a mapping from each closer to its opener.
- [Min Stack](problem:min-stack): stack of pairs (or a second stack). What extra state could each entry carry?
- [Evaluate Reverse Polish Notation](problem:evaluate-reverse-polish-notation): postfix evaluation. Watch the operand order and the truncation rule.
- [Daily Temperatures](problem:daily-temperatures): monotonic stack of indexes; the answer is a distance.
- [Car Fleet](problem:car-fleet): sort by starting position first, then a stack of arrival times. When does a car join the fleet ahead?
- [Generate Parentheses](problem:generate-parentheses): really backtracking. Build the string step by step, tracking how many opens and closes you've used.

:::interview[Narrating a monotonic stack]
"For each element I need the next greater element to its right. Brute force scans right from every index, O(n²). Instead I'll keep a stack of indexes that are still waiting for their answer. Their values are decreasing, because anything bigger would already have answered them. When a new value arrives, it's the answer for every smaller value on top of the stack, so I pop those and record it, then push the new index. Each index is pushed and popped at most once, so it's O(n) time and O(n) space."
:::

## Check yourself

:::question[What problem signals suggest using a stack?]
Nesting or matching (brackets, tags, paths), items that cancel with the previous one, expression evaluation with precedence, "next or previous greater or smaller element", and needing a property like the minimum after every push and pop. In short: the most recent unfinished item must be resolved first.
:::

:::question[Why is a monotonic stack O(n) even with a while loop inside the for loop?]
Each index is pushed exactly once and popped at most once over the whole run. So the total number of pops across all iterations is at most n, giving O(n) amortized.
:::

:::question[For "next greater element", is the stack increasing or decreasing, and when do you pop?]
Decreasing from bottom to top. When a new value x arrives, pop while the top's value is less than x; x is the next greater element for each popped index. Then push the new index.
:::

:::question[How do you find the previous smaller element for each index?]
Keep an increasing stack. For each x, pop while the top's value is greater than or equal to x. Whatever is left on top (if anything) is the previous smaller element. Then push x's index.
:::

:::question[When does a stack of pairs help? Give an example.]
When each entry needs extra state alongside its value. In stock span, each entry is `(price, span)` so a popped day's whole span is absorbed in one step. Another example is storing a running minimum next to each value.
:::

:::question[In expression evaluation, what goes on the stack, and how are `*` and `/` handled differently from `+` and `-`?]
The stack holds terms waiting to be summed. `+` pushes the number and `-` pushes its negative, while `*` and `/` pop the top term, combine it with the current number, and push the result. Sum the stack at the end.
:::

:::question[When can you replace a stack with a simple counter?]
When every item pushed is identical, as with a single bracket type. Then only the stack's size matters, so an integer that you increment and decrement does the same job in O(1) space.
:::
