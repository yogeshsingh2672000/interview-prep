---
title: Trees
summary: Python में binary trees को DFS और BFS से traverse करें, दो recursive shapes लिखें (values ऊपर return करो, state नीचे pass करो), और BST ordering का फ़ायदा उठाएँ।
week: 8
order: 7
minutes: 25
tags: [dsa, trees, dfs, bfs, recursion, bst, python]
source_hash: d5fb2fbd5328
---

ज़्यादातर tree problems एक sentence पर आकर रुकते हैं: **हर node पर कुछ काम करो, उसका use करते हुए जो children बताते हैं या जो ancestors नीचे pass करते हैं।** एक बार आप यह recursion बिना सोचे लिखने लगे, तो लगभग 80% tree mediums एक जैसे लगने लगते हैं।

यह lesson node class, vocabulary, चारों traversals (recursive और iterative), level के हिसाब से BFS, दो recursive shapes, और binary search trees cover करता है।

:::tip[Spoiler से बचाव]
BFS-by-level template, Binary Tree Level Order Traversal (week 9) के बहुत करीब है। ईमानदार attempt के लिए, या तो BFS section पढ़ने से पहले वो problem try कीजिए, या अभी पढ़ लीजिए और उस दिन code memory से लिखिए।
:::

## इसे कैसे पहचानें

- Input एक `root: TreeNode` है (ज़ाहिर है), या कुछ hierarchical: folders, org charts, comment threads, expression trees।
- सवाल **depth, height, paths, levels, ancestors, subtrees** या **"for every node"** के बारे में है।
- "Level by level", "closest to the root", "rightmost on each level" → **BFS**।
- **BST** पर "sorted", "kth smallest", "in a valid range" → ordering use कीजिए, आमतौर पर **in-order**।

## TreeNode और terminology

LeetCode हमेशा यही class use करता है:

```python
class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right
```

यह रहा वो tree जो पूरे lesson में use होगा:

```mermaid
flowchart TD
  A((8)) --> B((3))
  A --> C((10))
  B --> D((1))
  B --> E((6))
  C --> F((14))
```

| Term | मतलब (इस tree पर) |
|---|---|
| root | सबसे ऊपर वाला node (8) |
| leaf | ऐसा node जिसका कोई child नहीं (1, 6, 14) |
| subtree | एक node plus उसके नीचे का सब कुछ (3, 1, 6 वो subtree है जो 3 पर है) |
| depth of a node | root से नीचे उस node तक के edges (6 की depth 2 है) |
| height of a tree | सबसे लंबा root-to-leaf path। LeetCode का "max depth" **nodes** गिनता है, इसलिए यह tree 3 है |
| level | same depth वाले सारे nodes ([3, 10] level 1 है) |
| balanced | हर node पर, left और right heights में ज़्यादा से ज़्यादा 1 का फ़र्क |
| BST | left subtree की हर value < node < right subtree की हर value |

## DFS: तीन orders

DFS backtrack करने से पहले जितना हो सके उतना गहरा जाता है। Orders में फ़र्क सिर्फ़ इतना है कि दोनों recursive calls के relative **आप node को कहाँ "visit" करते हैं**।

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

- **Pre-order** (node, left, right): parent अपने children से पहले handle होता है। जानकारी *नीचे* pass करने के लिए, या tree को copy या serialise करने के लिए इसे use कीजिए।
- **In-order** (left, node, right): BST पर यह **sorted order** देता है।
- **Post-order** (left, right, node): children parent से पहले खत्म हो जाते हैं। जब भी किसी node का answer उसके children के answers पर depend करे, इसे use कीजिए।

### Stack के साथ iterative DFS

Recursion आपके लिए call stack use करता है। Interviewer कभी-कभी explicit-stack version माँगते हैं, और इससे बहुत गहरे trees पर Python की recursion limit से भी बचाव होता है।

Pre-order: एक node pop कीजिए, उसे visit कीजिए, पहले right push कीजिए ताकि left पहले pop हो।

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

In-order: जितना हो सके left की तरफ़ फिसलिए, pop कीजिए, visit कीजिए, फिर right subtree पर switch कीजिए।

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

:::tip[बिना दर्द के post-order]
Pre-order वाला loop चलाइए पर **right से पहले left** push कीजिए। इससे visit order node, right, left होता है। Output को reverse कीजिए तो आपको left, right, node मिलता है, जो post-order है।
:::

## BFS: level by level

BFS एक queue use करता है, इसलिए nodes root से अपनी दूरी के order में बाहर आते हैं। Key trick है inner loop से **पहले** `len(q)` पढ़ना: वो number ठीक current level का size है।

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

