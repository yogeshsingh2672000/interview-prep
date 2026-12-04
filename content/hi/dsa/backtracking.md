---
title: Backtracking
summary: एक ही choose, explore, un-choose template से subsets, combinations और permutations generate करें, duplicates और pruning संभालें, और grids पर backtracking करें, Python में।
week: 11
order: 10
minutes: 22
tags: [dsa, backtracking, recursion, dfs, combinatorics, python]
source_hash: 545531fda00b
---

Backtracking असल में **decisions के tree पर DFS** है। आप candidate answer को एक-एक choice करके बनाते हैं। जब candidate पूरा हो जाए, उसे record करते हैं। जब पक्का हो जाए कि यह काम नहीं करेगा, तो उस branch को जल्दी छोड़ देते हैं। दोनों ही cases में आप **अपनी आख़िरी choice undo करते हैं** और अगली try करते हैं।

यह brute force है, लेकिन organised brute force: हर possibility ठीक एक बार explore होती है, और pruning पूरे के पूरे subtrees काट देती है जिनके बारे में आप साबित कर सकते हैं कि वे बेकार हैं।

:::tip[Spoiler से बचाव]
Subsets और permutations templates लगभग Subsets (Monday) और Permutations (Wednesday) के जवाब ही हैं। ईमानदार 25-minute attempt के लिए, या तो "Three templates" पढ़ने से पहले वे problems try करें, या अभी पढ़ लें और उस दिन बिना वापस देखे decision tree से code दोबारा बनाएँ।
:::

## इसे कैसे पहचानें

- Output किसी चीज़ का **"सब कुछ"** है: सारे subsets, combinations, permutations, partitions, valid strings, placements।
- "इन constraints को satisfy करने वाला **कोई भी** arrangement ढूँढो" (N-Queens, Sudoku, grid में एक word)।
- **छोटे inputs:** n ≤ 10 से 20 एक strong hint है कि exponential time expected है।
- Output का size खुद exponential है, इसलिए कोई भी algorithm उसे list करने से तेज़ नहीं हो सकता।

अगर सवाल list की जगह **count** या **best** value पूछता है, और subproblems repeat होते हैं, तो शायद यह [dynamic programming](pattern:dp-1d) है।

## Template: choose, explore, un-choose

```python
def solve(inputs):
    results, path = [], []

    def backtrack(start):                     # start (or index) = where choices begin
        if is_complete(path):                 # goal
            results.append(path[:])           # COPY: path keeps changing
            return
        for choice in candidates(start):
            if not is_valid(choice, path):    # constraint: prune
                continue
            path.append(choice)               # choose
            backtrack(next_start(choice))     # explore
            path.pop()                        # un-choose

    backtrack(0)
    return results
```

Code लिखने से पहले तीन सवालों का जवाब दो। ये नीचे वाले video की "three keys" हैं:

1. **Choice:** हर level पर मैं कौन सा decision लेता हूँ?
2. **Constraints:** partial path कब पहले से ही invalid है, ताकि मैं रुक सकूँ?
3. **Goal:** path कब एक complete answer है?

::video{id="Zq4upTEaQyM" title="The Backtracking Blueprint: The Legendary 3 Keys To Backtracking Algorithms — Back To Back SWE"}

## Decision tree

यह रहे `1..4` में से 2 numbers के सारे combinations। हर node current `path` है, हर edge एक `append` है, और edge पर वापस ऊपर जाना `pop` है।

```mermaid
flowchart TD
  R["[]"] --> A["[1]"]
  R --> B["[2]"]
  R --> C["[3]"]
  R --> D["[4] pruned: nothing left to pair with"]
  A --> A2["[1,2] keep"]
  A --> A3["[1,3] keep"]
  A --> A4["[1,4] keep"]
  B --> B3["[2,3] keep"]
  B --> B4["[2,4] keep"]
  C --> C4["[3,4] keep"]
```

ज़्यादातर काम दो observations करते हैं:

