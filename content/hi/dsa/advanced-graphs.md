---
title: Advanced Graphs
summary: Topological sort से dependencies को order करें, union-find से nodes को group करें, Dijkstra से weighted shortest paths ढूँढें, minimum spanning trees बनाएँ, और state graphs पर BFS चलाएँ, Python में।
week: 13
order: 12
minutes: 28
tags: [dsa, graphs, topological-sort, union-find, dijkstra, mst, python]
source_hash: 53fc423643a4
---

[Graphs lesson](pattern:graphs) में आपको DFS और BFS मिले। यह lesson पाँच और tools जोड़ता है, जिन्हें interviewers तब निकालते हैं जब सादे versions काफ़ी नहीं होते:

| Problem क्या कहता है | Tool |
|---|---|
| "prerequisites", "पहले आना चाहिए", "tasks का order", "क्या खत्म करना possible है?" | **Topological sort** |
| "connected?", "groups merge करो", "कौन सी edge cycle बनाती है?", connections एक-एक करके आ रहे हैं | **Union-Find** |
| **अलग-अलग edge weights** (सभी non-negative) के साथ "सबसे सस्ता / सबसे तेज़ / सबसे छोटा" | **Dijkstra** |
| "सब कुछ minimum total cost पर connect करो" | **Minimum spanning tree** (Prim या Kruskal) |
| **States** के बीच "moves की minimum गिनती" (words, lock codes, board positions) | **Implicit graph पर BFS** |

:::tip[Spoiler से बचाव]
Kahn का template Course Schedule II का ज़्यादातर हिस्सा है, और Dijkstra template Network Delay Time का ज़्यादातर हिस्सा। Templates सीखो (इस lesson का मकसद यही है), लेकिन उस दिन उन्हें memory से लिखो और अपने 25 minutes modelling पर लगाओ: nodes और edges क्या हैं, और edges किस direction में point करती हैं।
:::

## Topological sort

**Directed acyclic graph** (DAG) में topological order nodes को ऐसे list करता है कि हर edge `u → v` में `u`, `v` से पहले आए। Build order की तरह सोचो: किसी module को उसकी dependencies से पहले compile नहीं कर सकते।

Order तभी और सिर्फ़ तभी मौजूद है **जब graph में कोई directed cycle न हो**। इसलिए एक ही algorithm "मुझे order दो" और "क्या यह possible भी है?" दोनों का जवाब देता है।

### Kahn's algorithm (in-degrees के साथ BFS)

किसी node की **in-degree** यह है कि कितनी edges उसकी तरफ़ point करती हैं, यानी उसकी कितनी prerequisites अभी बाकी हैं। In-degree 0 वाले nodes पहले जा सकते हैं। जब आप किसी node को "कर" लेते हो, तो उसकी outgoing edges गायब हो जाती हैं, जिससे दूसरे nodes free हो सकते हैं।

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

**Length check cycles को कैसे detect करता है:** cycle पर मौजूद nodes एक-दूसरे का इंतज़ार करते हैं, इसलिए उनकी in-degrees कभी 0 नहीं होतीं और वे कभी queue में नहीं आते।

### तीन colours के साथ DFS

**Directed** graphs में सादा `visited` set काफ़ी नहीं है। इस diamond में DFS, B से होकर D तक पहुँचता है, फिर C से होकर D को दोबारा देखता है। D visited है, लेकिन यह cycle **नहीं** है:

```mermaid
flowchart LR
  A((A)) --> B((B))
  A --> C((C))
  B --> D((D))
  C --> D
```

असल बात यह है कि node **current DFS path पर** है या नहीं। तीन states इसे पकड़ते हैं:

- `WHITE`: अभी visit नहीं हुआ
- `GRAY`: current path पर (अंदर गए, खत्म नहीं हुआ)
- `BLACK`: खत्म, हर descendant पूरी तरह explore हो चुका

**GRAY** node तक पहुँचने का मतलब है कि आप घूमकर अपने ही path पर वापस आ गए: एक cycle। हर node को BLACK होते समय append करने (post-order) और फिर reverse करने से topological order मिलता है।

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

