---
title: Graphs
summary: Python में graphs और grids represent करें, DFS और BFS memory से लिखें, connected components गिनें, shortest steps के लिए multi-source BFS इस्तेमाल करें, और simple cycles detect करें।
week: 12
order: 11
minutes: 22
tags: [dsa, graphs, bfs, dfs, grids, python]
source_hash: f2e091adc5b8
---

Graph बस **चीज़ें (nodes) और उनके connections (edges)** हैं। Trees ऐसे graphs हैं जिनमें कोई cycle नहीं और एक root होता है; linked lists ऐसे graphs हैं जिनमें हर node की एक outgoing edge होती है। General graphs में नई बातें ये हैं कि **cycles होते हैं**, इसलिए `visited` set चाहिए, और **कई disconnected टुकड़े हो सकते हैं**, इसलिए हर unvisited node से search शुरू करनी पड़ती है।

Interview के ज़्यादातर graph problems सिर्फ़ दो algorithms इस्तेमाल करते हैं, DFS और BFS, और उन पर बने कुछ patterns।

## इसे कैसे पहचानें

- साफ़-साफ़ connections: "edges", "roads", "flights", "friends", "prerequisites", "neighbours"।
- **एक 2-D grid** जिसमें आप adjacent cells के बीच चलते हैं: islands, regions, mazes, फैलना।
- "Connected", "reachable", "groups/regions/islands की गिनती", "क्या A से B तक पहुँच सकते हो"।
- **"Steps/moves/minutes की minimum गिनती"**, जहाँ हर step की cost बराबर है → **BFS**।
- कुछ ऐसा जो **एक साथ कई जगहों से फैल रहा है** (आग, सड़न, पानी, सबसे नज़दीकी X तक distance) → **multi-source BFS**।
- Dependencies और ordering ("इससे पहले होना चाहिए") → [topological sort](pattern:advanced-graphs)।

## Representations

**Adjacency list (default)।** Edge list से `defaultdict(list)` इस्तेमाल करो:

```python
from collections import defaultdict

def build_graph(edges):
    graph = defaultdict(list)
    for u, v in edges:
        graph[u].append(v)
        graph[v].append(u)        # remove this line for a directed graph
    return graph
```

Edges `[(0,1), (1,2), (3,4)]` से `{0: [1], 1: [0, 2], 2: [1], 3: [4], 4: [3]}` मिलता है:

```mermaid
flowchart LR
  N0((0)) --- N1((1))
  N1 --- N2((2))
  N3((3)) --- N4((4))
```

ये दो **connected components** हैं: `{0, 1, 2}` और `{3, 4}`।

**Adjacency matrix:** `matrix[u][v] == 1` का मतलब है एक edge। यह O(V²) space लेता है और neighbours ढूँढने के लिए पूरी row scan करनी पड़ती है। कुछ problems सीधे यही देते हैं।

**Grids implicit graphs हैं।** हर cell एक node है, और edges 4 neighbours तक जाती हैं (कभी-कभी 8)। Adjacency list मत बनाओ; directions array से neighbours on the fly generate करो:

```python
DIRS = ((1, 0), (-1, 0), (0, 1), (0, -1))     # down, up, right, left

for dr, dc in DIRS:
    nr, nc = r + dr, c + dc
    if 0 <= nr < rows and 0 <= nc < cols:     # bounds check FIRST
        ...                                   # (nr, nc) is a neighbour
```

## DFS templates

पहले गहराई में जाओ। Recursive लिखने में सबसे छोटा है:

```python
def dfs(node, graph, visited):
    visited.add(node)
    for nei in graph[node]:
        if nei not in visited:
            dfs(nei, graph, visited)
```

Iterative, explicit stack के साथ (बहुत बड़े inputs पर recursion-limit की चिंता नहीं):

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