Mini example (Average of Levels in Binary Tree, LeetCode 637): हर level का sum निकालिए और उसके size से divide कीजिए।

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

हमारे tree पर queue पहले `[8]` रखती है, फिर `[3, 10]`, फिर `[1, 6, 14]`, इसलिए answer `[8.0, 6.5, 7.0]` है।

::video{id="fAAZixBzIAI" title="Binary Tree Algorithms for Technical Interviews — freeCodeCamp.org (Alvin Zablan)"}

Course JavaScript में code करता है, पर DFS, BFS और recursive "children पर भरोसा करो" वाला idea सीधे Python में आ जाता है।

## Recursion का mental model

हर recursive tree function तीन steps में लिखिए:

1. **Contract को शब्दों में define कीजिए।** जैसे, "`f(node)` `node` पर rooted subtree का sum return करता है।"
2. **Empty tree को handle कीजिए।** `f(None)` क्या return करता है? आमतौर पर `0`, `True`, `None` या `float("-inf")`।
3. **Children के लिए contract पर भरोसा कीजिए** (leap of faith), फिर उनके answers को current node के साथ combine कीजिए।

पूरी recursion को दिमाग में trace मत कीजिए। Base case check कीजिए, फिर check कीजिए कि एक level अपने children को सही से combine करता है।

**Space cost:** call stack current path के हर node के लिए एक frame रखता है, इसलिए यह **O(h)** है, जहाँ h height है। Balanced tree के लिए यह O(log n) है और skewed tree के लिए O(n) (भेष बदला हुआ linked list)। Interviews में यह बोलिए; यह एक common follow-up है।

## Shape 1: values ऊपर return करो (post-order)

Node दोनों children से कुछ माँगता है, answers को combine करता है, और अपने parent को एक value return करता है। Height, size, sums और "क्या यह subtree valid है?", सब ऐसे ही दिखते हैं।

अक्सर जो value आप **parent को return करते हैं**, वो उस value से अलग होती है जो आप **answer के रूप में record करते हैं**। जब ऐसा हो, तो answer को recursion के बाहर एक variable में रखिए।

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

किसी node का tilt `|sum of left subtree − sum of right subtree|` है। हर node के tilt का sum return करो।

Parent को **subtree sum** चाहिए, पर हम **tilt** record करते हैं। यही ठीक "एक चीज़ return करो, दूसरी record करो" वाला split है।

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

`[4, 2, 9, 3, 5, null, 7]` पर dry run:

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

हर node एक बार visit होता है, इसलिए यह O(n) time और O(h) space है।

## Shape 2: state नीचे pass करो (pre-order)

यहाँ जानकारी उल्टी दिशा में बहती है: हर node को अपने ancestors से कुछ मिलता है (एक running total, अब तक का max, एक allowed range) और वो उसका updated version अपने children को pass करता है।

```python
def dfs(node, state):
    if not node:
        return ...                        # often: the answer for this finished path
    state = update(state, node)           # include this node
    return combine(dfs(node.left, state), dfs(node.right, state))
```

क्योंकि `state` एक plain argument है, हर branch को अपनी copy मिलती है, इसलिए कुछ undo नहीं करना पड़ता।

### Worked example: Maximum Difference Between Node and Ancestor (LeetCode 1026)

Max `|a.val − b.val|` ढूँढो जहाँ `a`, `b` का ancestor है।

Brute force हर pair compare करता है: O(n²)। Trick यह है कि किसी root-to-leaf path पर सबसे अच्छा difference बस उस path का `max − min` है। तो path का `lo` और `hi` नीचे pass कीजिए, और जब आप leaf से नीचे गिरें, तो `hi − lo` report कीजिए।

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

`[8, 3, 10, 1, 6, null, 14, null, null, 4, 7, 13]` पर dry run:

```text
root-to-leaf path     lo   hi   hi - lo
8 -> 3 -> 1            1    8      7
8 -> 3 -> 6 -> 4       3    8      5
8 -> 3 -> 6 -> 7       3    8      5
8 -> 10 -> 14 -> 13    8   14      6
answer = 7
```

O(n) time, O(h) space।

## Binary search trees

BST rule **पूरे subtrees** पर लागू होता है, सिर्फ़ direct children पर नहीं: 8 के left में सब कुछ 8 से छोटा है, अंदर गहरे बैठा 6 भी।

इससे आपको दो superpowers मिलती हैं।

**1. O(h) में search।** हर comparison एक पूरा subtree फेंक देता है।

```python
def search_bst(node, target):
    while node and node.val != target:
        node = node.left if target < node.val else node.right
    return node
```