- **हर loop को `start` से शुरू करना** (0 से नहीं) का मतलब है कि आप सिर्फ़ आख़िरी वाले से बड़े numbers चुनते हैं। इसीलिए `[2,1]` कभी नहीं आता, तो order से duplicates नहीं बनते।
- **Pruning** `[4]` वाली branch को explore होने से पहले ही हटा देती है: उसे एक और number चाहिए और कोई बचा नहीं है।

## तीन templates: subsets, combinations, permutations

### Subsets: हर node एक answer है

```python
def subsets(nums):
    res, path = [], []

    def backtrack(start):
        res.append(path[:])                   # record at EVERY node
        for i in range(start, len(nums)):
            path.append(nums[i])
            backtrack(i + 1)                  # later elements only
            path.pop()

    backtrack(0)
    return res
```

### Combinations: सिर्फ़ size k वाले paths answers हैं

```python
def combine(n, k):
    res, path = [], []

    def backtrack(start):
        if len(path) == k:                    # goal
            res.append(path[:])
            return
        need = k - len(path)
        for x in range(start, n - need + 2):  # prune: leave room for the rest
            path.append(x)
            backtrack(x + 1)
            path.pop()

    backtrack(1)
    return res
```

Bound `n - need + 2` यह कहता है: अगर मैं `x` चुनूँ, तो `x..n` वाले numbers को बचे हुए `need` slots अभी भी भरने चाहिए। इसके बिना भी code सही है, बस धीमा है। वह `[4]` जैसी branches explore करता है और फिर कुछ नहीं पाता।

### Permutations: order मायने रखता है, इसलिए track करो कि क्या used है

```python
def permute(nums):
    res, path = [], []
    used = [False] * len(nums)

    def backtrack():
        if len(path) == len(nums):
            res.append(path[:])
            return
        for i in range(len(nums)):            # from 0 every time: order matters
            if used[i]:
                continue
            used[i] = True
            path.append(nums[i])
            backtrack()
            path.pop()
            used[i] = False                   # un-choose BOTH pieces of state

    backtrack()
    return res
```

| | Loop कहाँ से शुरू | कब record करता है | Answers की गिनती |
|---|---|---|---|
| Subsets | `start` | हर node पर | 2ⁿ |
| Combinations (size k) | `start` | `len(path) == k` | C(n, k) |
| Permutations | 0, `used` को skip करते हुए | `len(path) == n` | n! |
| Reuse allowed (unlimited picks) | `start`, `i + 1` की जगह `i` के साथ recurse | target पहुँचने पर | depend करता है |

## Duplicates संभालना: sort करो, फिर skip करो

अगर input में repeated values हैं, तो ऊपर वाले templates repeated answers देंगे। जैसे, `[1, 2, 2]` के subsets में `[1, 2]` दो बार आता है: एक बार पहले 2 के साथ और एक बार दूसरे के साथ।

Fix: **sort** करो, ताकि बराबर values पास-पास हों, फिर **एक ही tree level पर same value दो बार कभी मत चुनो**।

Subset और combination style (start index) के लिए:

```python
for i in range(start, len(nums)):
    if i > start and nums[i] == nums[i - 1]:
        continue                  # same value already tried at this level
    ...
```

`i > start` (न कि `i > 0`) ही इसे "same level" बनाता है। Tree में **और गहराई में**, पहले 2 के ठीक बाद दूसरा 2 चुनना allowed है, और इसी तरह `[2, 2]` बचता है।

Permutation style (used array) के लिए equivalent rule यह है: बराबर values की एक run में से उन्हें सिर्फ़ **क्रम से** इस्तेमाल करो।

```python
for i in range(len(nums)):
    if used[i]:
        continue
    if i > 0 and nums[i] == nums[i - 1] and not used[i - 1]:
        continue                  # an equal twin to the left hasn't been placed yet
    ...
```

