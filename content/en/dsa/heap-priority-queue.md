---
title: Heap / Priority Queue
summary: Understand how a binary heap works, use Python's heapq for min-heaps, max-heaps and tuple priorities, and apply it to top-K, K-way merge, running medians and scheduling.
week: 10
order: 9
minutes: 22
tags: [dsa, heap, priority-queue, heapq, top-k, python]
---

A heap answers one question fast: **"what's the smallest (or largest) thing right now?"** Peeking costs O(1), and adding or removing costs O(log n). Whenever a problem keeps asking for "the current best" while items come and go, reach for a heap.

:::tip[Spoiler guard]
The size-K template in Pattern 1 is the core of Kth Largest Element in an Array and Kth Largest Element in a Stream, both this week. Reading it first is fine (it's the pattern), but on the day, write the code from memory rather than looking back.
:::

## How to recognise it

- **"k largest / k smallest / k closest / k most frequent / kth something"**.
- **Repeatedly take the biggest or smallest**, change it, and put something back (smash stones, merge piles, run the next task).
- **Merging k sorted things:** lists, arrays, matrix rows, streams.
- **"Next available"** scheduling: rooms, CPUs, servers, events ordered by time.
- **A running statistic over a stream**, such as the median.
- Shortest paths with weights ([Dijkstra](pattern:advanced-graphs)) and Prim's MST.

If you only need the order once and nothing changes afterwards, `sorted()` is simpler. A heap pays off when the data **changes between queries** or when you only need the top k of n.

## How a binary heap works

A **min-heap** is a complete binary tree where every parent ≤ its children. So the minimum is always at the root. Siblings are **not** ordered, and the heap is **not** sorted.

It's stored in a plain list, with no node objects. For index `i`:

- children are at `2*i + 1` and `2*i + 2`
- parent is at `(i - 1) // 2`

The list `[1, 3, 2, 7, 4, 5]` is this tree:

```mermaid
flowchart TD
  A(("1 (i=0)")) --> B(("3 (i=1)"))
  A --> C(("2 (i=2)"))
  B --> D(("7 (i=3)"))
  B --> E(("4 (i=4)"))
  C --> F(("5 (i=5)"))
```

**Push = sift up.** Append at the end, then swap with the parent while you're smaller than it.

```text
push 0 into [1, 3, 2, 7, 4, 5]
append      [1, 3, 2, 7, 4, 5, 0]   0 at i=6, parent i=2 holds 2 -> swap
            [1, 3, 0, 7, 4, 5, 2]   0 at i=2, parent i=0 holds 1 -> swap
            [0, 3, 1, 7, 4, 5, 2]   0 at the root -> stop
```

**Pop = sift down.** Take the root, move the last element to the root, then swap it with its **smaller** child while it's bigger than that child.

```text
pop from [1, 3, 2, 7, 4, 5]          returns 1
move last to root  [5, 3, 2, 7, 4]   children 3 and 2 -> smaller is 2 -> swap
                   [2, 3, 5, 7, 4]   5 at i=2 has no children -> stop
```

Both walk one root-to-leaf path in a complete tree, so both are **O(log n)**. In code:

```python
def sift_up(h, i):
    while i > 0:
        parent = (i - 1) // 2
        if h[i] >= h[parent]:
            break
        h[i], h[parent] = h[parent], h[i]
        i = parent

def sift_down(h, i):
    n = len(h)
    while True:
        smallest, l, r = i, 2 * i + 1, 2 * i + 2
        if l < n and h[l] < h[smallest]:
            smallest = l
        if r < n and h[r] < h[smallest]:
            smallest = r
        if smallest == i:
            break
        h[i], h[smallest] = h[smallest], h[i]
        i = smallest
```

You'll almost never write these in an interview, because `heapq` does it for you. But they explain the costs and help you answer "how does a heap work?" follow-ups.

**Why `heapify` is O(n), not O(n log n):** it runs `sift_down` from the last parent back to the root. Half the nodes are leaves and don't move at all, a quarter move at most one level, and so on. The total work sums to O(n).

::video{id="HqPJF2L5h9U" title="Heap, Heap Sort, Heapify, Priority Queues — Abdul Bari"}

Abdul Bari uses a **max-heap** with **1-based** indexes (children at `2i` and `2i+1`). With Python's 0-based lists it's `2i+1` and `2i+2`. Same idea.

## Python's heapq cheat sheet

`heapq` turns a normal list into a **min-heap**. There's no heap class; you pass the list to each function.

```python
import heapq

h = []
heapq.heappush(h, 5)
heapq.heappush(h, 1)
heapq.heappush(h, 3)
h[0]                      # 1, peek the min in O(1)
heapq.heappop(h)          # 1, remove the min in O(log n)

nums = [5, 1, 8, 3]
heapq.heapify(nums)       # in place, O(n)

heapq.heappushpop(h, 4)   # push then pop: one sift, faster than two calls
heapq.heapreplace(h, 4)   # pop then push (the heap must not be empty)
heapq.nlargest(3, nums)   # top 3, O(n log k); also nsmallest, both accept key=
```

**Max-heap: negate.** Push `-x` and negate again when you pop.

```python
max_h = []
for x in [5, 1, 8]:
    heapq.heappush(max_h, -x)
largest = -max_h[0]               # 8
largest = -heapq.heappop(max_h)   # 8, removed
```

**Priorities: use tuples.** Tuples compare element by element, so `(priority, item)` orders by priority first.

```python
heapq.heappush(h, (dist, point_id))        # smallest dist first
heapq.heappush(h, (-count, word))          # biggest count first, ties by word
heapq.heappush(h, (val, i, node))          # i breaks ties so nodes are never compared
```

That last line matters. If two priorities tie, Python compares the next element. Objects like `ListNode` don't support `<`, so you get a `TypeError`. A unique index in the middle prevents that.

## Pattern 1: top K with a heap of size K

To keep the **K largest** items, use a **min-heap** of size K. Its root is the **smallest of your current top K**: the gatekeeper. Each new item either beats the gatekeeper (replace it) or doesn't make the cut.

```python
def k_largest(nums, k):
    heap = []
    for x in nums:
        heapq.heappush(heap, x)
        if len(heap) > k:
            heapq.heappop(heap)     # evict the smallest of the k + 1
    return heap                     # the k largest; heap[0] is the kth largest
```

- Time **O(n log k)**, space **O(k)**. When k is much smaller than n, that beats sorting, and it works on a stream you can't hold in memory.
- For the **K smallest**, mirror it: a **max-heap** (negated values) of size K, so the gatekeeper is the biggest of your current K.

:::tip[Why the "wrong" heap?]
It feels backwards: a min-heap for the largest values. But the heap's job here is to tell you **who to throw out**, and for "K largest" that's the smallest one you're holding.
:::

### Worked example 1: The K Weakest Rows in a Matrix (LeetCode 1337)

Each row is soldiers (1s) followed by civilians (0s). Row `i` is weaker than row `j` if it has fewer soldiers, or the same number and `i < j`. Return the indices of the k weakest rows, weakest first.

"K smallest by `(soldiers, index)`" means a max-heap of size k. Negate **both** tuple parts so the strongest row sits at the root, ready to be evicted.

```python
def kWeakestRows(mat, k):
    heap = []                                   # max-heap via negation
    for i, row in enumerate(mat):
        soldiers = sum(row)
        heapq.heappush(heap, (-soldiers, -i))
        if len(heap) > k:
            heapq.heappop(heap)                 # drop the strongest
    res = []
    while heap:
        _, neg_i = heapq.heappop(heap)          # pops strongest first
        res.append(-neg_i)
    return res[::-1]                            # weakest first
```

Dry run with soldiers per row `[2, 4, 1, 2, 5]` and `k = 3` (shown as `(soldiers, row)`):

```text
row  push    heap after push                  evicted (strongest)
0    (2,0)   (2,0)                            -
1    (4,1)   (2,0) (4,1)                      -
2    (1,2)   (2,0) (4,1) (1,2)                -
3    (2,3)   (2,0) (4,1) (1,2) (2,3)          (4,1)
4    (5,4)   (2,0) (1,2) (2,3) (5,4)          (5,4)
pop order: (2,3) (2,0) (1,2) -> rows [3, 0, 2] -> reversed [2, 0, 3]
```

O(m·n) to count soldiers plus O(m log k) for the heap. (A one-liner works too: `heapq.nsmallest(k, range(len(mat)), key=lambda i: (sum(mat[i]), i))`.)

## Pattern 2: merging K sorted streams

You have k sorted lists. The next smallest overall item must be the **head of one of them**. So keep just the k heads in a min-heap: pop the smallest, then push the next item from the same list.

```python
def merge_k_sorted(lists):
    heap = [(lst[0], i, 0) for i, lst in enumerate(lists) if lst]   # (value, list, index)
    heapq.heapify(heap)
    out = []
    while heap:
        val, i, j = heapq.heappop(heap)
        out.append(val)
        if j + 1 < len(lists[i]):
            heapq.heappush(heap, (lists[i][j + 1], i, j + 1))
    return out
```

N total items and a heap of size k: **O(N log k)** time, O(k) extra space. (The standard library also has `heapq.merge(*lists)`, which does this lazily.)

### Worked example 2: Kth Smallest Element in a Sorted Matrix (LeetCode 378)

Every row and column of an n × n matrix is sorted. Find the kth smallest value.

Each row is a sorted stream, so this is a K-way merge where you stop after k items. Pop k − 1 times; the heap's root is then the answer.

```python
def kthSmallest(matrix, k):
    n = len(matrix)
    heap = [(matrix[r][0], r, 0) for r in range(min(n, k))]   # head of each row
    heapq.heapify(heap)
    for _ in range(k - 1):
        val, r, c = heapq.heappop(heap)
        if c + 1 < n:
            heapq.heappush(heap, (matrix[r][c + 1], r, c + 1))
    return heap[0][0]
```

Dry run: `matrix = [[1,5,9],[10,11,13],[12,13,15]]`, `k = 8`.

```text
pop #  popped (r,c)   pushed next       heap values after
-      -              heads             1, 10, 12
1      1   (0,0)      5   (0,1)         5, 10, 12
2      5   (0,1)      9   (0,2)         9, 10, 12
3      9   (0,2)      - row 0 done      10, 12
4      10  (1,0)      11  (1,1)         11, 12
5      11  (1,1)      13  (1,2)         12, 13
6      12  (2,0)      13  (2,1)         13, 13
7      13  (1,2)      - row 1 done      13
answer: heap[0] -> 13
```

O(k log n) time, O(n) space. We only seed `min(n, k)` rows: columns are sorted too, so the first k rows already contain k values at least as small as anything further down.

## Pattern 3: two heaps for a running median (concept)

To get the median of a growing stream, split the numbers into halves:

- `small`: a **max-heap** (negated) holding the lower half
- `large`: a **min-heap** holding the upper half

Keep two invariants after every insert:

1. Every number in `small` ≤ every number in `large`.
2. The sizes differ by at most 1.

Then the median is the top of the bigger heap, or the average of both tops when the sizes are equal. Each insert is O(log n) and each median query is O(1).

```text
after adding   small (lower half)   large (upper half)   median
5              5                    -                    5
2              2                    5                    3.5
8              2, 5                 8                    5
1              1, 2                 5, 8                 3.5
```

When a new number arrives, put it on the correct side, then move one top across if the sizes drift apart. Working out that rebalancing step is the main exercise in your plan.

## Pattern 4: scheduling with a heap

Many simulation problems share one shape: **events sorted by time**, plus **a heap of whatever is ready right now**, ordered by the problem's priority.

Example, Single-Threaded CPU (LeetCode 1834): tasks arrive at `enqueue_time` with a `processing_time`. When the CPU is free, it runs the available task with the **shortest processing time**, breaking ties by the smaller index. Return the order.

```python
def getOrder(tasks):
    order = sorted(range(len(tasks)), key=lambda i: tasks[i][0])   # by arrival
    available, res = [], []
    time, i = 0, 0
    while len(res) < len(tasks):
        if not available and time < tasks[order[i]][0]:
            time = tasks[order[i]][0]                 # CPU idle: jump to the next arrival
        while i < len(order) and tasks[order[i]][0] <= time:
            idx = order[i]
            heapq.heappush(available, (tasks[idx][1], idx))   # (processing time, index)
            i += 1
        proc, idx = heapq.heappop(available)          # best ready task
        time += proc
        res.append(idx)
    return res
```

`[[1,2],[2,4],[3,2],[4,1]]` gives `[0, 2, 3, 1]`. Sorting is O(n log n) and each task is pushed and popped once, so the total is O(n log n).

## Complexity table

| Operation | How | Time |
|---|---|---|
| Peek min | `h[0]` | O(1) |
| Push | `heappush` | O(log n) |
| Pop min | `heappop` | O(log n) |
| Push and pop together | `heappushpop` / `heapreplace` | O(log n) |
| Build from a list | `heapify` | O(n) |
| Top K of n | size-K heap | O(n log k) |
| Merge k sorted lists, N items | heap of heads | O(N log k) |
| Find or remove an arbitrary item | scan | O(n), because heaps aren't searchable |

## Common bugs

:::warning[Heap traps]
- **Thinking `h[-1]` is the max.** Only `h[0]` means anything. The rest is only partly ordered.
- **Forgetting to negate back** when popping from a max-heap, or negating twice.
- **Tuples with uncomparable items:** `(dist, node)` crashes on a tie when `node` is a `ListNode`. Add a unique tiebreaker: `(dist, i, node)`.
- **`heappush` on a list that was never heapified.** The heap property doesn't hold, so `h[0]` isn't the min. Call `heapify` first.
- **The wrong heap for top-K:** K largest needs a min-heap of size K, and K smallest needs a max-heap of size K.
- **Popping an empty heap** raises `IndexError`. Check `if heap:` first.
:::

## How to say it in an interview

:::interview[Narrating a heap solution]
"Sorting everything would be O(n log n), but I only need the top k, so I'll keep a min-heap of size k. The root is the smallest of the k best I've seen, so it's the one to evict when something better arrives. Each push and pop is O(log k), giving O(n log k) overall with O(k) extra space, and it also works if the input is a stream. Python's heapq is a min-heap, so for the opposite order I'll negate the values. I'll store tuples of (priority, index) so ties never compare the payload objects."
:::

## Problems in your plan

- [Kth Largest Element in a Stream](problem:kth-largest-element-in-a-stream): a size-K min-heap that persists between calls.
- [Last Stone Weight](problem:last-stone-weight): a max-heap via negation; repeatedly take the two biggest.
- [K Closest Points to Origin](problem:k-closest-points-to-origin): top-K by distance. K *smallest*, so which heap is the gatekeeper?
- [Kth Largest Element in an Array](problem:kth-largest-element-in-an-array): the size-K min-heap pattern. Quickselect is the bonus follow-up.
- [Task Scheduler](problem:task-scheduler): greedy scheduling with a max-heap of remaining counts. Work out what happens to a task while it cools down.
- [Find Median from Data Stream](problem:find-median-from-data-stream): two heaps, as in Pattern 3.
- Stretch: [Merge K Sorted Lists](problem:merge-k-sorted-lists): K-way merge on linked lists. You'll need the tiebreaker.
- Revisit: [Top K Frequent Elements](problem:top-k-frequent-elements) (week 1): count first, then a size-K heap (or bucket sort).

## Check yourself

:::question[In an array-backed binary heap, where are the children and parent of index i?]
Children are at `2*i + 1` and `2*i + 2`, and the parent is at `(i - 1) // 2`, using 0-based indexes. That's why a heap needs no node objects or pointers.
:::

:::question[Why is push or pop O(log n), but heapify O(n)?]
Push and pop move one element along a single root-to-leaf path, and a complete tree has height log n. Heapify sifts down from the last parent to the root. Most nodes are near the bottom and move only a level or two, and that work sums to O(n).
:::

:::question[How do you get a max-heap in Python?]
`heapq` only provides a min-heap, so push negated values (`-x`) and negate again when you read or pop. For tuples, negate the priority field, for example `(-count, item)`.
:::

:::question[To find the K largest elements, why use a min-heap of size K?]
The heap holds the best K seen so far, and its root is the smallest of them, which is the one to evict when a bigger element arrives. Each step is O(log K), so the total is O(n log K) with O(K) space. A max-heap would put the wrong element at the root.
:::

:::question[How do you merge k sorted lists with a heap, and what does it cost?]
Push the first element of each list as (value, list index, position). Repeatedly pop the smallest, output it, and push the next element from the same list. The heap never holds more than k items, so N total items cost O(N log k).
:::

:::question[Why do people put an index in the middle of heap tuples, like (priority, i, node)?]
When two priorities tie, Python compares the next tuple element. If that's an object without ordering (like `ListNode`), you get a `TypeError`. A unique index guarantees the comparison is settled before the object is reached.
:::

:::question[What invariants does the two-heap running median keep?]
A max-heap holds the lower half and a min-heap holds the upper half. Every element of the lower heap is ≤ every element of the upper heap, and their sizes differ by at most 1. The median is then the top of the larger heap, or the average of both tops.
:::
