---
title: Tries
summary: Build a prefix tree in Python, answer prefix queries in O(length of word), and search it with DFS for wildcard and grid-word problems.
week: 9
order: 8
minutes: 18
tags: [dsa, tries, prefix-tree, strings, dfs, python]
---

A **trie** (prefix tree, said "try") stores strings one character per level, so every word that shares a prefix shares a path. "car", "cart" and "cat" all walk through `c → a` before they split.

That sharing is the point: a trie can answer "does any word start with this?" in time proportional to the prefix's length, no matter how many words it holds. It can also do that **one character at a time**, which a hash set can't.

:::tip[Spoiler guard]
The insert, search and startsWith template below *is* Implement Trie, your Friday problem this week. Either attempt it before reading that section, or read it now and write it from memory on Friday without looking back.
:::

## How to recognise it

- Many words, and the question is about **prefixes**: "starts with", autocomplete, "shortest root", "longest common prefix".
- You extend a string one letter at a time (a DFS on a grid, or a stream of characters) and want to **stop early** as soon as no word can match.
- **Wildcards** in a lookup (`.` matches any letter), or "match with exactly one letter changed".
- The design problem literally says "implement a dictionary that supports `addWord` and `search`".

If you only ever need "is this exact word in the set?", a plain `set` is simpler and just as fast.

## The node

Each node has a dictionary of children (character → node) and a flag that marks "a word ends here".

```python
class TrieNode:
    def __init__(self):
        self.children = {}      # char -> TrieNode
        self.is_end = False     # True if a word ends exactly at this node
```

Words "car", "cart", "cat", "dog" (a `*` marks `is_end`):

```mermaid
flowchart TD
  R(("root")) --> C((c))
  R --> D((d))
  C --> A((a))
  A --> RR(("r*"))
  A --> T(("t*"))
  RR --> T2(("t*"))
  D --> O((o))
  O --> G(("g*"))
```

The flag matters. After inserting "cart", the path `c → a → r` exists, but "car" is a word only if you inserted it and set `is_end` on the `r` node.

## Template: insert, search, startsWith

```python
class Trie:
    def __init__(self):
        self.root = TrieNode()

    def insert(self, word):
        node = self.root
        for ch in word:
            if ch not in node.children:
                node.children[ch] = TrieNode()
            node = node.children[ch]
        node.is_end = True                    # mark the last node

    def _walk(self, s):
        """Follow s from the root; return the last node, or None if the path breaks."""
        node = self.root
        for ch in s:
            node = node.children.get(ch)
            if node is None:
                return None
        return node

    def search(self, word):
        node = self._walk(word)
        return node is not None and node.is_end   # path exists AND a word ends here

    def starts_with(self, prefix):
        return self._walk(prefix) is not None     # path exists is enough
```

The only difference between `search` and `starts_with` is the `is_end` check.

::video{id="zIjfhVPRZCg" title="Data Structures: Tries — HackerRank (Gayle Laakmann McDowell)"}

A short visual walkthrough of insert and lookup. The video's code isn't Python, but the structure matches the template above.

:::tip[The 4-line version]
For a quick script you can skip the class and nest dicts, using a sentinel key for "end of word":

`node = node.setdefault(ch, {})` for each char, then `node["$"] = True`.

It's handy in interviews when you're short on time, but say out loud that `"$"` must not be a real character in the input.
:::

## Complexity, and why not a set of prefixes?

Let `L` be a word's length and `N` the number of words.

| Operation | Trie | Set of all words | Set of all prefixes |
|---|---|---|---|
| insert a word | O(L) | O(L) to hash | O(L²): L slices of up to L chars |
| exact search | O(L) | O(L) | O(L) |
| prefix check | O(L) | O(N·L) scan | O(L) |
| extend by one char | **O(1)**: step to a child | rehash the whole string | rehash the whole string |
| space | O(total chars), shared prefixes stored once | O(total chars) | O(sum of L²) |

The last two rows explain why tries win. A prefix set burns memory because "c", "ca", "car", "cart" are four separate strings. And when you're growing a string letter by letter (as in a grid DFS), the trie keeps a **pointer to where you are**, so each new letter costs O(1). With a set you'd re-slice and rehash the string every step.

## Worked example 1: Replace Words (LeetCode 648)

You get a dictionary of **roots** (`["cat", "bat", "rat"]`) and a sentence. Replace every word with the **shortest** root that is its prefix, if any.

`"the cattle was rattled by the battery"` → `"the cat was rat by the bat"`

