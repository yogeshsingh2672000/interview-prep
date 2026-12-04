---
title: Intervals
summary: Sort intervals by start, test overlap with one condition, merge and insert ranges, count simultaneous overlaps, and pick non-overlapping intervals greedily by end time, in Python.
week: 14
order: 13
minutes: 18
tags: [dsa, intervals, sorting, greedy, sweep-line, python]
---

Interval problems give you pairs like `[start, end]`: meetings, bookings, ranges of numbers, balloons on a line. Almost every one starts the same way: **sort**, then **sweep once from left to right**, keeping a small amount of state about what you've seen so far.

The trick is choosing **what to sort by** (start or end) and **what state to carry** (the current merged block, the end of the last kept interval, or a heap of end times).

:::tip[Spoiler guard]
The merge template below is essentially Merge Intervals (Tuesday). Insert Interval is deliberately described only as a concept, so you still write it yourself. If you want a clean attempt at Merge Intervals, try it before reading "Template: merge overlapping intervals".
:::

## How to recognise it

- The input is a list of `[start, end]` pairs, or something that becomes one (a time window, a covered range).
- Words like **overlap, conflict, merge, free time, intersect, cover**, "how many rooms", "remove the fewest".
- Brute force compares every pair, which is O(n²). Sorting brings it to O(n log n).

## The overlap condition

Two intervals `a` and `b` **don't** overlap when one ends before the other starts: `a.end <= b.start` or `b.end <= a.start`. Negate that and you get the one condition to memorise:

```python
def overlaps(a, b):
    return a[0] < b[1] and b[0] < a[1]     # a.start < b.end and b.start < a.end
```

```text
a: [-----)                    a ends before b starts -> no overlap
b:        [-----)

a: [--------)                 each starts before the other ends -> overlap
b:     [--------)

a: [--------------)           containment is an overlap too
b:     [-----)
```

When they do overlap, their intersection is `[max(a.start, b.start), min(a.end, b.end)]`.

:::warning[Do touching intervals overlap?]
It depends on the problem. For meetings, `[1, 2]` and `[2, 3]` **don't** conflict: one ends as the other starts, so use `<`. When merging number ranges, `[1, 4]` and `[4, 5]` usually **do** merge into `[1, 5]`, so use `<=`. Check the examples, and say which one you're assuming.
:::

## Why sort by start?

After sorting by start, an interval can only overlap the **block you're currently building**, never an earlier one. Earlier blocks all ended before the current block began. So one pass with "the last block" as state is enough.

```mermaid
flowchart LR
  A["sort by start"] --> B{"next interval starts before the last block ends?"}
  B -- yes --> C["extend the block's end to max(end, new end)"]
  B -- no --> D["start a new block"]
  C --> B
  D --> B
```

## Template: merge overlapping intervals

```python
def merge(intervals):
    intervals.sort(key=lambda iv: iv[0])
    merged = []
    for start, end in intervals:
        if merged and start <= merged[-1][1]:        # overlaps the last block (touching counts)
            merged[-1][1] = max(merged[-1][1], end)  # max() handles containment
        else:
            merged.append([start, end])
    return merged
```

```text
input    [[4,7], [1,3], [2,5], [9,12]]
sorted   [1,3]  [2,5]  [4,7]  [9,12]

[1,3]    merged empty         -> new block [1,3]
[2,5]    2 <= 3               -> extend to [1,5]
[4,7]    4 <= 5               -> extend to [1,7]
[9,12]   9 > 7                -> new block [9,12]
result   [[1,7], [9,12]]
```

That's O(n log n) for the sort and O(n) for the sweep.

The `max()` matters. For `[1, 10]` followed by `[2, 3]`, plain assignment would shrink the block to end at 3.

**Using it: Count Days Without Meetings (LeetCode 3169).** Given `days` and a list of inclusive meeting ranges (which may overlap), count the days with no meeting. Merge first, so overlapping days aren't counted twice, then subtract the busy days:

```python
def countDays(days, meetings):
    busy = 0
    for start, end in merge(meetings):
        busy += end - start + 1          # inclusive range
    return days - busy
```

`days = 10, meetings = [[5,7],[1,3],[9,10]]` gives busy = 3 + 3 + 2 = 8, so **2** free days (4 and 8).

## Inserting into a sorted list (concept)

If the intervals are **already sorted and non-overlapping**, inserting a new one doesn't need a re-sort. Walk the list once in three phases:

1. Intervals that end **before** the new one starts: copy them unchanged.
2. Intervals that **overlap** the new one: absorb them by widening the new interval's start and end.
3. Intervals that start **after** the new one ends: copy them unchanged.