आपके पास `recipes` हैं, हर recipe को चाहिए `ingredients` (जिनमें दूसरी recipes भी हो सकती हैं), और अनगिनत `supplies`। हर वह recipe return करो जो आप बना सकते हो।

इसे dependency graph की तरह model करो: हर ingredient उन recipes की तरफ़ point करता है जिन्हें उसकी ज़रूरत है। किसी recipe की in-degree यह है कि उसके कितने ingredients अभी missing हैं। Supplies पहले से available हैं, इसलिए वे queue को seed करती हैं।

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

Dry run: `recipes = ["bread", "sandwich"]`, `ingredients = [["yeast","flour"], ["bread","meat"]]`, `supplies = ["yeast","flour","meat"]`।

```text
pop       effect                         in-degrees (bread, sandwich)   made
start     queue = yeast, flour, meat     2, 2                           -
yeast     bread 2 -> 1                   1, 2                           -
flour     bread 1 -> 0  -> enqueue       0, 2                           bread
meat      sandwich 2 -> 1                0, 1                           bread
bread     sandwich 1 -> 0 -> enqueue     0, 0                           bread, sandwich
sandwich  nothing depends on it
```

जिन recipes को कोई missing ingredient चाहिए, या जो cycle में एक-दूसरे पर depend करती हैं, उनकी in-degree कभी 0 नहीं होती, इसलिए वे सही तरीके से बाहर रह जाती हैं। Time O(total ingredients + recipes + supplies) है।

**Colours action में** (Find Eventual Safe States, LeetCode 802): कोई node "safe" है अगर उससे निकलने वाला हर path किसी dead end पर खत्म होता है, यानी वह किसी cycle तक नहीं पहुँच सकता। तीन colours के साथ: node ठीक तब safe है जब उसका DFS BLACK पर खत्म हो। जो node GRAY रह जाए, वह किसी cycle पर है या cycle की तरफ़ ले जाता है।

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

Union-Find track करता है कि कौन से items एक ही group में हैं। यह दो operations support करता है, दोनों लगभग O(1) में:

- `find(x)`: `x` किस group में है? यह group का **root** return करता है, जो उसका representative है।
- `union(a, b)`: `a` और `b` के groups को merge करो।

हर group एक `parent` array में store हुआ tree है, जहाँ root अपना parent खुद है। दो speed-ups trees को flat रखते हैं:

- **Union by size (या rank):** छोटे tree को बड़े के नीचे जोड़ो, ताकि depth धीरे बढ़े।
- **Path compression:** `find(x)` जब root तक चलकर पहुँच जाए, तो उस path के हर node को सीधे root की तरफ़ point करा दो।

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

5 nodes पर `union(0, 1)`, `union(1, 2)` और `union(3, 4)` के बाद:

```mermaid
flowchart BT
  N1((1)) --> N0((0))
  N2((2)) --> N0
  N4((4)) --> N3((3))
```

Arrows parents की तरफ़ point करते हैं। Roots 0 और 3 दो groups हैं, और `components == 2`।

दोनों speed-ups के साथ operations की sequence में हर एक की cost **O(α(n))** है, जहाँ α (inverse Ackermann function) किसी भी realistic n के लिए ज़्यादा से ज़्यादा 4 है। इसे constant मानो।

Union-find दो चीज़ों में बहुत अच्छा है:

- **Redundant edges / undirected cycles:** edges को एक-एक करके process करो। अगर `union(u, v)` `False` return करे, तो `u` और `v` पहले से connected थे, इसलिए यह edge cycle बंद करती है।
- **Connections आते समय groups गिनना:** `components` हमेशा up to date रहता है, दोबारा traverse करने की ज़रूरत नहीं।

::video{id="ibjEGG7ylHk" title="Union Find Introduction — WilliamFiset"}

### Worked example 2: Satisfiability of Equality Equations (LeetCode 990)

