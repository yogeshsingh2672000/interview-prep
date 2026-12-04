---
title: Graphs
summary: Represent graphs and grids in Python, write DFS and BFS from memory, count connected components, use multi-source BFS for shortest steps, and detect simple cycles.
week: 12
order: 11
minutes: 22
tags: [dsa, graphs, bfs, dfs, grids, python]
---

A graph is just **things (nodes) and connections (edges)**. Trees are graphs with no cycles and one root; linked lists are graphs where each node has one outgoing edge. The new ideas in general graphs are that **cycles exist**, so you need a `visited` set, and that **there may be several disconnected pieces**, so you start a search from every unvisited node.

Most interview graph problems use only two algorithms, DFS and BFS, plus a few patterns built on them.

## How to recognise it

- Explicit connections: "edges", "roads", "flights", "friends", "prerequisites", "neighbours".
- **A 2-D grid** where you move between adjacent cells: islands, regions, mazes, spreading.
- "Connected", "reachable", "number of groups/regions/islands", "can you get from A to B".
- **"Minimum number of steps/moves/minutes"** with every step costing the same → **BFS**.
- Something **spreading from several places at once** (fire, rot, water, distance to the nearest X) → **multi-source BFS**.
- Dependencies and ordering ("must happen before") → [topological sort](pattern:advanced-graphs).

## Representations

**Adjacency list (the default).** From an edge list, use a `defaultdict(list)`:

```python
from collections import defaultdict

def build_graph(edges):
    graph = defaultdict(list)
    for u, v in edges:
        graph[u].append(v)
        graph[v].append(u)        # remove this line for a directed graph
    return graph
```

Edges `[(0,1), (1,2), (3,4)]` give `{0: [1], 1: [0, 2], 2: [1], 3: [4], 4: [3]}`:

```mermaid
flowchart LR
  N0((0)) --- N1((1))
  N1 --- N2((2))
  N3((3)) --- N4((4))
```

That's two **connected components**: `{0, 1, 2}` and `{3, 4}`.

**Adjacency matrix:** `matrix[u][v] == 1` means an edge. It uses O(V²) space and you scan a whole row to find neighbours. Some problems hand you one directly.

**Grids are implicit graphs.** Each cell is a node, and edges go to the 4 neighbours (sometimes 8). Don't build an adjacency list; generate neighbours on the fly with a directions array:

```python
DIRS = ((1, 0), (-1, 0), (0, 1), (0, -1))     # down, up, right, left

for dr, dc in DIRS:
    nr, nc = r + dr, c + dc
    if 0 <= nr < rows and 0 <= nc < cols:     # bounds check FIRST
        ...                                   # (nr, nc) is a neighbour
```

## DFS templates

Go deep first. Recursive is the shortest to write:

```python
def dfs(node, graph, visited):
    visited.add(node)
    for nei in graph[node]:
        if nei not in visited:
            dfs(nei, graph, visited)
```

Iterative, with an explicit stack (no recursion-limit worries on huge inputs):

```python
def dfs_iter(start, graph):
    visited, stack = {start}, [start]
    while stack:
        node = stack.pop()
        for nei in graph[node]:
            if nei not in visited:
                visited.add(nei)
                stack.append(nei)
    return visited
```

## BFS template

Go wide first, using a queue. Because BFS explores in rings (all nodes 1 step away, then all 2 steps away, and so on), **the first time BFS reaches a node is along a shortest path**, as long as every edge costs the same.

```python
from collections import deque

def shortest_steps(start, target, graph):
    visited = {start}
    q = deque([(start, 0)])                 # (node, distance from start)
    while q:
        node, dist = q.popleft()
        if node == target:
            return dist
        for nei in graph[node]:
            if nei not in visited:
                visited.add(nei)            # mark when you ENQUEUE
                q.append((nei, dist + 1))
    return -1                               # unreachable
```

If you need the step count per layer instead (for example, "minutes elapsed"), use the `for _ in range(len(q))` level loop from the [trees lesson](pattern:trees) and add 1 after each level.

::video{id="KiCBXu4P-2Y" title="Breadth First Search grid shortest path — WilliamFiset"}

This is a clear walkthrough of BFS on a grid: direction vectors, a queue, a visited matrix, and counting layers. The code is pseudocode, not Python.

## Visited: why and when

- **Why:** graphs can have cycles. Without `visited`, DFS loops forever and BFS re-adds nodes endlessly.
- **When (BFS):** mark a node **when you push it**, not when you pop it. Otherwise the same node can be queued many times before it's first popped.
- **What:** a `set` of nodes, or of `(r, c)` tuples for grids. On grids you can often **overwrite the cell** instead (for example, set land to `"0"` or a colour), which saves memory. Mention it if mutating the input is acceptable.