**Brute force:** for each word, try every root with `startswith`. That's O(words × roots × L).

**Trie:** insert the roots. For each word, walk the trie and return at the **first** node with `is_end`. That's the shortest root by construction.

```python
def replaceWords(dictionary, sentence):
    root = TrieNode()
    for w in dictionary:                      # build
        node = root
        for ch in w:
            node = node.children.setdefault(ch, TrieNode())
        node.is_end = True

    def shortest_root(word):
        node = root
        for i, ch in enumerate(word):
            if ch not in node.children:
                return word                   # path broke: no root matches
            node = node.children[ch]
            if node.is_end:
                return word[: i + 1]          # first word-end = shortest root
        return word

    return " ".join(shortest_root(w) for w in sentence.split())
```

Dry run for a few words:

```text
word       walk                          result
the        't' not a child of root       "the"   (unchanged)
cattle     c -> a -> t (is_end)          "cat"
rattled    r -> a -> t (is_end)          "rat"
battery    b -> a -> t (is_end)          "bat"
```

**Complexity:** O(total characters in the dictionary) to build, plus O(length of the sentence) to scan, since each word stops at its root or its own end.

## Searching with DFS: when one path isn't enough

A normal lookup follows **one** child per character. Some queries need to explore **several** children, for example:

- `.` matches any letter, so at that position try **every** child.
- "Exactly one letter may differ", so at each position you may follow the matching child **or** spend your one mismatch on a different child.

Both become a DFS over the trie with `(node, index in query, extra state)`. Branches die as soon as a character has no child, which keeps the search fast in practice.

### Worked example 2: Implement Magic Dictionary (LeetCode 676)

`buildDict(words)` stores the words. `search(word)` returns `True` if changing **exactly one** character of `word` gives a stored word.

The state is `(node, i, changed)`. At each position:

- follow the child that **matches** `word[i]`, keeping `changed` as it is, or
- follow any **different** child, but only if we haven't changed anything yet.

At the end of the query we need `changed` to be True and `node.is_end` to be True.

```python
class MagicDictionary:
    def __init__(self):
        self.root = TrieNode()

    def buildDict(self, dictionary):
        for w in dictionary:
            node = self.root
            for ch in w:
                node = node.children.setdefault(ch, TrieNode())
            node.is_end = True

    def search(self, searchWord):
        def dfs(node, i, changed):
            if i == len(searchWord):
                return changed and node.is_end
            for ch, child in node.children.items():
                if ch == searchWord[i]:
                    if dfs(child, i + 1, changed):
                        return True
                elif not changed:             # spend the one allowed change here
                    if dfs(child, i + 1, True):
                        return True
            return False                      # every branch failed

        return dfs(self.root, 0, False)
```

Dry run with the dictionary `["hello", "leetcode"]`:

```text
search("hhllo")
root --h (match)--> h --e (differs from 'h', spend change)--> e
     --l (match)--> l --l (match)--> l --o (match)--> o
end: changed = True, is_end = True              -> True

search("hello")
the only full path is the exact match, so changed stays False -> False
(root --l (change)--> l, then 'e' vs 'e' matches, but 'e' vs 'l' would need a second change -> dead end)
```

**Complexity:** in the worst case the mismatch can be spent at any of the `L` positions, and at each one we may try up to 26 children, so a search costs roughly O(26 · L²). That's still tiny for typical word lengths, and real tries prune most branches early.

:::note[Wildcard search is the same shape]
For a `.` wildcard, replace "spend the one change" with "if the query char is `.`, loop over all children; otherwise follow the matching child". Worst case is O(26^k · L) for k wildcards, but missing children prune most branches.
:::

## Tries plus backtracking on a grid

The classic hard problem here is finding **all** dictionary words in a letter grid (Word Search II). Running a separate grid search for each word repeats a lot of work. The trie version searches for all of them at once:

1. Insert every word into a trie. Storing the full word at its end node, instead of a boolean, makes collecting results easy.
2. Start a grid DFS from every cell, carrying the **current trie node** along with the cell.
3. Step to a neighbouring cell only if its letter is a **child of the current trie node**. If it isn't, no word continues this way, so prune.
4. When you reach a node that ends a word, record it and clear the marker so it isn't found twice.
5. Mark the cell visited before recursing and restore it afterwards (standard backtracking).