Equations `"a==b"` या `"b!=c"` जैसी दिखती हैं, single lowercase letters के साथ। क्या ये सब एक साथ true हो सकती हैं?

Equality transitive है, इसलिए `==` groups बनाता है। फिर **एक ही group** के दो letters के बीच कोई भी `!=` contradiction है। पहले सारे `==` process करो, फिर `!=` check करो।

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

Dry run: `["a==b", "b==c", "a!=c"]`।

```text
step        action                         parent (a, b, c)    groups
a==b        union(a, b): b under a          a, a, c             {a,b} {c}
b==c        find(b)=a, find(c)=c -> c under a   a, a, a         {a,b,c}
a!=c        find(a)=a, find(c)=a -> same group -> return False
```

O(n · α(26)) time, जो O(n) है, और O(1) space (26 letters)।

## Dijkstra: weights के साथ shortest paths

BFS edges गिनता है। जब edges के **अलग-अलग non-negative weights** हों, तो Dijkstra इस्तेमाल करो: हमेशा **सबसे नज़दीकी unfinished node** को expand करो, `(distance, node)` के min-heap की मदद से।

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

Python के `heapq` में "decrease key" नहीं है, इसलिए हम नई entry push करते हैं और pop होने पर **stale entries को skip** करते हैं। यही `d > dist[node]` वाली line है।

Node 0 से dry run:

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

**Complexity:** O((V + E) log V), आमतौर पर **O(E log V)** लिखा जाता है।

**Negative weights क्यों नहीं?** Dijkstra मानता है कि node एक बार pop हो गया, तो बाद का कोई path उससे सस्ता नहीं हो सकता, क्योंकि और edges जोड़ने से cost सिर्फ़ बढ़ती है। Negative edge इस assumption को तोड़ देती है। Example: `A→B` की cost 2, `A→C` की 5, `C→B` की −4। Dijkstra B को 2 पर finalise कर देता है, लेकिन `A→C→B` की cost 1 है। Negative weights के साथ **Bellman-Ford** इस्तेमाल करो (हर edge को V − 1 बार relax करो, O(V·E))। इसका "ज़्यादा से ज़्यादा k rounds" वाला version "ज़्यादा से ज़्यादा k edges" वाली limits भी संभालता है।

## Minimum spanning tree (MST)

एक undirected weighted graph दिया हो, तो MST **सारे** nodes को **n − 1 edges** से और **minimum total weight** के साथ जोड़ता है, बिना किसी cycle के। दोनों classic algorithms greedy हैं, और दोनों provably correct हैं।

**Kruskal:** सारी edges को weight के हिसाब से sort करो और हर वह edge जोड़ो जो cycle नहीं बनाती। "क्या यह edge cycle बनाएगी?" का जवाब union-find देता है।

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

**Prim:** एक start node से एक tree बढ़ाओ। बार-बार वह सबसे सस्ती edge लो जो किसी **नए** node तक पहुँचती है, heap की मदद से (यह Dijkstra जैसा ही दिखता है, लेकिन heap में path totals नहीं, single edge weights होते हैं)।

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

उसी 4-node graph को undirected मानकर, Kruskal `0–2 (1)`, `1–3 (1)`, `2–1 (2)` लेता है और बाकी skip कर देता है: total **4**। जब edge list दी गई हो तो Kruskal इस्तेमाल करो। जब graph dense हो या edges implicit हों (जैसे, "points का हर pair connected है"), तो Prim इस्तेमाल करो।

## State graphs पर BFS (concept)

कभी-कभी nodes दिए ही नहीं जाते। वे **states** होते हैं, और edges **single legal moves** होती हैं। Neighbours on the fly generate करो और normal BFS चलाओ। Target तक पहली बार पहुँचना ही moves की minimum गिनती है।

Example, Open the Lock (LeetCode 752): 4 wheels वाला lock `"0000"` से शुरू होता है। हर move एक wheel को ±1 घुमाता है (9↔0 wrap होता है)। कुछ codes dead ends हैं। `target` तक पहुँचने के लिए सबसे कम कितने moves चाहिए?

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

