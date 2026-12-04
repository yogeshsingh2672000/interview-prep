---
title: Trees
summary: Traverse binary trees with DFS and BFS, write the two recursive shapes (return values up, pass state down), and use BST ordering, in Python.
week: 8
order: 7
minutes: 25
tags: [dsa, trees, dfs, bfs, recursion, bst, python]
---

Most tree problems come down to one sentence: **do some work at every node, using what the children tell you or what the ancestors passed down.** Once you can write that recursion without thinking, about 80% of tree mediums feel the same.

This lesson covers the node class, the vocabulary, the four traversals (recursive and iterative), BFS by level, the two recursive shapes, and binary search trees.

:::tip[Spoiler guard]
The BFS-by-level template is very close to Binary Tree Level Order Traversal (week 9). For an honest attempt, either try that problem before reading the BFS section, or read it now and write the code from memory on the day.
:::

## How to recognise it

- The input is a `root: TreeNode` (obviously), or something hierarchical: folders, org charts, comment threads, expression trees.
- The question is about **depth, height, paths, levels, ancestors, subtrees** or **"for every node"**.
- "Level by level", "closest to the root", "rightmost on each level" → **BFS**.
- "Sorted", "kth smallest", "in a valid range" on a **BST** → use the ordering, usually **in-order**.

## TreeNode and terminology

LeetCode always uses this class:

```python
class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right
```

Here's the tree used through this lesson:

```mermaid
flowchart TD
  A((8)) --> B((3))
  A --> C((10))
  B --> D((1))
  B --> E((6))
  C --> F((14))
```

| Term | Meaning (on this tree) |
|---|---|
| root | the top node (8) |
| leaf | a node with no children (1, 6, 14) |
| subtree | a node plus everything below it (3, 1, 6 is the subtree at 3) |
| depth of a node | edges from the root down to it (depth of 6 is 2) |
| height of a tree | longest root-to-leaf path. LeetCode's "max depth" counts **nodes**, so this tree is 3 |
| level | all nodes at the same depth ([3, 10] is level 1) |
| balanced | at every node, the left and right heights differ by at most 1 |
| BST | every value in the left subtree < node < every value in the right subtree |

## DFS: the three orders

DFS goes as deep as possible before backtracking. The only difference between the orders is **where you "visit" the node** relative to the two recursive calls.

```python
def dfs(node):
    if not node:          # base case: empty subtree
        return
    # pre-order:  visit here  -> 8, 3, 1, 6, 10, 14
    dfs(node.left)
    # in-order:   visit here  -> 1, 3, 6, 8, 10, 14
    dfs(node.right)
    # post-order: visit here  -> 1, 6, 3, 14, 10, 8
```

- **Pre-order** (node, left, right): the parent is handled before its children. Use it to pass information *down*, or to copy or serialise a tree.
- **In-order** (left, node, right): on a BST this produces **sorted order**.
- **Post-order** (left, right, node): the children are finished before the parent. Use it whenever a node's answer depends on its children's answers.

### Iterative DFS with a stack

Recursion uses the call stack for you. Interviewers sometimes ask for the explicit-stack version, and it avoids Python's recursion limit on very deep trees.

Pre-order: pop a node, visit it, push right first so left is popped first.

```python
def preorder_iter(root):
    out = []
    stack = [root] if root else []
    while stack:
        node = stack.pop()
        out.append(node.val)
        if node.right:
            stack.append(node.right)   # pushed first, popped last
        if node.left:
            stack.append(node.left)
    return out
```

In-order: slide left as far as you can, pop, visit, then switch to the right subtree.

```python
def inorder_iter(root):
    out, stack, node = [], [], root
    while stack or node:
        while node:                    # go left as far as possible
            stack.append(node)
            node = node.left
        node = stack.pop()             # leftmost unvisited node
        out.append(node.val)
        node = node.right              # then do its right subtree
    return out
```

:::tip[Post-order without the pain]
Run the pre-order loop but push **left before right**. That visits node, right, left. Reverse the output and you get left, right, node, which is post-order.
:::

## BFS: level by level

BFS uses a queue, so nodes come out in order of their distance from the root. The key trick is reading `len(q)` **before** the inner loop: that number is exactly the size of the current level.