## Connected components and flood fill

To count groups, loop over **every** node and start a search from each one that isn't visited yet. Each new start is a new component.

```python
def count_components(n, edges):
    graph = build_graph(edges)
    visited = set()
    count = 0
    for node in range(n):
        if node not in visited:
            count += 1                      # found a new component
            dfs(node, graph, visited)       # mark all of it
    return count
```

### Worked example 1: Flood Fill (LeetCode 733)

Starting from pixel `(sr, sc)`, recolour it and every 4-directionally connected pixel of the **same original colour** to `color`. This is the paint-bucket tool.

```python
def floodFill(image, sr, sc, color):
    rows, cols = len(image), len(image[0])
    original = image[sr][sc]
    if original == color:
        return image                      # nothing to do, and avoids infinite recursion

    def fill(r, c):
        if r < 0 or c < 0 or r == rows or c == cols or image[r][c] != original:
            return
        image[r][c] = color               # recolouring doubles as "visited"
        fill(r + 1, c)
        fill(r - 1, c)
        fill(r, c + 1)
        fill(r, c - 1)

    fill(sr, sc)
    return image
```

Dry run: `image = [[1,1,1],[1,1,0],[1,0,1]]`, start `(1,1)`, `color = 2`:

```text
start            after DFS reaches every connected 1
1 1 1            2 2 2
1 1 0            2 2 0
1 0 1            2 0 1   <- bottom-right 1 isn't connected (0s block it)
```

Why the `original == color` guard? Without it, recoloured cells still equal `original`, so `fill` keeps revisiting them until the recursion limit. Recolouring only works as a visited marker if the new colour differs.

**Complexity:** each cell is recoloured at most once, so O(R · C) time and O(R · C) recursion depth in the worst case (a snake-shaped region).

## Multi-source BFS

Sometimes the question is "how far is each cell from the **nearest** source?", with many sources. Running a BFS from each source is O(sources × grid). Instead, **put every source in the queue at distance 0** and run one BFS. The waves expand from all sources together, and each cell is first reached by its nearest source.

### Worked example 2: 01 Matrix (LeetCode 542)

For every cell, return the distance to the nearest 0.

```python
def updateMatrix(mat):
    rows, cols = len(mat), len(mat[0])
    dist = [[-1] * cols for _ in range(rows)]     # -1 = not reached yet
    q = deque()
    for r in range(rows):
        for c in range(cols):
            if mat[r][c] == 0:
                dist[r][c] = 0
                q.append((r, c))                  # every 0 is a source

    while q:
        r, c = q.popleft()
        for dr, dc in DIRS:
            nr, nc = r + dr, c + dc
            if 0 <= nr < rows and 0 <= nc < cols and dist[nr][nc] == -1:
                dist[nr][nc] = dist[r][c] + 1
                q.append((nr, nc))
    return dist
```

Dry run on `[[0,0,0],[0,1,0],[1,1,1]]` (`.` = not reached yet):

```text
sources (wave 0)   after wave 1      after wave 2
0 0 0              0 0 0             0 0 0
0 . 0              0 1 0             0 1 0
. . .              1 . 1             1 2 1
```

The middle-bottom cell isn't adjacent to any 0, so it's reached in wave 2 from a wave-1 cell. `dist` doubles as the visited marker (`-1` = unvisited).

O(R · C) time and space: every cell enters the queue once.

## Cycle detection (undirected)

In an undirected graph, every edge appears in both directions, so seeing your **parent** again isn't a cycle. Seeing **any other** visited node is.

```python
def has_cycle_undirected(n, edges):
    graph = build_graph(edges)
    visited = set()

    def dfs(node, parent):
        visited.add(node)
        for nei in graph[node]:
            if nei == parent:
                continue                  # the edge we came in on
            if nei in visited or dfs(nei, node):
                return True
        return False

    return any(node not in visited and dfs(node, -1) for node in range(n))
```

Related facts worth knowing:

- A graph with n nodes is a **tree** exactly when it's connected and has n − 1 edges.
- **Directed** graphs need a different check (a node on the *current path*, not just visited). That's in [advanced graphs](pattern:advanced-graphs), along with union-find, which detects undirected cycles edge by edge.

## Cloning a graph (concept)

To deep-copy a graph with cycles, keep a hash map **original node → its copy**. Traverse the original with DFS or BFS. The first time you meet a node, create its copy and store it in the map. To wire up neighbours, look each one up in the map, creating it if needed. The map does double duty as the visited set, which is what stops cycles from looping forever. It's the same trick as copying a linked list with random pointers.

## Complexity