यह Permutations II (LeetCode 47) है। `[1, 1, 2]` पर यह 6 की जगह 3 results (`112, 121, 211`) देता है।

## Worked example 1: Combination Sum III (LeetCode 216), pruning

**1 से 9 तक के k distinct numbers** के ऐसे सारे combinations ढूँढो जिनका जोड़ **n** हो।

- **Choice:** अगला number, जो पिछली बार चुने गए से बड़ा हो।
- **Constraints:** अगर number उससे बड़ा है जितना पहुँचना बाकी है, तो रुक जाओ। Choices बढ़ते क्रम में हैं, इसलिए हर अगला number भी बड़ा है, तो `continue` की जगह `break` करो।
- **Goal:** `k` numbers चुन लिए और remainder ठीक 0 है।

```python
def combinationSum3(k, n):
    res, path = [], []

    def backtrack(start, remaining):
        if len(path) == k:
            if remaining == 0:
                res.append(path[:])
            return                            # k numbers used: stop either way
        for x in range(start, 10):
            if x > remaining:
                break                         # sorted choices: the rest are bigger too
            path.append(x)
            backtrack(x + 1, remaining - x)
            path.pop()

    backtrack(1, n)
    return res
```

`k = 3, n = 7` के लिए dry run:

```mermaid
flowchart TD
  R["[] rem 7"] --> A["[1] rem 6"]
  R --> B["[2] rem 5"]
  R --> C["[3] rem 4"]
  A --> A2["[1,2] rem 4"]
  A --> A3["[1,3] rem 3"]
  A2 --> A23["[1,2,3] rem 1: size 3, fail"]
  A2 --> A24["[1,2,4] rem 0: keep"]
  A3 --> A3x["next is 4 > 3: break"]
  B --> B3["[2,3] rem 2"]
  B3 --> B3x["next is 4 > 2: break"]
  C --> C4["[3,4] rem 0, size 2: next is 5 > 0, break"]
```

```text
path        remaining   what happens
[1]         6           try 2..6
[1,2]       4           try 3, 4; at 5 > 4 -> break
[1,2,3]     1           size 3 but remaining != 0 -> discard
[1,2,4]     0           size 3 and remaining 0 -> record [1,2,4]
[1,3]       3           4 > 3 -> break immediately
[1,4] ...   2, 1, 0     each breaks immediately (next number too big)
[2] ...                 [2,3] rem 2 -> break; [2,4], [2,5] dead
[3]         4           [3,4] rem 0 but only 2 numbers -> 5 > 0, break
[4] .. [7]              too big to finish with 2 more increasing numbers
result: [[1, 2, 4]]
```

Pruning के बिना यह सारे C(9, 3) = 84 triples explore करता है। `break` के साथ यह कुछ दर्जन nodes ही explore करता है।

## Worked example 2: Path with Maximum Gold (LeetCode 1219), grid backtracking

एक grid में gold की मात्राएँ हैं (0 का मतलब खाली)। आप gold वाली किसी भी cell से शुरू करके कहीं भी रुक सकते हैं, ऊपर, नीचे, बाएँ या दाएँ जा सकते हैं, कभी 0 पर पैर नहीं रख सकते, और एक path में कोई cell दो बार visit नहीं कर सकते। ज़्यादा से ज़्यादा कितना gold collect कर सकते हैं, वह return करो।

Grid पर "path" visited cells का set है। **Choose / un-choose** step बन जाता है **visited mark करना / restore करना**:

```python
def getMaximumGold(grid):
    rows, cols = len(grid), len(grid[0])

    def dfs(r, c):
        if r < 0 or c < 0 or r == rows or c == cols or grid[r][c] == 0:
            return 0
        gold = grid[r][c]
        grid[r][c] = 0                          # choose: mark visited
        best = 0
        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            best = max(best, dfs(r + dr, c + dc))   # explore
        grid[r][c] = gold                       # un-choose: restore
        return gold + best

    return max(dfs(r, c) for r in range(rows) for c in range(cols))
```