ज़्यादा से ज़्यादा 10⁴ states हैं, हर एक के 8 neighbours, इसलिए यह fast है। Recipe हमेशा एक ही है: **state define करो, एक move define करो, BFS**।

## Complexity summary

| Algorithm | Time | Space |
|---|---|---|
| Kahn's topological sort | O(V + E) | O(V + E) |
| Colours के साथ DFS | O(V + E) | O(V + E) |
| Union-Find, हर operation | O(α(n)), practically constant | O(V) |
| Heap के साथ Dijkstra | O(E log V) | O(V + E) |
| Bellman-Ford | O(V · E) | O(V) |
| Kruskal | sort के लिए O(E log E) | O(V) |
| Heap के साथ Prim | O(E log V) | O(V + E) |
| States पर BFS | O(states × हर state के moves) | O(states) |

## Common bugs

:::warning[Advanced graph के जाल]
- **Prerequisites में edge direction।** `[a, b]` का अक्सर मतलब होता है "b, a से पहले", तो edge `b → a` है। Code करने से पहले एक example draw कर लो।
- **Directed cycle detection के लिए सादा visited set।** यह diamonds पर झूठे cycles report करता है। तीन colours इस्तेमाल करो, या Kahn का length check।
- **Find के बिना union:** `parent[a] = b` nodes को link करता है, उनके roots को नहीं, और trees को खराब कर देता है। हमेशा `find(a)` और `find(b)` का union करो।
- **Stale check के बिना Dijkstra,** जो पुरानी heap entries को दोबारा process करता है। यह धीमा है, और गलत भी अगर आप pop पर कुछ count या record करते हो।
- **Negative edges के साथ Dijkstra।** यह चुपचाप गलत answers देता है; Bellman-Ford इस्तेमाल करो।
- **Disconnected graph पर MST:** check करो कि आपने n − 1 edges इस्तेमाल कीं (या सारे n nodes visit किए)।
- **Prim में pop पर visited mark करना** सही है (BFS से उलट), क्योंकि किसी node तक की सबसे सस्ती edge तभी पता चलती है जब वह pop होता है। यहाँ BFS वाली आदत copy मत करो।
:::

## Interview में कैसे बोलें

:::interview[Dependency या shortest-path problem को narrate करना]
"Prerequisites एक directed graph बनाती हैं, और असल सवाल यह है कि उसमें cycle है या नहीं। मैं Kahn's algorithm इस्तेमाल करूँगा: in-degrees गिनूँगा, उन सारे nodes से शुरू करूँगा जिनकी in-degree zero है, और हर बार जब कोई node process करूँगा, उसके neighbours की in-degree घटाऊँगा और जो zero पर पहुँचे उसे enqueue करूँगा। अगर मैं सारे n nodes process कर लेता हूँ, तो कोई cycle नहीं है और processing order एक valid schedule है। अगर कम process होते हैं, तो बाकी cycle में फँसे हैं। यह O(V + E) है। अगर edges के weights होते और हमें सबसे सस्ता route चाहिए होता, तो मैं min-heap के साथ Dijkstra पर switch करता, O(E log V), बशर्ते कोई weight negative न हो।"
:::

## आपके plan के problems

- [Course Schedule](problem:course-schedule): directed graph में cycle detection, Kahn के length check या तीन colours से।
- [Course Schedule II](problem:course-schedule-ii): topological order खुद return करो। Edge direction सही रखो।
- [Redundant Connection](problem:redundant-connection): union-find। जिस edge का `union` fail हो, वही answer है।
- [Network Delay Time](problem:network-delay-time): source से Dijkstra। Answer सबसे दूर वाले node पर depend करता है, और इस पर कि कोई node unreachable तो नहीं।
- [Min Cost to Connect All Points](problem:min-cost-to-connect-all-points): Manhattan-distance weights वाले complete graph पर MST। Prim's यहाँ naturally fit होता है।
- [Word Ladder](problem:word-ladder): state graph पर BFS, जहाँ neighbours में एक letter का फ़र्क होता है। Neighbours को efficiently generate करना ही असली problem है।
- Stretch: [Cheapest Flights Within K Stops](problem:cheapest-flights-within-k-stops): edges की गिनती पर limit के साथ shortest path। k + 1 rounds तक limited Bellman-Ford सोचो।

