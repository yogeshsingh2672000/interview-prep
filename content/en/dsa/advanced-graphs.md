---
title: Advanced Graphs
summary: Order dependencies with topological sort, group nodes with union-find, find weighted shortest paths with Dijkstra, build minimum spanning trees, and run BFS over state graphs, in Python.
week: 13
order: 12
minutes: 28
tags: [dsa, graphs, topological-sort, union-find, dijkstra, mst, python]
---

The [graphs lesson](pattern:graphs) gave you DFS and BFS. This lesson adds five tools that interviewers reach for once the plain versions aren't enough:

| Problem says | Tool |
|---|---|
| "prerequisites", "must come before", "order of tasks", "is it possible to finish?" | **Topological sort** |
| "connected?", "merge groups", "which edge creates a cycle?", connections arriving one at a time | **Union-Find** |
| "cheapest / fastest / shortest" with **different edge weights** (all non-negative) | **Dijkstra** |
| "connect everything at minimum total cost" | **Minimum spanning tree** (Prim or Kruskal) |
| "minimum number of moves" between **states** (words, lock codes, board positions) | **BFS on an implicit graph** |

:::tip[Spoiler guard]
Kahn's template is most of Course Schedule II, and the Dijkstra template is most of Network Delay Time. Learn the templates (that's the point of this lesson), but on the day, write them from memory and spend your 25 minutes on modelling: what the nodes and edges are, and which direction the edges point.
:::

## Topological sort

In a **directed acyclic graph** (DAG), a topological order lists the nodes so that every edge `u → v` has `u` before `v`. Think of a build order: you can't compile a module before its dependencies.

An order exists **if and only if the graph has no directed cycle**. So the same algorithm answers both "give me an order" and "is this even possible?".

### Kahn's algorithm (BFS with in-degrees)

The **in-degree** of a node is how many edges point into it, which is how many prerequisites it still has. Nodes with in-degree 0 can go first. When you "do" a node, its outgoing edges disappear, which may free up other nodes.

```python
from collections import defaultdict, deque

def topo_sort(n, edges):                      # edge (u, v): u must come before v
    graph = defaultdict(list)
    indegree = [0] * n
    for u, v in edges:
        graph[u].append(v)
        indegree[v] += 1

    q = deque(i for i in range(n) if indegree[i] == 0)
    order = []
    while q:
        node = q.popleft()
        order.append(node)
        for nei in graph[node]:
            indegree[nei] -= 1                # one prerequisite done
            if indegree[nei] == 0:
                q.append(nei)                 # all prerequisites done

    return order if len(order) == n else []   # fewer than n means a cycle
```

**Why the length check detects cycles:** nodes on a cycle wait on each other, so their in-degrees never reach 0 and they never enter the queue.

### DFS with three colours

A plain `visited` set isn't enough in **directed** graphs. In this diamond, DFS reaches D through B, then sees D again through C. D is visited, but that's **not** a cycle:

```mermaid
flowchart LR
  A((A)) --> B((B))
  A --> C((C))
  B --> D((D))
  C --> D
```

What matters is whether a node is **on the current DFS path**. Three states capture that:

- `WHITE`: not visited yet
- `GRAY`: on the current path (entered, not finished)
- `BLACK`: finished, with every descendant fully explored

Reaching a **GRAY** node means you've looped back onto your own path: a cycle. Appending each node when it turns BLACK (post-order) and reversing gives a topological order.

```python
def topo_sort_dfs(n, graph):                  # graph[u] = list of v with u -> v
    WHITE, GRAY, BLACK = 0, 1, 2
    color = [WHITE] * n
    order = []

    def dfs(node):
        color[node] = GRAY
        for nei in graph[node]:
            if color[nei] == GRAY:
                return False                  # back edge: cycle
            if color[nei] == WHITE and not dfs(nei):
                return False
        color[node] = BLACK
        order.append(node)                    # all descendants are done
        return True

    for node in range(n):
        if color[node] == WHITE and not dfs(node):
            return []
    return order[::-1]
```

### Worked example 1: Find All Possible Recipes from Given Supplies (LeetCode 2115)