**2. In-order traversal values को sorted order में visit करता है।** इसलिए BST के बारे में कोई भी "sorted" सवाल एक in-order walk बन जाता है जिसमें आप previous value याद रखते हैं।

Mini example (Minimum Absolute Difference in BST, LeetCode 530): sorted order में सबसे करीबी pair हमेशा adjacent होता है, इसलिए हर value को previous value से compare कीजिए।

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

**Bounds नीचे बहते हैं।** BST का हर node एक window `(low, high)` के अंदर रहता है जो उसके ancestors तय करते हैं। Left जाने पर window का upper end parent की value बन जाता है; right जाने पर lower end। हमारे tree पर 6 को `(3, 8)` में होना चाहिए: 3 से बड़ा क्योंकि वो 3 के right subtree में है, और 8 से छोटा क्योंकि वो 8 के left subtree में है। यह Shape 2 ही है, जिसमें state bounds का एक pair है।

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
| कोई भी full DFS (recursive या stack) | O(n) | O(h): balanced में O(log n), skewed में O(n) |
| BFS level order | O(n) | O(w): सबसे चौड़ा level, लगभग n/2 तक |
| BST search, insert | O(h) | O(1) iterative |
| BST का in-order walk, k nodes के बाद जल्दी रोका गया | O(h + k) | O(h) |

## Variations

- **एक साथ दो trees:** `(a, b)` pairs पर recurse कीजिए, जैसे trees को compare या merge करने के लिए। पहले "दोनों None" और "एक None" वाले base cases handle कीजिए।
- **Depth के साथ DFS:** queue के बिना level information पाने के लिए `depth` नीचे pass कीजिए (जैसे, हर depth पर दिखने वाला पहला node record करना)।
- **Traversals से tree बनाना:** pre-order आपको root बताता है, और in-order बताता है कि उसके left और right में क्या है।
- **Search results ऊपर bubble होते हैं:** जैसे, *general* binary tree (BST नहीं) में lowest common ancestor हर child से "क्या मुझे इस subtree में p या q मिला?" return करता है, और पहला node जहाँ दोनों sides हाँ कहें, वही answer है।

## Common bugs

:::warning[Tree के जाल]
- **`if not node` base case भूल जाना**, जिससे `AttributeError: 'NoneType' object has no attribute 'left'` आता है।
- **`nonlocal` के बिना outer variable में assign करना।** Nested function के अंदर `best = max(best, x)` `UnboundLocalError` raise करता है। `nonlocal best` use कीजिए (या एक one-item list)।
- **BST को सिर्फ़ direct children से check करना।** कोई node अपने parent को हरा सकता है और फिर भी अपने grandparent के लिए rule तोड़ सकता है। Bounds नीचे pass कीजिए।
- **Queue के रूप में `list.pop(0)`।** यह हर pop पर O(n) है; `collections.deque` और `popleft()` use कीजिए।
- **`len(q)` को loop से पहले की जगह loop के अंदर पढ़ना,** जिससे levels आपस में mix हो जाते हैं।
- **एक जगह height को nodes में और दूसरी जगह edges में गिनना।** एक चुनिए और उसे बोलकर बताइए।
- **Python में गहरे skewed trees:** default recursion limit लगभग 1000 frames है। अगर tree इतना गहरा हो सकता है, तो iterative version use कीजिए।
:::

## Interview में कैसे बोलें

:::interview[Tree problem को narrate करना]
"क्योंकि हर node पर answer उसके subtrees पर depend करता है, मैं post-order DFS use करूँगा। पहले मैं helper define करता हूँ: `dfs(node)` `node` वाले subtree की height return करता है, और empty tree की height 0 है। मैं children के लिए recursive calls पर भरोसा करूँगा और उन्हें इस node पर combine करूँगा। मुझे जो answer चाहिए वो ज़रूरी नहीं कि root की return value ही हो, इसलिए मैं उसे एक अलग variable में track करूँगा जिसे हर node पर update करूँगा। हर node एक बार visit होता है, तो यह O(n) time है, और recursion stack O(h) है: tree balanced हो तो log n, और skewed tree के worst case में n।"
:::

## आपके plan के problems