```python
from collections import deque

def bfs_by_level(root):
    if not root:
        return
    q = deque([root])
    while q:
        for _ in range(len(q)):        # exactly one level
            node = q.popleft()
            # ... process node ...
            if node.left:
                q.append(node.left)
            if node.right:
                q.append(node.right)
        # ... one level finished ...
```

Mini example (Average of Levels in Binary Tree, LeetCode 637): sum each level and divide by its size.

```python
def averageOfLevels(root):
    res, q = [], deque([root])
    while q:
        level_sum, n = 0, len(q)
        for _ in range(n):
            node = q.popleft()
            level_sum += node.val
            if node.left:
                q.append(node.left)
            if node.right:
                q.append(node.right)
        res.append(level_sum / n)
    return res
```

On our tree the queue holds `[8]`, then `[3, 10]`, then `[1, 6, 14]`, so the answer is `[8.0, 6.5, 7.0]`.

::video{id="fAAZixBzIAI" title="Binary Tree Algorithms for Technical Interviews — freeCodeCamp.org (Alvin Zablan)"}

The course codes in JavaScript, but DFS, BFS and the recursive "trust the children" idea carry straight over to Python.

## The recursion mental model

Write every recursive tree function in three steps:

1. **Define the contract in words.** For example, "`f(node)` returns the sum of the subtree rooted at `node`."
2. **Handle the empty tree.** What does `f(None)` return? Usually `0`, `True`, `None` or `float("-inf")`.
3. **Trust the contract for the children** (the leap of faith), then combine their answers with the current node.

Don't trace the whole recursion in your head. Check the base case, then check that one level combines its children correctly.

**Space cost:** the call stack holds one frame per node on the current path, so it's **O(h)**, where h is the height. That's O(log n) for a balanced tree and O(n) for a skewed one (a linked list in disguise). Say this in interviews; it's a common follow-up.

## Shape 1: return values up (post-order)

The node asks both children for something, combines the answers, and returns a value to its parent. Height, size, sums and "is this subtree valid?" all look like this.

Often the value you **return to your parent** is different from the value you **record as the answer**. When that happens, keep the answer in a variable outside the recursion.

```python
def solve(root):
    best = 0                              # answer recorded at any node

    def dfs(node):
        nonlocal best
        if not node:
            return 0                      # base value for an empty subtree
        left = dfs(node.left)
        right = dfs(node.right)
        best = max(best, ...)             # what this node contributes to the answer
        return ...                        # what the parent needs from this node

    dfs(root)
    return best
```

### Worked example: Binary Tree Tilt (LeetCode 563)

The tilt of a node is `|sum of left subtree − sum of right subtree|`. Return the sum of every node's tilt.

The parent needs the **subtree sum**, but we record the **tilt**. That's exactly the "return one thing, record another" split.

```python
def findTilt(root):
    total_tilt = 0

    def subtree_sum(node):
        nonlocal total_tilt
        if not node:
            return 0
        left = subtree_sum(node.left)
        right = subtree_sum(node.right)
        total_tilt += abs(left - right)       # record
        return left + right + node.val        # hand up

    subtree_sum(root)
    return total_tilt
```

Dry run on `[4, 2, 9, 3, 5, null, 7]`:

```mermaid
flowchart TD
  A((4)) --> B((2))
  A --> C((9))
  B --> D((3))
  B --> E((5))
  C --> F((7))
```

```text
post-order   left  right  tilt  returns  total_tilt
node 3         0     0      0      3         0
node 5         0     0      0      5         0
node 2         3     5      2     10         2
node 7         0     0      0      7         2
node 9         0     7      7     16         9
node 4        10    16      6     30        15   -> answer 15
```

Each node is visited once, so it's O(n) time and O(h) space.

## Shape 2: pass state down (pre-order)

Here the information flows the other way: each node receives something from its ancestors (a running total, the max so far, an allowed range) and passes an updated version to its children.

```python
def dfs(node, state):
    if not node:
        return ...                        # often: the answer for this finished path
    state = update(state, node)           # include this node
    return combine(dfs(node.left, state), dfs(node.right, state))
```

Because `state` is a plain argument, each branch gets its own copy, so there's nothing to undo.

### Worked example: Maximum Difference Between Node and Ancestor (LeetCode 1026)

Find the max `|a.val − b.val|` where `a` is an ancestor of `b`.