You have `recipes`, the `ingredients` each recipe needs (which can include other recipes), and infinite `supplies`. Return every recipe you can make.

Model it as a dependency graph: each ingredient points to the recipes that need it. A recipe's in-degree is how many ingredients it's still missing. Supplies are already available, so they seed the queue.

```python
def findAllRecipes(recipes, ingredients, supplies):
    graph = defaultdict(list)                 # ingredient -> recipes needing it
    indegree = {}
    for recipe, needs in zip(recipes, ingredients):
        indegree[recipe] = len(needs)
        for item in needs:
            graph[item].append(recipe)

    q = deque(supplies)                       # things we already have
    made = []
    while q:
        item = q.popleft()
        for recipe in graph[item]:
            indegree[recipe] -= 1
            if indegree[recipe] == 0:         # every ingredient available
                made.append(recipe)
                q.append(recipe)              # it can now feed other recipes
    return made
```

Dry run: `recipes = ["bread", "sandwich"]`, `ingredients = [["yeast","flour"], ["bread","meat"]]`, `supplies = ["yeast","flour","meat"]`.

```text
pop       effect                         in-degrees (bread, sandwich)   made
start     queue = yeast, flour, meat     2, 2                           -
yeast     bread 2 -> 1                   1, 2                           -
flour     bread 1 -> 0  -> enqueue       0, 2                           bread
meat      sandwich 2 -> 1                0, 1                           bread
bread     sandwich 1 -> 0 -> enqueue     0, 0                           bread, sandwich
sandwich  nothing depends on it
```

Recipes that need a missing ingredient, or that depend on each other in a cycle, never reach in-degree 0, so they're correctly left out. Time is O(total ingredients + recipes + supplies).

**Colours in action** (Find Eventual Safe States, LeetCode 802): a node is "safe" if every path from it ends at a dead end, meaning it can't reach a cycle. With three colours: a node is safe exactly when its DFS finishes BLACK. A node left GRAY sits on or leads into a cycle.

```python
def eventualSafeNodes(graph):
    WHITE, GRAY, BLACK = 0, 1, 2
    color = [WHITE] * len(graph)

    def safe(node):
        if color[node] != WHITE:
            return color[node] == BLACK       # GRAY here means a cycle
        color[node] = GRAY
        for nei in graph[node]:
            if not safe(nei):
                return False                  # stays GRAY: unsafe
        color[node] = BLACK
        return True

    return [node for node in range(len(graph)) if safe(node)]
```

## Union-Find (disjoint set union)

Union-Find tracks which items are in the same group. It supports two operations, both in almost O(1):

- `find(x)`: which group is `x` in? It returns the group's **root**, a representative.
- `union(a, b)`: merge the groups of `a` and `b`.

Each group is a tree stored in a `parent` array, where the root is its own parent. Two speed-ups keep the trees flat:

- **Union by size (or rank):** attach the smaller tree under the larger one, so depth grows slowly.
- **Path compression:** after `find(x)` walks up to the root, point every node on that path directly at the root.

```python
class UnionFind:
    def __init__(self, n):
        self.parent = list(range(n))          # everyone starts as their own root
        self.size = [1] * n
        self.components = n

    def find(self, x):
        if self.parent[x] != x:
            self.parent[x] = self.find(self.parent[x])   # path compression
        return self.parent[x]

    def union(self, a, b):
        ra, rb = self.find(a), self.find(b)
        if ra == rb:
            return False                      # already connected: this edge is redundant
        if self.size[ra] < self.size[rb]:
            ra, rb = rb, ra
        self.parent[rb] = ra                  # smaller tree under the larger
        self.size[ra] += self.size[rb]
        self.components -= 1
        return True
```

After `union(0, 1)`, `union(1, 2)` and `union(3, 4)` on 5 nodes:

```mermaid
flowchart BT
  N1((1)) --> N0((0))
  N2((2)) --> N0
  N4((4)) --> N3((3))
```

Arrows point to parents. Roots 0 and 3 are the two groups, and `components == 2`.