Cell को 0 set करने से पहले से मौजूद "0 पर नहीं जा सकते" वाला check ही visited check का काम कर देता है, तो अलग set की ज़रूरत नहीं। उसे restore करना ज़रूरी है: दूसरी starting cells को original grid चाहिए।

`[[0,6,0],[5,8,7],[0,9,0]]` पर 9 से शुरू करके dry run:

```text
dfs(9)  mark 9 -> try neighbours
  dfs(8)  mark 8 -> neighbours 6, 5, 7, and 9 (now 0)
    dfs(6) -> 6 (its only gold neighbour, 8, is marked)
    dfs(5) -> 5
    dfs(7) -> 7
  best = 7 -> restore 8 -> return 8 + 7 = 15
restore 9 -> return 9 + 15 = 24
```

सारे starts में max = **24** (9 → 8 → 7)।

## Complexity

Backtracking exponential है, इसलिए यह समझाने के लिए तैयार रहो कि number कहाँ से आता है: **(decision tree में nodes की गिनती) × (हर node पर काम)**।

| Problem का shape | Time | क्यों |
|---|---|---|
| n के subsets | O(n · 2ⁿ) | 2ⁿ answers, हर एक को copy करने में O(n) |
| Combinations C(n, k) | O(k · C(n, k)) | C(n, k) answers, size k की copy |
| n के permutations | O(n · n!) | n! answers, size n की copy |
| Length L का grid path | O(R · C · 3^L) | हर step पर ज़्यादा से ज़्यादा 3 नई directions |

Extra space recursion depth plus `path` है: O(n), या grid पर O(L), output को छोड़कर।

## Common bugs

:::warning[Backtracking के जाल]
- **`res.append(path[:])` की जगह `res.append(path)`।** हर saved answer एक ही list object है, जो सारे pops के बाद खाली हो जाता है।
- **Un-choose करना भूल जाना:** कोई `pop()` नहीं, `used[i]` कभी reset नहीं हुआ, या grid cell कभी restore नहीं हुई। बाद की branches पुराना (stale) state देखती हैं।
- **`backtrack(i + 1)` की जगह `backtrack(start + 1)`।** इससे पहले वाले elements बिना order के reuse हो जाते हैं और duplicates बनते हैं।
- **Duplicate skip में `i > start` की जगह `i > 0`।** यह उन valid answers को भी skip कर देता है जो tree में गहराई में बराबर value reuse करते हैं।
- **पहले sort किए बिना duplicates skip करना,** जिससे बराबर values पास-पास नहीं होतीं।
- **Grid पर mark और restore के बीच early `return`**, जिससे cell हमेशा के लिए marked रह जाती है।
:::

:::tip[Strings को un-choose करने की ज़रूरत नहीं]
अगर path एक string है, तो recursion में `path + ch` pass करने से हर branch के लिए नई string बनती है, इसलिए undo करने को कुछ नहीं है। इसकी cost हर step पर O(L) है, जो छोटे outputs के लिए ठीक है, जैसे phone-letter combinations।
:::

## Interview में कैसे बोलें

:::interview[Backtracking solution को narrate करना]
"हमें हर valid combination चाहिए, तो output खुद exponential है और मैं backtracking इस्तेमाल करूँगा। हर level पर choice यह है कि अगला कौन सा number जोड़ना है; मैं सिर्फ़ आख़िरी वाले के बाद के numbers लूँगा ताकि एक ही set दो orders में generate न हो। Constraint running sum है: जैसे ही वह target से ज़्यादा हो, हर अगला number और बड़ा है, तो मैं loop से break कर सकता हूँ। Goal है ठीक target तक पहुँचना। मैं append करूँगा, recurse करूँगा, फिर undo करने के लिए pop करूँगा, और record करते समय path की copy बनाऊँगा। Time exponential है, मोटे तौर पर decision tree के nodes की गिनती गुणा copy cost, और extra space recursion के लिए O(depth) है।"
:::