| Representation and algorithm | Time | Space |
|---|---|---|
| DFS or BFS, adjacency list | O(V + E) | O(V) visited + stack or queue |
| DFS or BFS, adjacency matrix | O(V²) | O(V) |
| DFS or BFS, R × C grid | O(R · C) | O(R · C) |
| Building an adjacency list | O(V + E) | O(V + E) |

O(V + E) means you touch every node once and every edge once (twice for undirected), which is as good as it gets.

## Common bugs

:::warning[Graph traps]
- **Negative indexes don't crash in Python.** `grid[-1][c]` silently reads the last row. Always bounds-check (`0 <= nr < rows`) **before** indexing.
- **Marking visited on pop in BFS,** so the same cell gets queued many times. Mark when you append.
- **Starting only one search** when the graph may have several components. Loop over every node or cell.
- **`list.pop(0)` as a queue.** That's O(n) per pop; use `deque.popleft()`.
- **Mixing up rows and columns:** `grid[r][c]`, with `rows = len(grid)` and `cols = len(grid[0])`.
- **Deep recursion on big grids.** A 300 × 300 grid of land can recurse 90,000 deep. Python's default limit is about 1,000, so use BFS or an iterative stack when the input can be large (or raise it with `sys.setrecursionlimit`).
- **Forgetting the reverse edge** when building an undirected adjacency list.
:::

## How to say it in an interview

:::interview[Narrating a graph solution]
"I'll model this as a graph: each cell is a node, with edges to its four neighbours. Since every move costs the same and we want the minimum number of steps, BFS is the right tool, because it visits nodes in order of distance. There are several starting points, so I'll put all of them in the queue at distance zero and run a single multi-source BFS. I'll mark cells visited when I enqueue them so nothing is processed twice. Each cell enters the queue at most once, so it's O(rows times columns) time and space."
:::

## Problems in your plan

- [Number of Islands](problem:number-of-islands): count connected components on a grid, starting a search from every unvisited land cell.
- [Max Area of Island](problem:max-area-of-island): the same, but the DFS **returns** the size of the component it covered.
- [Clone Graph](problem:clone-graph): a hash map from original to copy, which also serves as the visited set.
- [Rotting Oranges](problem:rotting-oranges): multi-source BFS, counting layers as time. Check for oranges that never rot.
- [Pacific Atlantic Water Flow](problem:pacific-atlantic-water-flow): think in reverse. Search inward from each ocean's border and intersect the two visited sets.
- [Surrounded Regions](problem:surrounded-regions): think in reverse. Mark what's connected to the border first, then flip everything else.
- Week 13: [Course Schedule](problem:course-schedule), [Course Schedule II](problem:course-schedule-ii), [Redundant Connection](problem:redundant-connection) and [Word Ladder](problem:word-ladder) build on this lesson but are covered in [advanced graphs](pattern:advanced-graphs).

## Check yourself

:::question[Why does BFS find the shortest path in an unweighted graph?]
BFS explores in rings: every node at distance 1, then every node at distance 2, and so on, because the queue is first-in, first-out. So the first time a node is reached, it's along a path with the fewest edges. With weighted edges this breaks, and you need Dijkstra.
:::

:::question[In BFS, should you mark a node visited when you push it or when you pop it?]
When you push it. If you wait until popping, the same node can be added to the queue many times by different neighbours before it's processed, which wastes time and can cause wrong counts.
:::

:::question[How do you count connected components?]
Loop over every node. Each time you find one that isn't visited, increment the count and run a DFS or BFS from it to mark its whole component. The number of times you start a search is the number of components. It's O(V + E) overall.
:::

:::question[What is multi-source BFS, and when do you use it?]
You put all source nodes in the queue at distance 0 and run one BFS. Waves expand from every source at once, so each node is first reached by its nearest source. Use it for "distance to the nearest X" or for anything that spreads from several places at the same time. It's O(V + E) instead of running one BFS per source.
:::

:::question[What is the time complexity of DFS or BFS on an adjacency list, and on a grid?]
O(V + E) on an adjacency list, because each node is visited once and each edge is examined once (twice if undirected). On an R × C grid it's O(R · C), because each cell has at most 4 edges.
:::

:::question[How do you detect a cycle in an undirected graph with DFS?]
Track each node's parent (the node you came from). If you see a neighbour that's already visited and isn't your parent, there's a cycle. The parent check is needed because every undirected edge also points back to where you came from.
:::

:::question[What Python-specific bug can a missing bounds check cause on grids?]
Negative indexes are valid in Python, so `grid[-1][c]` reads the last row instead of raising an error. Your search can silently wrap around the grid's edges. Check `0 <= nr < rows and 0 <= nc < cols` before indexing.
:::