With both speed-ups, a sequence of operations costs **O(α(n))** each, where α (the inverse Ackermann function) is at most 4 for any realistic n. Treat it as constant.

Two things union-find is great at:

- **Redundant edges / undirected cycles:** process edges one by one. If `union(u, v)` returns `False`, `u` and `v` were already connected, so this edge closes a cycle.
- **Counting groups as connections arrive:** `components` is always current, with no re-traversal.

::video{id="ibjEGG7ylHk" title="Union Find Introduction — WilliamFiset"}

### Worked example 2: Satisfiability of Equality Equations (LeetCode 990)

Equations look like `"a==b"` or `"b!=c"`, with single lowercase letters. Can all of them be true at once?

Equality is transitive, so `==` builds groups. Then any `!=` between two letters **in the same group** is a contradiction. Process all the `==` first, then check the `!=`.

```python
def equationsPossible(equations):
    uf = UnionFind(26)
    for eq in equations:
        if eq[1] == "=":                                       # "x==y"
            uf.union(ord(eq[0]) - ord("a"), ord(eq[3]) - ord("a"))
    for eq in equations:
        if eq[1] == "!":                                       # "x!=y"
            if uf.find(ord(eq[0]) - ord("a")) == uf.find(ord(eq[3]) - ord("a")):
                return False
    return True
```

Dry run: `["a==b", "b==c", "a!=c"]`.

```text
step        action                         parent (a, b, c)    groups
a==b        union(a, b): b under a          a, a, c             {a,b} {c}
b==c        find(b)=a, find(c)=c -> c under a   a, a, a         {a,b,c}
a!=c        find(a)=a, find(c)=a -> same group -> return False
```

O(n · α(26)) time, which is O(n), and O(1) space (26 letters).

## Dijkstra: shortest paths with weights

BFS counts edges. When edges have **different non-negative weights**, use Dijkstra: always expand the **closest unfinished node**, using a min-heap of `(distance, node)`.

```python
import heapq
from collections import defaultdict

def dijkstra(n, edges, src):                  # edges: (u, v, w), directed
    graph = defaultdict(list)
    for u, v, w in edges:
        graph[u].append((v, w))

    dist = [float("inf")] * n
    dist[src] = 0
    heap = [(0, src)]
    while heap:
        d, node = heapq.heappop(heap)
        if d > dist[node]:
            continue                          # stale entry: we already found better
        for nei, w in graph[node]:
            nd = d + w
            if nd < dist[nei]:                # relax the edge
                dist[nei] = nd
                heapq.heappush(heap, (nd, nei))
    return dist
```

Python's `heapq` has no "decrease key", so we push a new entry and **skip stale ones** when they're popped. That's the `d > dist[node]` line.

Dry run from node 0:

```mermaid
flowchart LR
  A((0)) -->|4| B((1))
  A -->|1| C((2))
  C -->|2| B
  B -->|1| D((3))
  C -->|5| D
```

```text
pop     dist [0, 1, 2, 3]       pushed               note
(0,0)   0, 4, 1, inf            (4,1) (1,2)
(1,2)   0, 3, 1, 6              (3,1) (6,3)          via 2, node 1 drops from 4 to 3
(3,1)   0, 3, 1, 4              (4,3)                via 1, node 3 drops from 6 to 4
(4,1)   -                       -                    stale: 4 > dist[1] = 3, skip
(4,3)   0, 3, 1, 4              -                    no outgoing edges
(6,3)   -                       -                    stale, skip
answer: [0, 3, 1, 4]
```

**Complexity:** O((V + E) log V), usually written **O(E log V)**.

**Why not negative weights?** Dijkstra assumes that once a node is popped, no later path can be cheaper, because adding more edges can only add cost. A negative edge breaks that. Example: `A→B` costs 2, `A→C` costs 5, `C→B` costs −4. Dijkstra finalises B at 2, but `A→C→B` costs 1. With negative weights, use **Bellman-Ford** (relax every edge V − 1 times, O(V·E)). Its "at most k rounds" version also handles "at most k edges" limits.

## Minimum spanning tree (MST)