## आपके plan के problems

- [Subsets](problem:subsets): subsets template। Decision tree का हर node एक answer है।
- [Combination Sum](problem:combination-sum): combinations वाला shape, लेकिन एक number reuse हो सकता है। किस index के साथ recurse करोगे?
- [Permutations](problem:permutations): `used[]` template (या swap-based)।
- [Subsets II](problem:subsets-ii): subsets plus sort और same level पर skip।
- [Word Search](problem:word-search): mark और restore के साथ grid backtracking; पहले गलत letter पर prune करो।
- [Letter Combinations of a Phone Number](problem:letter-combinations-of-a-phone-number): हर digit के लिए एक level; choices उस digit के letters हैं।
- Stretch: [Combination Sum II](problem:combination-sum-ii): हर number एक बार, और input में duplicates हैं। Sort, skip, और break।
- Stretch: [Palindrome Partitioning](problem:palindrome-partitioning): choice यह है कि अगला cut कहाँ लगे; सिर्फ़ तब recurse करो जब piece palindrome हो।
- दोबारा देखें: [Generate Parentheses](problem:generate-parentheses) (week 5): backtracking जहाँ open और close counts constraints हैं।

## खुद को जाँचें

:::question[Backtracking template के तीन steps क्या हैं?]
Choose (choice को append करो और कोई भी state update करो, जैसे उसे used mark करना), explore (recurse करो), un-choose (pop करो और वह state restore करो)। Choice undo करने से वही `path` object अगली branch के लिए reuse हो पाता है।
:::

:::question[Results में path की जगह path[:] क्यों append करना ज़रूरी है?]
`path` एक ही list है जो लगातार modify होती रहती है। उसे append करने से एक reference store होता है, तो हर saved answer एक ही object होगा, जो सारे pops के बाद खाली हो जाता है। `path[:]` (या `list(path)`) एक snapshot store करता है।
:::

:::question[Subsets, combinations और permutations templates में क्या फ़र्क है?]
Subsets `start` से loop करते हैं और हर node पर record करते हैं। Combinations `start` से loop करते हैं और सिर्फ़ तब record करते हैं जब path में k items हों। Permutations हर बार 0 से loop करते हैं, `used` array में marked indexes skip करते हैं, और तब record करते हैं जब path में सारे n items हों।
:::

:::question[जब input में repeated values हों, तो duplicate answers से कैसे बचें?]
Input को sort करो ताकि बराबर values पास-पास हों। Start-index templates में `nums[i]` को तब skip करो जब `i > start` और `nums[i] == nums[i - 1]`, ताकि एक ही tree level पर same value दो बार try न हो। Permutations में किसी element को तब skip करो जब उसका बराबर वाला left neighbour अभी used न हुआ हो।
:::

:::question[Pruning करते समय continue की जगह break कब इस्तेमाल कर सकते हैं?]
जब candidates sorted हों और candidates बढ़ने के साथ constraint और बिगड़ता जाए। जैसे, अगर current number पहले ही remaining target से बड़ा है, तो हर अगला number भी बड़ा होगा, इसलिए loop का पूरा बाकी हिस्सा skip किया जा सकता है।
:::

:::question[n items के सारे permutations generate करने की time complexity क्या है, और क्यों?]
O(n · n!)। n! permutations हैं (decision tree की leaves), और हर एक को results में copy करने में O(n) लगता है। Recursion depth, और इसलिए extra space, O(n) है, output को छोड़कर।
:::

:::question[Grid backtracking में किसी cell से explore करने के बाद उसे restore करना क्यों ज़रूरी है?]
Cell को mark करने से वह current path में दोबारा इस्तेमाल नहीं होती। लेकिन दूसरे paths, दूसरी starting cells या दूसरी branches से, जायज़ तौर पर उससे गुज़र सकते हैं। अगर आप उसे restore नहीं करते, तो उन paths को cell blocked दिखती है और answer गलत आता है।
:::