पहले चौड़ाई में जाओ, queue इस्तेमाल करके। BFS rings में explore करता है (पहले 1 step दूर वाले सारे nodes, फिर 2 steps दूर वाले सारे, और ऐसे ही आगे), इसलिए **BFS किसी node तक पहली बार shortest path से ही पहुँचता है**, बशर्ते हर edge की cost बराबर हो।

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

अगर आपको हर layer के हिसाब से step count चाहिए (जैसे "कितने minutes बीते"), तो [trees lesson](pattern:trees) वाला `for _ in range(len(q))` level loop इस्तेमाल करो और हर level के बाद 1 जोड़ो।

::video{id="KiCBXu4P-2Y" title="Breadth First Search grid shortest path — WilliamFiset"}

यह grid पर BFS का साफ़ walkthrough है: direction vectors, एक queue, एक visited matrix, और layers गिनना। Code pseudocode है, Python नहीं।

## Visited: क्यों और कब

- **क्यों:** graphs में cycles हो सकते हैं। `visited` के बिना DFS हमेशा loop में घूमता रहता है और BFS nodes को बार-बार add करता रहता है।
- **कब (BFS):** node को **push करते समय** mark करो, pop करते समय नहीं। वरना पहली बार pop होने से पहले वही node कई बार queue में जा सकता है।
- **क्या:** nodes का `set`, या grids के लिए `(r, c)` tuples का। Grids पर अक्सर आप उसकी जगह **cell को overwrite** कर सकते हो (जैसे land को `"0"` या किसी colour पर set करना), जिससे memory बचती है। अगर input को mutate करना acceptable है, तो यह mention करो।

## Connected components और flood fill

Groups गिनने के लिए **हर** node पर loop करो और जो अभी तक visited नहीं है, उससे search शुरू करो। हर नया start एक नया component है।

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

Pixel `(sr, sc)` से शुरू करके उसे और उससे 4-directionally जुड़े **same original colour** वाले हर pixel को `color` में recolour करो। यही paint-bucket tool है।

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

`original == color` वाला guard क्यों? उसके बिना recolour हुई cells अब भी `original` के बराबर रहती हैं, तो `fill` उन्हें recursion limit तक बार-बार visit करता रहता है। Recolouring visited marker का काम तभी करती है जब नया colour अलग हो।

**Complexity:** हर cell ज़्यादा से ज़्यादा एक बार recolour होती है, तो O(R · C) time, और worst case में (साँप जैसा region) O(R · C) recursion depth।

## Multi-source BFS

कभी-कभी सवाल होता है "हर cell **सबसे नज़दीकी** source से कितनी दूर है?", और sources बहुत सारे हैं। हर source से अलग BFS चलाना O(sources × grid) है। इसकी जगह **हर source को distance 0 पर queue में डालो** और एक ही BFS चलाओ। Waves सारे sources से एक साथ फैलती हैं, और हर cell तक सबसे पहले उसका सबसे नज़दीकी source पहुँचता है।

### Worked example 2: 01 Matrix (LeetCode 542)

हर cell के लिए सबसे नज़दीकी 0 तक की distance return करो।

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

`[[0,0,0],[0,1,0],[1,1,1]]` पर dry run (`.` = अभी तक नहीं पहुँचे):

```text
sources (wave 0)   after wave 1      after wave 2
0 0 0              0 0 0             0 0 0
0 . 0              0 1 0             0 1 0
. . .              1 . 1             1 2 1
```

बीच-नीचे वाली cell किसी 0 के adjacent नहीं है, इसलिए वह wave 2 में किसी wave-1 cell से पहुँचती है। `dist` ही visited marker का काम करता है (`-1` = unvisited)।

O(R · C) time और space: हर cell queue में एक बार आती है।

## Cycle detection (undirected)

Undirected graph में हर edge दोनों directions में दिखती है, इसलिए अपने **parent** को दोबारा देखना cycle नहीं है। **कोई और** visited node देखना cycle है।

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

जानने लायक related बातें:

- n nodes वाला graph ठीक तब **tree** है जब वह connected हो और उसमें n − 1 edges हों।
- **Directed** graphs को अलग check चाहिए (*current path* पर मौजूद node, सिर्फ़ visited नहीं)। वह [advanced graphs](pattern:advanced-graphs) में है, union-find के साथ, जो undirected cycles को edge by edge detect करता है।

## Graph clone करना (concept)

Cycles वाले graph की deep copy बनाने के लिए एक hash map रखो: **original node → उसकी copy**। Original को DFS या BFS से traverse करो। किसी node से पहली बार मिलने पर उसकी copy बनाओ और map में store करो। Neighbours जोड़ने के लिए हर एक को map में देखो, और ज़रूरत हो तो बनाओ। Map visited set का भी काम करता है, और यही cycles को हमेशा loop करने से रोकता है। यह वही trick है जो random pointers वाली linked list copy करने में लगती है।

## Complexity

| Representation और algorithm | Time | Space |
|---|---|---|
| DFS या BFS, adjacency list | O(V + E) | O(V) visited + stack या queue |
| DFS या BFS, adjacency matrix | O(V²) | O(V) |
| DFS या BFS, R × C grid | O(R · C) | O(R · C) |
| Adjacency list बनाना | O(V + E) | O(V + E) |

O(V + E) का मतलब है कि आप हर node को एक बार और हर edge को एक बार (undirected में दो बार) छूते हो, और इससे बेहतर नहीं हो सकता।

## Common bugs

:::warning[Graph के जाल]
- **Python में negative indexes crash नहीं करते।** `grid[-1][c]` चुपचाप आख़िरी row पढ़ लेता है। Indexing से **पहले** हमेशा bounds-check (`0 <= nr < rows`) करो।
- **BFS में pop पर visited mark करना,** जिससे same cell कई बार queue में जाती है। Append करते समय mark करो।
- **सिर्फ़ एक search शुरू करना** जबकि graph में कई components हो सकते हैं। हर node या cell पर loop करो।
- **`list.pop(0)` को queue की तरह इस्तेमाल करना।** यह हर pop पर O(n) है; `deque.popleft()` इस्तेमाल करो।
- **Rows और columns को आपस में मिला देना:** `grid[r][c]`, जहाँ `rows = len(grid)` और `cols = len(grid[0])`।
- **बड़े grids पर गहरी recursion।** 300 × 300 का पूरा land grid 90,000 गहराई तक recurse कर सकता है। Python की default limit लगभग 1,000 है, इसलिए जब input बड़ा हो सकता हो तो BFS या iterative stack इस्तेमाल करो (या `sys.setrecursionlimit` से limit बढ़ाओ)।
- **Undirected adjacency list बनाते समय reverse edge भूल जाना।**
:::

## Interview में कैसे बोलें

:::interview[Graph solution को narrate करना]
"मैं इसे graph की तरह model करूँगा: हर cell एक node है, और उसके चार neighbours तक edges हैं। हर move की cost बराबर है और हमें minimum steps चाहिए, तो BFS सही tool है, क्योंकि वह nodes को distance के order में visit करता है। कई starting points हैं, तो मैं सबको distance zero पर queue में डालकर एक ही multi-source BFS चलाऊँगा। Cells को enqueue करते समय visited mark करूँगा ताकि कुछ भी दो बार process न हो। हर cell queue में ज़्यादा से ज़्यादा एक बार आती है, तो time और space O(rows गुणा columns) है।"
:::

## आपके plan के problems