Given an undirected weighted graph, an MST connects **all** nodes with **n − 1 edges** and the **minimum total weight**, with no cycles. Both classic algorithms are greedy, and both are provably correct.

**Kruskal:** sort all edges by weight and add each one that doesn't form a cycle. Union-find answers "would this edge form a cycle?".

```python
def kruskal(n, edges):                        # edges: (w, u, v)
    uf = UnionFind(n)
    total = used = 0
    for w, u, v in sorted(edges):
        if uf.union(u, v):                    # joins two different groups
            total += w
            used += 1
            if used == n - 1:
                break
    return total if used == n - 1 else -1     # -1: the graph isn't connected
```

**Prim:** grow one tree from a start node. Repeatedly take the cheapest edge that reaches a **new** node, using a heap (it looks a lot like Dijkstra, but the heap holds single edge weights, not path totals).

```python
def prim(n, graph):                           # graph[u] = [(v, w), ...], undirected
    visited = set()
    heap = [(0, 0)]                           # (edge weight, node); start at node 0
    total = 0
    while heap and len(visited) < n:
        w, node = heapq.heappop(heap)
        if node in visited:
            continue
        visited.add(node)
        total += w
        for nei, nw in graph[node]:
            if nei not in visited:
                heapq.heappush(heap, (nw, nei))
    return total if len(visited) == n else -1
```

On the same 4-node graph treated as undirected, Kruskal takes `0–2 (1)`, `1–3 (1)`, `2–1 (2)` and skips the rest: total **4**. Use Kruskal when you're given an edge list. Use Prim when the graph is dense or edges are implicit (for example, "every pair of points is connected").

## BFS on state graphs (concept)

Sometimes nodes aren't given at all. They're **states**, and edges are **single legal moves**. Generate neighbours on the fly and run the normal BFS. The first time you reach the target is the minimum number of moves.

Example, Open the Lock (LeetCode 752): a 4-wheel lock starts at `"0000"`. Each move turns one wheel by ±1 (wrapping 9↔0). Some codes are dead ends. What's the fewest moves to reach `target`?

```python
def openLock(deadends, target):
    dead = set(deadends)
    if "0000" in dead:
        return -1
    visited = {"0000"}
    q = deque([("0000", 0)])
    while q:
        state, moves = q.popleft()
        if state == target:
            return moves
        for i in range(4):                     # 8 neighbours: each wheel up or down
            d = int(state[i])
            for step in (1, -1):
                nxt = state[:i] + str((d + step) % 10) + state[i + 1:]
                if nxt not in visited and nxt not in dead:
                    visited.add(nxt)
                    q.append((nxt, moves + 1))
    return -1
```

There are at most 10⁴ states with 8 neighbours each, so it's fast. The recipe is always the same: **define the state, define one move, BFS**.

## Complexity summary

| Algorithm | Time | Space |
|---|---|---|
| Kahn's topological sort | O(V + E) | O(V + E) |
| DFS with colours | O(V + E) | O(V + E) |
| Union-Find, per operation | O(α(n)), effectively constant | O(V) |
| Dijkstra with a heap | O(E log V) | O(V + E) |
| Bellman-Ford | O(V · E) | O(V) |
| Kruskal | O(E log E) for the sort | O(V) |
| Prim with a heap | O(E log V) | O(V + E) |
| BFS on states | O(states × moves per state) | O(states) |

## Common bugs

:::warning[Advanced graph traps]
- **Edge direction in prerequisites.** `[a, b]` often means "b before a", so the edge is `b → a`. Draw one example before you code.
- **A plain visited set for directed cycle detection.** It reports false cycles on diamonds. Use three colours, or Kahn's length check.
- **Union without find:** `parent[a] = b` links the nodes, not their roots, and corrupts the trees. Always union `find(a)` and `find(b)`.
- **Dijkstra without the stale check,** which reprocesses outdated heap entries. It's slower, and wrong if you count or record things on pop.
- **Dijkstra with negative edges.** It silently gives wrong answers; use Bellman-Ford.
- **MST on a disconnected graph:** check that you used n − 1 edges (or visited all n nodes).
- **Marking visited on pop in Prim** is correct (unlike BFS), because the cheapest edge to a node is only known when it's popped. Don't copy the BFS habit here.
:::