Brute force compares every pair: O(n²). The trick is that along a root-to-leaf path, the best difference is just `max − min` of that path. So pass the path's `lo` and `hi` down, and when you fall off a leaf, report `hi − lo`.

```python
def maxAncestorDiff(root):
    def dfs(node, lo, hi):
        if not node:
            return hi - lo                    # path finished: its best difference
        lo = min(lo, node.val)
        hi = max(hi, node.val)
        return max(dfs(node.left, lo, hi), dfs(node.right, lo, hi))

    return dfs(root, root.val, root.val)
```

Dry run on `[8, 3, 10, 1, 6, null, 14, null, null, 4, 7, 13]`:

```text
root-to-leaf path     lo   hi   hi - lo
8 -> 3 -> 1            1    8      7
8 -> 3 -> 6 -> 4       3    8      5
8 -> 3 -> 6 -> 7       3    8      5
8 -> 10 -> 14 -> 13    8   14      6
answer = 7
```

O(n) time, O(h) space.

## Binary search trees

The BST rule applies to **whole subtrees**, not just direct children: everything left of 8 is smaller than 8, including the 6 deep inside.

That gives you two superpowers.

**1. Search in O(h).** Each comparison throws away one whole subtree.

```python
def search_bst(node, target):
    while node and node.val != target:
        node = node.left if target < node.val else node.right
    return node
```

**2. In-order traversal visits values in sorted order.** So any "sorted" question about a BST becomes an in-order walk where you remember the previous value.

Mini example (Minimum Absolute Difference in BST, LeetCode 530): in sorted order, the closest pair is always adjacent, so compare each value with the previous one.

```python
def getMinimumDifference(root):
    best, prev = float("inf"), None

    def inorder(node):
        nonlocal best, prev
        if not node:
            return
        inorder(node.left)
        if prev is not None:
            best = min(best, node.val - prev)
        prev = node.val
        inorder(node.right)

    inorder(root)
    return best
```

**Bounds flow down.** Every node in a BST lives inside a window `(low, high)` set by its ancestors. Going left, the window's upper end becomes the parent's value; going right, the lower end does. On our tree, 6 must lie in `(3, 8)`: greater than 3 because it's in 3's right subtree, and less than 8 because it's in 8's left subtree. This is Shape 2 with a pair of bounds as the state.

```mermaid
flowchart TD
  A["8 in (-inf, inf)"] --> B["3 in (-inf, 8)"]
  A --> C["10 in (8, inf)"]
  B --> D["1 in (-inf, 3)"]
  B --> E["6 in (3, 8)"]
  C --> F["14 in (10, inf)"]
```

## Complexity

| Operation | Time | Space |
|---|---|---|
| Any full DFS (recursive or stack) | O(n) | O(h): O(log n) balanced, O(n) skewed |
| BFS level order | O(n) | O(w): the widest level, up to about n/2 |
| BST search, insert | O(h) | O(1) iterative |
| In-order walk of a BST, stopped early after k nodes | O(h + k) | O(h) |

## Variations

- **Two trees at once:** recurse on `(a, b)` pairs, for example to compare or merge trees. Handle the "both None" and "one None" base cases first.
- **DFS with depth:** pass `depth` down to get level information without a queue (for example, record the first node you see at each depth).
- **Build a tree from traversals:** pre-order tells you the root, and in-order tells you what's left and right of it.
- **Search results bubble up:** for example, the lowest common ancestor in a *general* binary tree (not a BST) returns "did I find p or q in this subtree?" from each child, and the first node where both sides say yes is the answer.

## Common bugs

:::warning[Tree traps]
- **Missing the `if not node` base case**, which gives `AttributeError: 'NoneType' object has no attribute 'left'`.
- **Assigning to an outer variable without `nonlocal`.** `best = max(best, x)` inside a nested function raises `UnboundLocalError`. Use `nonlocal best` (or a one-item list).
- **Checking a BST only against direct children.** A node can beat its parent and still break the rule for its grandparent. Pass the bounds down.
- **`list.pop(0)` as a queue.** That's O(n) per pop; use `collections.deque` and `popleft()`.
- **Reading `len(q)` inside the loop instead of before it,** which mixes levels together.
- **Counting height in nodes in one place and edges in another.** Pick one and say it out loud.
- **Deep skewed trees in Python:** the default recursion limit is about 1000 frames. Use an iterative version if the tree can be that deep.
:::

## How to say it in an interview