```mermaid
flowchart LR
  A["cell (r, c), trie node"] --> B{"grid letter is a child of node?"}
  B -- no --> C["prune this branch"]
  B -- yes --> D["move to child, record a word if one ends here"]
  D --> E["mark cell, DFS 4 neighbours, unmark"]
```

The trie replaces "is this path a prefix of any word?" (expensive with a list or set) with one dictionary lookup per step. You'll practise the grid half of this in the [backtracking lesson](pattern:backtracking).

## Variations

- **Counts at each node:** store how many words pass through a node to answer "how many words start with X?" in O(L).
- **Autocomplete / search suggestions:** walk to the prefix node, then DFS to collect words in sorted order (iterate children alphabetically).
- **Store the word at the end node** instead of a boolean, which is useful whenever you need to output words found during a DFS.
- **Fixed 26-slot arrays** (`[None] * 26`) instead of dicts: slightly faster and smaller, common in Java/C++ solutions, rarely needed in Python.
- **Binary trie:** store numbers bit by bit (two children: 0 and 1) to find the maximum XOR pair greedily.

## Common bugs

:::warning[Trie traps]
- **Forgetting `is_end`, or setting it on the wrong node.** Then `search("car")` returns True when only "cart" was inserted, or a word you inserted isn't found.
- **Creating nodes during a search.** Using `setdefault` in `search` silently adds paths, so later prefix checks lie. Use `.get()` or `in` when reading.
- **Mutable default arguments:** `def __init__(self, children={})` shares one dict across every node. Always create the dict inside `__init__`.
- **Returning after the first failing branch in a DFS.** Return `True` as soon as a branch succeeds, but only return `False` after **every** branch has failed.
- **Confusing the root with the first letter:** the root holds no character. Its children are the first letters.
:::

## How to say it in an interview

:::interview[Narrating a trie solution]
"Because we have many words and the queries are about prefixes, I'll put the words in a trie. Each node has a dict of children and a flag for 'a word ends here'. Insert and lookup are O(L) in the word length, independent of how many words there are, and shared prefixes are stored once. For this query I need to explore more than one child at some positions, so I'll do a DFS over the trie that carries the node, my index in the query, and any extra state. Branches with no matching child die immediately, so in practice it's fast. The worst case is exponential in the number of free positions, which I'd mention as a trade-off."
:::

## Problems in your plan

- [Implement Trie (Prefix Tree)](problem:implement-trie-prefix-tree): the template itself. Write it from memory, then check `search` against `startsWith`.
- Stretch: [Design Add and Search Words Data Structure](problem:design-add-and-search-words-data-structure): DFS over the trie where `.` branches into every child.
- Later: [Word Search](problem:word-search) (week 11) is the single-word grid version without a trie. Do it first; it's the backtracking half of Word Search II.

## Check yourself

:::question[What does each trie node store?]
A mapping from character to child node (a dict in Python) and a boolean that marks whether a word ends exactly at this node. The root stores no character. Its children are the possible first letters.
:::

:::question[What is the time complexity of insert and search in a trie?]
O(L), where L is the length of the word or prefix: one step per character. It doesn't depend on how many words are stored. Space is O(total characters inserted), and shared prefixes are stored only once.
:::

:::question[Why does search check is_end but startsWith doesn't?]
`startsWith` only needs the path for the prefix to exist. `search` needs the path to exist and a word to actually end there. After inserting "cart", the path for "car" exists, but "car" isn't a stored word unless its `r` node has `is_end` set.
:::

:::question[When is a trie better than a hash set of words?]
When you need prefix queries, or when you build a string one character at a time and want to stop as soon as no word can match. A trie keeps a pointer to your current position, so each extra character costs O(1) and you can prune instantly. For exact-match lookups only, a set is simpler.
:::

:::question[How does wildcard search work in a trie, and what does it cost?]
Use a DFS over (node, index). For a normal character, follow the matching child. For a wildcard, try every child and return True if any branch succeeds. The worst case is O(26^k · L) for k wildcards, but missing children prune most branches.
:::

:::question[Why does a trie speed up finding many words in a letter grid?]
Without it, you'd run a separate grid search for each word. With all words in one trie, a single DFS from each cell carries the current trie node, and any step whose letter isn't a child of that node is pruned immediately. So every word is searched at once, and dead-end paths stop after one lookup.
:::

:::question[What Python bug appears when a trie node is written as def __init__(self, children={})?]
The default dict is created once when the function is defined and shared by every node that uses the default. Inserting into one node's children then changes all of them. Create the dict inside `__init__` instead: `self.children = {}`.
:::