- [Number of Islands](problem:number-of-islands): grid पर connected components गिनो, हर unvisited land cell से search शुरू करके।
- [Max Area of Island](problem:max-area-of-island): वही, लेकिन DFS जिस component को cover करता है उसका size **return** करता है।
- [Clone Graph](problem:clone-graph): original से copy तक का hash map, जो visited set का भी काम करता है।
- [Rotting Oranges](problem:rotting-oranges): multi-source BFS, layers को time की तरह गिनते हुए। उन oranges को check करो जो कभी सड़ते ही नहीं।
- [Pacific Atlantic Water Flow](problem:pacific-atlantic-water-flow): उल्टा सोचो। हर ocean के border से अंदर की तरफ़ search करो और दोनों visited sets का intersection लो।
- [Surrounded Regions](problem:surrounded-regions): उल्टा सोचो। पहले जो border से जुड़ा है उसे mark करो, फिर बाकी सब flip कर दो।
- Week 13: [Course Schedule](problem:course-schedule), [Course Schedule II](problem:course-schedule-ii), [Redundant Connection](problem:redundant-connection) और [Word Ladder](problem:word-ladder) इसी lesson पर बनते हैं, लेकिन [advanced graphs](pattern:advanced-graphs) में cover होते हैं।

## खुद को जाँचें

:::question[Unweighted graph में BFS shortest path क्यों ढूँढता है?]
BFS rings में explore करता है: पहले distance 1 वाले सारे nodes, फिर distance 2 वाले सारे, और ऐसे ही आगे, क्योंकि queue first-in, first-out है। इसलिए किसी node तक पहली बार पहुँचना सबसे कम edges वाले path से ही होता है। Weighted edges के साथ यह टूट जाता है, और Dijkstra चाहिए।
:::

:::question[BFS में node को visited push करते समय mark करें या pop करते समय?]
Push करते समय। अगर pop तक रुकोगे, तो process होने से पहले ही अलग-अलग neighbours वही node queue में कई बार डाल सकते हैं, जिससे time बर्बाद होता है और counts गलत आ सकते हैं।
:::

:::question[Connected components कैसे गिनते हैं?]
हर node पर loop करो। हर बार जब कोई unvisited node मिले, count बढ़ाओ और उससे DFS या BFS चलाकर उसका पूरा component mark करो। जितनी बार आप search शुरू करते हो, उतने ही components हैं। कुल मिलाकर यह O(V + E) है।
:::

:::question[Multi-source BFS क्या है, और इसे कब इस्तेमाल करते हैं?]
सारे source nodes को distance 0 पर queue में डालकर एक BFS चलाते हैं। Waves हर source से एक साथ फैलती हैं, इसलिए हर node तक सबसे पहले उसका सबसे नज़दीकी source पहुँचता है। इसे "सबसे नज़दीकी X तक distance" के लिए, या ऐसी किसी भी चीज़ के लिए इस्तेमाल करो जो एक साथ कई जगहों से फैलती है। हर source के लिए एक BFS चलाने की जगह यह O(V + E) है।
:::

:::question[Adjacency list पर, और grid पर, DFS या BFS की time complexity क्या है?]
Adjacency list पर O(V + E), क्योंकि हर node एक बार visit होता है और हर edge एक बार examine होती है (undirected में दो बार)। R × C grid पर यह O(R · C) है, क्योंकि हर cell की ज़्यादा से ज़्यादा 4 edges हैं।
:::

:::question[Undirected graph में DFS से cycle कैसे detect करते हैं?]
हर node का parent track करो (जिस node से आप आए)। अगर कोई ऐसा neighbour दिखे जो पहले से visited है और आपका parent नहीं है, तो cycle है। Parent check इसलिए ज़रूरी है क्योंकि हर undirected edge वापस उसी तरफ़ भी point करती है जहाँ से आप आए।
:::

:::question[Grids पर bounds check न होने से Python-specific कौन सा bug आ सकता है?]
Python में negative indexes valid हैं, इसलिए `grid[-1][c]` error देने की जगह आख़िरी row पढ़ लेता है। आपकी search चुपचाप grid के किनारों के पार घूमकर दूसरी तरफ़ पहुँच सकती है। Indexing से पहले `0 <= nr < rows and 0 <= nc < cols` check करो।
:::