:::interview[Narrating a tree problem]
"Since the answer at each node depends on its subtrees, I'll use a post-order DFS. Let me define the helper first: `dfs(node)` returns the height of the subtree at `node`, and an empty tree has height 0. I'll trust the recursive calls for the children and combine them at this node. The answer I want isn't necessarily the root's return value, so I'll track it in a separate variable that I update at every node. Every node is visited once, so it's O(n) time, and the recursion stack is O(h): log n if the tree is balanced, n in the worst case for a skewed tree."
:::

## Problems in your plan

- [Invert Binary Tree](problem:invert-binary-tree): any DFS order works. The work at each node is purely local.
- [Maximum Depth of Binary Tree](problem:maximum-depth-of-binary-tree): Shape 1 (return up), or BFS counting levels.
- [Same Tree](problem:same-tree): DFS on two trees at once; get the None/None and None/value cases right first.
- [Diameter of Binary Tree](problem:diameter-of-binary-tree): Shape 1, where what you return differs from what you record.
- [Balanced Binary Tree](problem:balanced-binary-tree): Shape 1; return a height, and find a way to signal "already unbalanced".
- [Subtree of Another Tree](problem:subtree-of-another-tree): reuse a "same tree" check at every node.
- [Lowest Common Ancestor of a BST](problem:lowest-common-ancestor-of-a-binary-search-tree): use BST ordering to decide which way to walk.
- [Binary Tree Level Order Traversal](problem:binary-tree-level-order-traversal): the BFS-by-level template.
- [Binary Tree Right Side View](problem:binary-tree-right-side-view): BFS by level. Which node of each level do you keep?
- [Validate Binary Search Tree](problem:validate-binary-search-tree): Shape 2, passing bounds down.
- [Kth Smallest Element in a BST](problem:kth-smallest-element-in-a-bst): in-order means sorted, so stop early.
- Stretch: [Count Good Nodes in Binary Tree](problem:count-good-nodes-in-binary-tree): Shape 2 with "max so far" as the state.
- Stretch: [Construct Binary Tree from Preorder and Inorder Traversal](problem:construct-binary-tree-from-preorder-and-inorder-traversal): pre-order gives the root, and in-order splits left from right.

## Check yourself

:::question[Which traversal of a BST gives the values in sorted order, and why?]
In-order (left, node, right). Every value in the left subtree is smaller than the node and every value in the right subtree is larger, so visiting left, then node, then right produces values in increasing order at every level of the recursion.
:::

:::question[What is the space complexity of recursive DFS on a binary tree?]
O(h), where h is the height, because the call stack holds one frame per node on the current root-to-node path. That's O(log n) for a balanced tree and O(n) for a skewed tree.
:::

:::question[In BFS level-order traversal, why do you read len(q) before the inner loop?]
At that moment the queue holds exactly the nodes of one level. As you pop them you append their children, so the queue's length changes during the loop. Capturing the size first lets you process exactly one level per outer iteration.
:::

:::question[How do you tell "return values up" problems from "pass state down" problems?]
If a node's answer depends on its subtrees (height, subtree sum, is the subtree valid), compute it in post-order from the children's return values. If a node needs information about its ancestors or the path from the root (running sum, max so far, allowed range), pass it down as arguments in pre-order.
:::

:::question[When do you need a variable outside the recursive helper?]
When the final answer isn't simply the root's return value, for example when the best path or best tilt could be found at any node. The helper returns what the parent needs and updates the outer variable (with `nonlocal` in Python) with what the answer needs.
:::

:::question[How do you do pre-order traversal iteratively, and why push the right child first?]
Use a stack that starts with the root. Pop a node, visit it, then push its right child and then its left child. The stack is last-in, first-out, so pushing right first means the left child is popped and visited first, which preserves node, left, right order.
:::

:::question[Why isn't comparing each node with its two children enough to validate a BST?]
The BST rule applies to whole subtrees. A node deep in the left subtree can be greater than its parent's ancestor while still being correct relative to its parent. You need to pass down the allowed `(low, high)` range from all ancestors, or check that an in-order traversal is strictly increasing.
:::

:::question[What is the time complexity of searching a BST, and when is it bad?]
O(h): each comparison discards one subtree. A balanced BST gives O(log n), but a BST built from sorted input degenerates into a linked list with h = n, giving O(n).
:::