- [Invert Binary Tree](problem:invert-binary-tree): कोई भी DFS order चलेगा। हर node पर काम पूरी तरह local है।
- [Maximum Depth of Binary Tree](problem:maximum-depth-of-binary-tree): Shape 1 (ऊपर return), या levels गिनते हुए BFS।
- [Same Tree](problem:same-tree): एक साथ दो trees पर DFS; पहले None/None और None/value वाले cases सही कीजिए।
- [Diameter of Binary Tree](problem:diameter-of-binary-tree): Shape 1, जहाँ जो आप return करते हैं वो उससे अलग है जो आप record करते हैं।
- [Balanced Binary Tree](problem:balanced-binary-tree): Shape 1; एक height return कीजिए, और "पहले से unbalanced" signal करने का कोई तरीका ढूँढिए।
- [Subtree of Another Tree](problem:subtree-of-another-tree): हर node पर "same tree" वाला check reuse कीजिए।
- [Lowest Common Ancestor of a BST](problem:lowest-common-ancestor-of-a-binary-search-tree): किस तरफ़ चलना है, यह तय करने के लिए BST ordering use कीजिए।
- [Binary Tree Level Order Traversal](problem:binary-tree-level-order-traversal): BFS-by-level template।
- [Binary Tree Right Side View](problem:binary-tree-right-side-view): level के हिसाब से BFS। हर level का कौन सा node रखना है?
- [Validate Binary Search Tree](problem:validate-binary-search-tree): Shape 2, bounds नीचे pass करते हुए।
- [Kth Smallest Element in a BST](problem:kth-smallest-element-in-a-bst): in-order का मतलब sorted है, इसलिए जल्दी रुक जाइए।
- Stretch: [Count Good Nodes in Binary Tree](problem:count-good-nodes-in-binary-tree): Shape 2, state के रूप में "अब तक का max" के साथ।
- Stretch: [Construct Binary Tree from Preorder and Inorder Traversal](problem:construct-binary-tree-from-preorder-and-inorder-traversal): pre-order root देता है, और in-order left को right से अलग करता है।

## खुद को जाँचें

:::question[BST का कौन सा traversal values को sorted order में देता है, और क्यों?]
In-order (left, node, right)। Left subtree की हर value node से छोटी है और right subtree की हर value बड़ी है, इसलिए पहले left, फिर node, फिर right visit करने से recursion के हर level पर values increasing order में आती हैं।
:::

:::question[Binary tree पर recursive DFS की space complexity क्या है?]
O(h), जहाँ h height है, क्योंकि call stack current root-to-node path के हर node के लिए एक frame रखता है। Balanced tree के लिए यह O(log n) है और skewed tree के लिए O(n)।
:::

:::question[BFS level-order traversal में inner loop से पहले len(q) क्यों पढ़ते हैं?]
उस समय queue में ठीक एक level के nodes होते हैं। जैसे-जैसे आप उन्हें pop करते हैं, उनके children append होते हैं, इसलिए loop के दौरान queue की length बदलती रहती है। पहले size capture कर लेने से हर outer iteration में ठीक एक level process होता है।
:::

:::question["Values ऊपर return करो" वाले problems को "state नीचे pass करो" वाले problems से कैसे अलग पहचानते हैं?]
अगर किसी node का answer उसके subtrees पर depend करता है (height, subtree sum, subtree valid है या नहीं), तो उसे children की return values से post-order में compute कीजिए। अगर किसी node को अपने ancestors या root से आए path की जानकारी चाहिए (running sum, अब तक का max, allowed range), तो उसे pre-order में arguments के रूप में नीचे pass कीजिए।
:::

:::question[Recursive helper के बाहर variable की ज़रूरत कब पड़ती है?]
जब final answer बस root की return value न हो, जैसे जब best path या best tilt किसी भी node पर मिल सकता हो। Helper वो return करता है जो parent को चाहिए, और outer variable को (Python में `nonlocal` के साथ) उससे update करता है जो answer को चाहिए।
:::

:::question[Pre-order traversal iteratively कैसे करते हैं, और right child पहले push क्यों करते हैं?]
Root से शुरू होने वाला एक stack use कीजिए। एक node pop कीजिए, उसे visit कीजिए, फिर उसका right child और उसके बाद left child push कीजिए। Stack last-in, first-out है, इसलिए right पहले push करने का मतलब है कि left child पहले pop और visit होगा, जिससे node, left, right order बना रहता है।
:::

:::question[BST validate करने के लिए हर node को उसके दो children से compare करना काफ़ी क्यों नहीं है?]
BST rule पूरे subtrees पर लागू होता है। Left subtree में गहरा बैठा कोई node अपने parent के किसी ancestor से बड़ा हो सकता है, जबकि अपने parent के relative वो सही हो। आपको सारे ancestors से allowed `(low, high)` range नीचे pass करनी होगी, या check करना होगा कि in-order traversal strictly increasing है।
:::

:::question[BST search की time complexity क्या है, और यह कब खराब होती है?]
O(h): हर comparison एक subtree discard करता है। Balanced BST O(log n) देता है, पर sorted input से बना BST h = n वाली linked list में degenerate हो जाता है, जिससे O(n) मिलता है।
:::