## How to say it in an interview

:::interview[Narrating a dependency or shortest-path problem]
"The prerequisites form a directed graph, and the question is really whether it has a cycle. I'll use Kahn's algorithm: count in-degrees, start with every node that has none, and each time I process a node, decrement its neighbours, enqueuing any that hit zero. If I process all n nodes, there's no cycle and the processing order is a valid schedule. If I process fewer, the rest are stuck in a cycle. It's O(V + E). If the edges had weights and we wanted the cheapest route, I'd switch to Dijkstra with a min-heap, O(E log V), as long as no weights are negative."
:::

## Problems in your plan

- [Course Schedule](problem:course-schedule): cycle detection in a directed graph, using Kahn's length check or three colours.
- [Course Schedule II](problem:course-schedule-ii): return the topological order itself. Get the edge direction right.
- [Redundant Connection](problem:redundant-connection): union-find. The edge whose `union` fails is the answer.
- [Network Delay Time](problem:network-delay-time): Dijkstra from the source. The answer depends on the farthest node, and on whether any node is unreachable.
- [Min Cost to Connect All Points](problem:min-cost-to-connect-all-points): an MST on a complete graph with Manhattan-distance weights. Prim's fits naturally.
- [Word Ladder](problem:word-ladder): BFS on a state graph where neighbours differ by one letter. Generating neighbours efficiently is the real problem.
- Stretch: [Cheapest Flights Within K Stops](problem:cheapest-flights-within-k-stops): shortest path with a limit on the number of edges. Think Bellman-Ford limited to k + 1 rounds.

## Check yourself

:::question[When does a topological order exist, and how does Kahn's algorithm detect when it doesn't?]
Only in a directed acyclic graph. Kahn's repeatedly removes nodes with in-degree 0. Nodes on a cycle always have a remaining in-degree from each other, so they're never removed. If the output has fewer than n nodes, there's a cycle.
:::

:::question[Why isn't a single visited set enough to detect cycles in a directed graph?]
A node can be reached twice through different paths without any cycle (a diamond: A→B→D and A→C→D). You need to know whether a node is on the current DFS path, so use three states: unvisited, in progress (GRAY), and done. Meeting a GRAY node means a cycle.
:::

:::question[What two optimisations make union-find nearly O(1), and what does each do?]
Path compression makes every node visited during `find` point directly to the root, which flattens the tree. Union by size or rank attaches the smaller tree under the larger one, so trees stay shallow. Together they give O(α(n)) amortised per operation, where α is at most 4 in practice.
:::

:::question[How does union-find detect a redundant edge in an undirected graph?]
Process edges in order. For each edge (u, v), if `find(u) == find(v)`, the two endpoints are already connected, so this edge closes a cycle and is redundant. Otherwise, union them.
:::

:::question[Why does Dijkstra fail with negative edge weights?]
It finalises a node when it's popped from the heap, assuming no later path can be cheaper because adding edges only increases cost. A negative edge can make a longer path cheaper after a node has already been finalised. Bellman-Ford handles negative weights in O(V·E).
:::

:::question[What is the time complexity of Dijkstra with a binary heap, and why is the stale-entry check needed?]
O(E log V): each edge relaxation may push onto a heap of size O(E), and log E = O(log V). Python's heapq can't decrease a key, so we push duplicates. The check `if d > dist[node]: continue` skips outdated entries.
:::

:::question[How do Kruskal's and Prim's algorithms differ?]
Kruskal sorts all edges and adds each one that joins two different components, using union-find to check: O(E log E), good for edge lists. Prim grows one tree from a start node, always taking the cheapest edge to an unvisited node from a min-heap: O(E log V), good for dense or implicit graphs. Both produce an MST.
:::

:::question[How do you approach "minimum number of moves" when the graph isn't given?]
Treat each configuration as a node and each legal move as an edge, and generate neighbours on the fly. Run BFS from the start state with a visited set. The first time you pop the target, its distance is the minimum number of moves.
:::