## खुद को जाँचें

:::question[Topological order कब मौजूद होता है, और Kahn's algorithm कैसे detect करता है कि वह नहीं है?]
सिर्फ़ directed acyclic graph में। Kahn's बार-बार in-degree 0 वाले nodes हटाता है। Cycle पर मौजूद nodes की हमेशा एक-दूसरे की वजह से कुछ in-degree बची रहती है, इसलिए वे कभी नहीं हटते। अगर output में n से कम nodes हैं, तो cycle है।
:::

:::question[Directed graph में cycles detect करने के लिए एक visited set काफ़ी क्यों नहीं है?]
कोई node बिना किसी cycle के अलग-अलग paths से दो बार पहुँचा जा सकता है (diamond: A→B→D और A→C→D)। आपको यह जानना है कि node current DFS path पर है या नहीं, इसलिए तीन states इस्तेमाल करो: unvisited, in progress (GRAY), और done। GRAY node मिलने का मतलब cycle है।
:::

:::question[कौन से दो optimisations union-find को लगभग O(1) बनाते हैं, और हर एक क्या करता है?]
Path compression `find` के दौरान visit हुए हर node को सीधे root की तरफ़ point करा देता है, जिससे tree flat हो जाता है। Union by size या rank छोटे tree को बड़े के नीचे जोड़ता है, ताकि trees उथले रहें। दोनों मिलकर हर operation को O(α(n)) amortised देते हैं, जहाँ α practically ज़्यादा से ज़्यादा 4 है।
:::

:::question[Union-find undirected graph में redundant edge कैसे detect करता है?]
Edges को order में process करो। हर edge (u, v) के लिए, अगर `find(u) == find(v)`, तो दोनों endpoints पहले से connected हैं, इसलिए यह edge cycle बंद करती है और redundant है। वरना उनका union करो।
:::

:::question[Negative edge weights के साथ Dijkstra fail क्यों होता है?]
यह node को heap से pop होते ही finalise कर देता है, यह मानकर कि बाद का कोई path सस्ता नहीं हो सकता क्योंकि edges जोड़ने से cost सिर्फ़ बढ़ती है। Negative edge किसी node के finalise होने के बाद एक लंबे path को सस्ता बना सकती है। Bellman-Ford negative weights को O(V·E) में संभालता है।
:::

:::question[Binary heap के साथ Dijkstra की time complexity क्या है, और stale-entry check क्यों चाहिए?]
O(E log V): हर edge relaxation size O(E) वाले heap पर push कर सकता है, और log E = O(log V)। Python का heapq key decrease नहीं कर सकता, इसलिए हम duplicates push करते हैं। Check `if d > dist[node]: continue` पुरानी entries को skip करता है।
:::

:::question[Kruskal और Prim के algorithms में क्या फ़र्क है?]
Kruskal सारी edges sort करता है और हर वह edge जोड़ता है जो दो अलग components को जोड़ती है, check करने के लिए union-find इस्तेमाल करके: O(E log E), edge lists के लिए अच्छा। Prim एक start node से एक tree बढ़ाता है, हमेशा min-heap से किसी unvisited node तक की सबसे सस्ती edge लेते हुए: O(E log V), dense या implicit graphs के लिए अच्छा। दोनों MST देते हैं।
:::

:::question[जब graph दिया ही न हो, तो "moves की minimum गिनती" को कैसे approach करते हैं?]
हर configuration को एक node मानो और हर legal move को एक edge, और neighbours on the fly generate करो। Start state से visited set के साथ BFS चलाओ। पहली बार जब target pop हो, उसकी distance ही moves की minimum गिनती है।
:::
