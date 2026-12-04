---
title: Linked List
summary: Manipulate singly linked lists safely with a dummy head, reversal, fast/slow and gap pointers, and understand how a hash map plus a doubly linked list gives O(1) LRU operations.
week: 7
order: 6
minutes: 25
tags: [dsa, python, linked-list, pointers, fast-slow]
---

Linked list problems rarely need clever algorithms. They test whether you can **rewire pointers without losing nodes**. There are five core moves: dummy head, reversal, fast/slow pointers, gap pointers, and split-and-join. Learn them as reflexes and most problems become a combination of two or three.

:::tip[Spoiler guard]
Some sections below are exactly what your week 7 problems test: reversal is Reverse Linked List, and Floyd's algorithm is Linked List Cycle. For an honest 25-minute attempt, try those problems before reading the matching sections, or read them now and write the code from memory on the day.
:::

::video{id="WwfhLC16bis" title="Introduction to Linked Lists (Data Structures & Algorithms #5) — CS Dojo"}

## How to recognise it

- The input is a `ListNode` head. (Obviously, but note what you **can't** do: no indexing, no going backwards, no length without a full walk.)
- "In place" or "O(1) extra space" on a list: pointer rewiring, not copying into a Python list.
- "Middle", "cycle", "k-th from the end", "reverse a part", "merge", "reorder".
- A design question needing **O(1) insert, delete and move-to-front** with lookups by key: hash map + doubly linked list.

## The node and some test helpers

LeetCode defines the node like this:

```python
from typing import Optional

class ListNode:
    def __init__(self, val: int = 0, next: "Optional[ListNode]" = None):
        self.val = val
        self.next = next
```

Two helpers make local testing painless:

```python
def build(values: list[int]) -> Optional[ListNode]:
    dummy = tail = ListNode()
    for v in values:
        tail.next = ListNode(v)
        tail = tail.next
    return dummy.next

def to_list(head: Optional[ListNode]) -> list[int]:
    out = []
    while head:
        out.append(head.val)
        head = head.next
    return out
```

## Pointer basics

A variable like `curr` is just a **name tag** on a node. Moving the tag (`curr = curr.next`) changes nothing in the list. Assigning a `.next` (`curr.next = other`) **rewires** the list. Before you rewire `x.next`, make sure something else still points at the old `x.next`, or that part of the list is lost.

```text
curr = curr.next        moves a name tag            1 → 2 → 3      (list unchanged)
curr.next = None        cuts the list after curr    1 → 2   3      (3 is lost unless saved)
```

## Move 1: the dummy head

Whenever the **head itself might change** (it's deleted, or you're building a new list), put a fake node in front of it. Then every real node has a predecessor, and you return `dummy.next`.

**Worked example:** remove every node with value `val` (LeetCode 203).

```python
def remove_elements(head: Optional[ListNode], val: int) -> Optional[ListNode]:
    dummy = ListNode(0, head)              # sits before the real head
    prev = dummy
    while prev.next:
        if prev.next.val == val:
            prev.next = prev.next.next     # unlink; stay put to check the new next
        else:
            prev = prev.next
    return dummy.next
```

```mermaid
flowchart LR
  D["dummy"] --> A["6"] --> B["1"] --> C["6"] --> E["2"] --> N["None"]
```

Dry run with `6 → 1 → 6 → 2`, `val = 6`:

```text
prev    prev.next   action                     list from dummy
dummy   6           unlink                     dummy → 1 → 6 → 2
dummy   1           keep, prev = 1
1       6           unlink                     dummy → 1 → 2
1       2           keep, prev = 2
2       None        stop → return dummy.next   1 → 2
```

Without the dummy, deleting the original head needs its own special case. With it, there's one code path.

## Move 2: reversal

Walk the list, flipping each arrow to point backwards. You need three names: `prev` (the reversed part), `curr` (the node being flipped) and `nxt` (the rest, saved before the flip).

```python
def reverse(head: Optional[ListNode]) -> Optional[ListNode]:
    prev = None
    curr = head
    while curr:
        nxt = curr.next      # 1. save the rest
        curr.next = prev     # 2. flip the arrow
        prev = curr          # 3. grow the reversed part
        curr = nxt           # 4. move on
    return prev              # the old tail is the new head
```

```text
start         None    1 → 2 → 3 → None
              prev    curr

after 1 step  None ← 1    2 → 3 → None
                     prev curr

after 2 steps None ← 1 ← 2    3 → None
                         prev curr

after 3 steps None ← 1 ← 2 ← 3    None
                             prev curr      → return prev (node 3)
```

`O(n)` time, `O(1)` space. The recursive version trusts the call to reverse everything after `head`, then hooks `head` onto the end:

```python
def reverse_rec(head: Optional[ListNode]) -> Optional[ListNode]:
    if head is None or head.next is None:
        return head                     # empty or one node: already reversed
    new_head = reverse_rec(head.next)   # 1 → [3 → 2]  (2 is still head.next)
    head.next.next = head               # 2 → 1
    head.next = None                    # 1 → None, so 1 becomes the tail
    return new_head
```

Same `O(n)` time, but `O(n)` call-stack space, and Python's ~1,000-frame recursion limit can bite on long lists. Prefer the iterative version in interviews unless asked.

**Reversing a sub-range** (positions `left..right`) is the same loop run `right − left + 1` times, starting from the node before `left`, followed by reconnecting both ends. A dummy head handles `left = 1`.

## Move 3: fast and slow pointers

Move `slow` one step and `fast` two steps per iteration. When `fast` reaches the end, `slow` is halfway.

**Middle of the list** (LeetCode 876):

```python
def middle(head: Optional[ListNode]) -> Optional[ListNode]:
    slow = fast = head
    while fast and fast.next:          # fast needs two nodes ahead to jump
        slow = slow.next
        fast = fast.next.next
    return slow                        # even length: the second middle
```

```text
1 → 2 → 3 → 4 → 5          slow: 1, 2, 3     fast: 1, 3, 5      → 3
1 → 2 → 3 → 4 → 5 → 6      slow: 1, 2, 3, 4  fast: 1, 3, 5, None → 4
```

Want the **first** middle for even lengths (handy for splitting a list in half)? Loop `while fast.next and fast.next.next`.

### Floyd's cycle detection

If the list has a cycle, `fast` never reaches `None`. Once both pointers are inside the loop, `fast` gains exactly one node per step on `slow`, so the gap closes by one each step and they **must meet** within one lap. If there's no cycle, `fast` hits the end. `O(n)` time, `O(1)` space, unlike a `set` of visited nodes, which is `O(n)` space.

```mermaid
flowchart LR
  A["1 (head)"] --> B["2"] --> C["3 (entrance)"] --> D["4"] --> E["5"] --> F["6"] --> C
```

**Worked example:** return the node where the cycle begins, or `None` (LeetCode 142).

```python
def cycle_start(head: Optional[ListNode]) -> Optional[ListNode]:
    slow = fast = head
    while fast and fast.next:
        slow = slow.next
        fast = fast.next.next
        if slow is fast:                  # met inside the cycle
            p = head
            while p is not slow:          # one from the head, one from the meeting point
                p = p.next
                slow = slow.next
            return p                      # they meet at the entrance
    return None
```

Why the second phase works. Let `a` = steps from head to the entrance, `b` = steps from the entrance to the meeting point, `c` = cycle length.

```text
slow walked   a + b
fast walked   2(a + b)  =  a + b + k·c     (it lapped the cycle k extra times)
so            a + b = k·c   →   a = k·c − b
```

Walking `a` steps from the meeting point is "go back `b`, plus whole laps", which lands exactly on the entrance. A pointer walking `a` steps from the head also lands there, so they meet at the entrance.

Dry run on the diagram, where `a = 2` (1 → 2 → 3) and `c = 4` (3, 4, 5, 6):

```text
phase 1   step   slow   fast
          0      1      1
          1      2      3      (1 → 2 → 3)
          2      3      5      (3 → 4 → 5)
          3      4      3      (5 → 6 → 3)
          4      5      5      (3 → 4 → 5)   meet at 5, so b = 2 and a + b = 4 = 1·c

phase 2   step   p      slow
          0      1      5
          1      2      6
          2      3      3      meet at 3, the entrance (after a = 2 steps)
```

Trace a table like this one rather than trusting a quick mental sketch. It's the habit that catches pointer bugs.

## Move 4: gap pointers (k-th from the end)

To find the k-th node from the end in one pass, start `lead` `k` nodes ahead of `trail`, then move both until `lead` falls off the end. The gap stays `k`, so `trail` ends `k` from the end.

```python
def kth_from_end(head: Optional[ListNode], k: int) -> Optional[ListNode]:
    lead = trail = head
    for _ in range(k):              # give lead a k-node head start
        if lead is None:
            return None             # fewer than k nodes
        lead = lead.next
    while lead:
        lead = lead.next
        trail = trail.next
    return trail
```

```text
k = 2        1 → 2 → 3 → 4 → 5 → None
start        T       L
end                      T       L = None     → trail at 4 (2nd from the end)
```

To **delete** that node instead, you need `trail` to stop one node **earlier** (at its predecessor). A dummy head in front makes that work even when the node to delete is the head.

## Move 5: split and join with dummy tails

Building one or more new lists from existing nodes? Give each a dummy and a `tail` pointer, append by rewiring `tail.next`, then join the pieces. The same "dummy + tail" shape merges two sorted lists.

**Worked example:** partition so nodes `< x` come before nodes `>= x`, keeping relative order (LeetCode 86).

```python
def partition(head: Optional[ListNode], x: int) -> Optional[ListNode]:
    before = b_tail = ListNode()        # dummy for nodes < x
    after = a_tail = ListNode()         # dummy for nodes >= x
    while head:
        if head.val < x:
            b_tail.next = head
            b_tail = head
        else:
            a_tail.next = head
            a_tail = head
        head = head.next
    a_tail.next = None                  # cut the old link, or you may create a cycle
    b_tail.next = after.next            # join: before-list then after-list
    return before.next
```

```text
input 1 → 4 → 3 → 2 → 5 → 2,  x = 3
node  goes to   before list      after list
1     before    1
4     after     1                4
3     after     1                4 → 3
2     before    1 → 2            4 → 3
5     after     1 → 2            4 → 3 → 5
2     before    1 → 2 → 2        4 → 3 → 5
join → 1 → 2 → 2 → 4 → 3 → 5 → None
```

The `a_tail.next = None` line matters: the last "after" node (5) still points at the old next node (2), which would create a cycle.

## Hash map + doubly linked list (the LRU idea)

An LRU (least recently used) cache needs `get` and `put` in `O(1)`, and evicts the least recently used key when full. No single structure does all of that:

- A **dict** gives `O(1)` lookup by key, but no order.
- A **doubly linked list** gives `O(1)` move-to-front and remove-from-back **if you already hold the node**, but slow lookup.

Together: the dict maps `key → node`, and the list keeps nodes in recency order.

```text
cache = { k1: node1, k2: node2, k3: node3 }

head <-> [k3] <-> [k1] <-> [k2] <-> tail
sentinel  most recent ... least recent  sentinel
```

```python
class DNode:
    def __init__(self, key: int = 0, val: int = 0):
        self.key = key            # stored so eviction can delete the dict entry
        self.val = val
        self.prev: Optional["DNode"] = None
        self.next: Optional["DNode"] = None
```

The operations, in words:

- **get(key)**: missing → -1. Found → unlink the node, re-insert it right after `head`, return its value.
- **put(key, val)**: exists → update the value and move it to the front. New → create a node, insert after `head`, add to the dict; if over capacity, the node just before `tail` is the least recent: unlink it and delete `cache[node.key]`.

Why **doubly** linked? Unlinking a node in the middle is `node.prev.next = node.next` and `node.next.prev = node.prev`: you need `prev` to do it in `O(1)`. Why **sentinel** `head` and `tail` nodes? So inserting and removing never has to check for `None` at the ends.

Python's `collections.OrderedDict` (with `move_to_end` and `popitem(last=False)`) does this internally. Mention it, but expect the interviewer to ask for the manual version.

## Complexity

| Move | Time | Space |
|---|---|---|
| Traverse / dummy-head edits | O(n) | O(1) |
| Iterative reversal | O(n) | O(1) |
| Recursive reversal | O(n) | O(n) call stack |
| Fast/slow (middle, cycle) | O(n) | O(1) |
| Gap pointers | O(n), one pass | O(1) |
| LRU get / put | O(1) | O(capacity) |

## Common variations

- **Combine moves**: find the middle, reverse the second half, then walk both halves together (palindrome checks, reordering).
- **Walk two lists together** with a carry or a comparison (adding numbers stored as lists, merging).
- **Merge k lists**: a heap of current heads (see [Heap / priority queue](pattern:heap-priority-queue)), or merge pairs repeatedly.
- **Copying a list with extra pointers**: a dict from old node to new node, then a second pass to wire pointers.
- **Arrays as linked lists**: when `nums[i]` is a valid index, `i → nums[i]` forms a list, and Floyd's algorithm applies.

:::warning[Common bugs]
- Rewiring `curr.next` before saving the old `curr.next`: the rest of the list is lost.
- `while fast.next` without checking `fast` first: `AttributeError: 'NoneType' object has no attribute 'next'`. Use `while fast and fast.next`.
- Returning `dummy` instead of `dummy.next`.
- Forgetting to set the new tail's `next` to `None`, which leaves a cycle (after reversal or partition).
- Comparing nodes with `==` when you mean identity: use `is`.
- Off-by-one with gap pointers: deleting needs the node **before** the target, so stop one step earlier.
- Recursion on long lists hits Python's recursion limit.
:::

## Problems in your plan

Hints only.

- [Reverse Linked List](problem:reverse-linked-list): Move 2, from memory, iteratively first, then recursively.
- [Merge Two Sorted Lists](problem:merge-two-sorted-lists): Move 5, dummy + tail, comparing the two heads.
- [Linked List Cycle](problem:linked-list-cycle): Floyd's, phase one only.
- [Reorder List](problem:reorder-list): combine three moves you know. Which ones?
- [Remove Nth Node From End of List](problem:remove-nth-node-from-end-of-list): gap pointers plus a dummy head; stop one node early.
- [LRU Cache](problem:lru-cache): dict + doubly linked list with sentinels; write the unlink and insert-at-front helpers first.
- Stretch: [Add Two Numbers](problem:add-two-numbers) (walk both lists with a carry, dummy + tail), [Copy List With Random Pointer](problem:copy-list-with-random-pointer) (old → new dict), [Find The Duplicate Number](problem:find-the-duplicate-number) (an array as a linked list, then Floyd's phase two), [Merge K Sorted Lists](problem:merge-k-sorted-lists) (heap of heads, or pairwise merging).

:::interview[Narrating a pointer manipulation]
"I'll do this in place with O(1) extra space. Because the head might be removed, I'll start with a dummy node pointing at the head, so every real node has a predecessor and I don't need a special case. I'll walk with a prev pointer and look at prev.next: if it should be removed I bypass it, otherwise I advance. At the end I return dummy.next. Let me trace it on 6, 1, 6, 2 with value 6 to check the pointer updates… That's O(n) time and O(1) space."
:::

## Check yourself

:::question[When should you use a dummy head node?]
Whenever the head might change: deleting nodes that could include the head, or building a new list (merging, partitioning). It gives every real node a predecessor, removes special cases, and you return `dummy.next`.
:::

:::question[Recall the iterative reversal loop and its complexity.]
`prev, curr = None, head`; while `curr`: save `nxt = curr.next`, flip `curr.next = prev`, then `prev = curr` and `curr = nxt`. Return `prev`. O(n) time, O(1) space.
:::

:::question[Why must the fast and slow pointers meet if there is a cycle?]
Once both are inside the cycle, fast gains exactly one node on slow per step, so the gap shrinks by one each step and can't be jumped over. They meet within one lap. Without a cycle, fast reaches None.
:::

:::question[After fast and slow meet, how do you find where the cycle starts, and why does it work?]
Start a pointer at the head and move it and slow one step at a time; they meet at the entrance. With a = head to entrance, b = entrance to meeting point and c = cycle length, 2(a + b) = a + b + kc gives a = kc − b, so walking a steps from the meeting point lands on the entrance.
:::

:::question[How do you find the k-th node from the end in one pass?]
Move a lead pointer k nodes ahead, then move lead and trail together until lead is None. Trail is then k from the end. To delete it, stop trail one node earlier (start both at a dummy head).
:::

:::question[Why does an LRU cache need both a hash map and a doubly linked list?]
The map gives O(1) lookup from key to node. The doubly linked list keeps recency order and lets you unlink any node and insert at the front in O(1), because each node knows its prev and next. Nodes store their key so eviction can delete the map entry.
:::

:::question[What is the space complexity of recursive reversal, and why might it fail in Python?]
O(n), because each node adds a stack frame. Python's default recursion limit is about 1,000, so long lists can raise RecursionError. The iterative version uses O(1) space.
:::