```text
existing:  [1,3]   [5,6]   [8,9]   [11,14]   [16,18]
new:                    [7 ---------- 12]
phase:     before  before  |-- absorb --|    after
result:    [1,3]   [5,6]   [7,14]            [16,18]
```

`[8,9]` and `[11,14]` both overlap `[7,12]`, so the new interval widens to `[min(7, 8, 11), max(12, 9, 14)] = [7, 14]`.

That's O(n), because the list is already in order.

## Worked example 1: Meeting Rooms (LeetCode 252)

Can one person attend every meeting? That means no two meetings overlap.

After sorting by start, only **neighbours** can conflict. If meeting `i` doesn't overlap `i − 1`, it can't overlap anything earlier either, because those all ended even sooner.

```python
def canAttendMeetings(intervals):
    intervals.sort()
    for i in range(1, len(intervals)):
        if intervals[i][0] < intervals[i - 1][1]:    # starts before the previous ends
            return False
    return True
```

```text
input   [[0,30], [5,10], [15,20]]
sorted  [[0,30], [5,10], [15,20]]
i=1     5 < 30 -> conflict -> False
```

O(n log n) time, O(1) extra space (Python's sort uses O(n) internally).

## Counting overlaps: how many at once?

"What's the maximum number of intervals active at the same time?" is the same question as "how many rooms do we need?". There are two clean ways to answer it.

### Worked example 2: Meeting Rooms II (LeetCode 253)

Return the minimum number of rooms needed for all meetings.

**Approach A: sorted starts and sorted ends (two pointers).** You don't care which meeting ends, only **when the earliest room frees up**. Sort the start times and end times separately. For each start, if it's before the earliest unclaimed end, you need a new room. Otherwise a room just freed up, so reuse it and move to the next end.

```python
def minMeetingRooms(intervals):
    starts = sorted(s for s, _ in intervals)
    ends = sorted(e for _, e in intervals)
    rooms, j = 0, 0
    for s in starts:
        if s < ends[j]:          # nobody has left yet: open a room
            rooms += 1
        else:                    # a meeting ended at ends[j]: reuse its room
            j += 1
    return rooms
```

```text
intervals [[0,30],[5,10],[15,20]]
starts    0  5  15
ends      10 20 30

s=0    0 < ends[0]=10    -> rooms 1
s=5    5 < ends[0]=10    -> rooms 2
s=15   15 >= ends[0]=10  -> reuse, j=1, rooms stay 2
answer 2
```

**Approach B: a min-heap of end times.** Sort by start. The heap holds the end time of every room in use, so its root is the room that frees up first.

```python
import heapq

def minMeetingRooms_heap(intervals):
    intervals.sort()
    ends = []                                # end times of rooms in use
    for start, end in intervals:
        if ends and ends[0] <= start:
            heapq.heapreplace(ends, end)     # earliest room is free: reuse it
        else:
            heapq.heappush(ends, end)        # all busy: open a new room
    return len(ends)
```

Both are O(n log n). The heap version generalises better, for example when you also need to know which room each meeting gets.

::video{id="FdzJmTCVyJU" title="Meeting Rooms II - Leetcode 253 - Python — NeetCode"}

NeetCode walks through the sorted starts and ends approach for this exact problem. It isn't in your plan, so it's safe to watch now.

**A third view: a sweep line of events.** Turn each interval into `(start, +1)` and `(end, -1)`, sort the events, and keep a running sum. The maximum running sum is the answer. Because `-1 < +1`, an end at time t sorts before a start at time t, so touching meetings don't count as overlapping.

```python
events = sorted([(s, 1) for s, _ in intervals] + [(e, -1) for _, e in intervals])
```

## Greedy by end time: keep as many as possible

To pick the **maximum number of non-overlapping intervals** (or, equivalently, remove the fewest), sort by **end** and always keep the interval that **finishes first**.

Why does it work? The interval that ends earliest leaves the most room for everything after it. If an optimal solution started with some other interval, you could swap in the earliest-ending one without conflicting with anything later, so the swap never hurts. This is the **exchange argument** from the [greedy lesson](pattern:greedy).

### Worked example 3: Minimum Number of Arrows to Burst Balloons (LeetCode 452)

Balloons are horizontal ranges `[x_start, x_end]`. An arrow shot straight up at `x` bursts every balloon with `x_start <= x <= x_end`. What's the minimum number of arrows?

Sort by end. Shoot the first arrow at the **end** of the earliest-ending balloon, as far right as possible while still hitting it, which can only catch more balloons. Every balloon that starts at or before that x is already burst. The first balloon that starts after it needs a new arrow.

```python
def findMinArrowShots(points):
    points.sort(key=lambda p: p[1])          # by end
    arrows, arrow_x = 0, float("-inf")
    for start, end in points:
        if start > arrow_x:                  # not hit by the last arrow
            arrows += 1
            arrow_x = end                    # shoot at this balloon's end
    return arrows
```

```text
input           [[10,16],[2,8],[1,6],[7,12]]
sorted by end   [1,6]  [2,8]  [7,12]  [10,16]

[1,6]    1 > -inf   -> arrow #1 at x=6
[2,8]    2 <= 6     -> already burst
[7,12]   7 > 6      -> arrow #2 at x=12
[10,16]  10 <= 12   -> already burst
answer 2
```

O(n log n) time. Here touching counts as a hit (`[1,2]` and `[2,3]` share x = 2), which is why the test is `start > arrow_x` and not `>=`.

## Variations

- **Intersections of two sorted lists** (Interval List Intersections, LeetCode 986): use two pointers, take `[max(starts), min(ends)]` when valid, and advance whichever interval ends first.
- **Free time across many schedules:** merge everything, then the gaps between merged blocks are the free slots.
- **Covering a range with the fewest intervals:** a "furthest reach" greedy, covered in the [greedy lesson](pattern:greedy).
- **Point queries** ("how many intervals contain x?"): sort starts and ends, then two binary searches.

## Common bugs

:::warning[Interval traps]
- **Forgetting to sort** (or sorting by the wrong key: start for merging, end for greedy keeping).
- **`<` versus `<=` for touching intervals.** Decide from the problem's examples.
- **Overwriting the end instead of taking `max`** when merging, which breaks on containment like `[1,10]` and `[2,3]`.
- **Mutating the input while iterating it.** Build a new `merged` list.
- **Sorting events without a tie rule.** With `(time, -1)` for ends and `(time, +1)` for starts, ends come first at equal times. Flip it if touching should count as overlapping.
- **Off-by-one on inclusive ranges:** days `[1, 3]` cover 3 days (`end - start + 1`), not 2.
:::

## How to say it in an interview

:::interview[Narrating an interval solution]
"Comparing every pair would be O(n²), so I'll sort by start time first. After sorting, a new interval can only overlap the block I'm currently building, so I keep just that block's end. If the next start is at or before it, I extend the end with max, to handle one interval containing another. Otherwise I close the block and start a new one. That's O(n log n) for the sort and one linear pass. One question first: should intervals that only touch, like [1,2] and [2,3], count as overlapping?"
:::

## Problems in your plan

- [Insert Interval](problem:insert-interval): the list is already sorted. Use the three phases (before, absorb overlaps, after); no sort needed.
- [Merge Intervals](problem:merge-intervals): sort by start, then the merge sweep.
- [Non-overlapping Intervals](problem:non-overlapping-intervals): greedy by end time. Count how many you must drop.

## Check yourself

:::question[What is the condition for two intervals a and b to overlap?]
`a.start < b.end and b.start < a.end`. It's the negation of "a ends before b starts, or b ends before a starts". Use `<=` instead if touching endpoints should count as overlapping.
:::

:::question[Why does merging intervals start by sorting by start time?]
After sorting by start, any interval that overlaps something earlier must overlap the most recent merged block, because all earlier blocks ended before that block began. So a single left-to-right pass that compares with the last block is enough: O(n log n) overall.
:::

:::question[When merging, why take max(last_end, end) instead of just end?]
A later interval can be entirely contained in the current block, like `[2,3]` inside `[1,10]`. Assigning its end would shrink the block to 3. Taking the max keeps the block's true end.
:::

:::question[How do you find the maximum number of overlapping intervals at any moment?]
Either sort the start times and end times separately and sweep with two pointers (a start before the earliest unused end means a new overlap), or sort by start and keep a min-heap of active end times, popping any that ended before the current start. Both are O(n log n). The answer is the peak count, or the heap's final size.
:::

:::question[To keep the maximum number of non-overlapping intervals, what do you sort by, and why?]
Sort by end time and always keep the interval that finishes first, skipping any that overlap it. The earliest finish leaves the most room for the rest. By an exchange argument, swapping it into any optimal solution never causes a conflict, so greedy is optimal.
:::

:::question[How do you insert a new interval into a sorted, non-overlapping list in O(n)?]
Walk the list once: copy intervals that end before the new one starts, absorb every interval that overlaps it (widening its start and end with min and max), then copy the rest. No sort is needed because the input is already ordered.
:::
