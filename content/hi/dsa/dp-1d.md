---
title: 1-D Dynamic Programming
summary: Brute-force recursion को memoisation में, फिर bottom-up table में, फिर O(1) space में बदलें, और common 1-D patterns पर five-step DP recipe लगाएँ, Python में।
week: 15
order: 15
minutes: 28
tags: [dsa, dynamic-programming, memoization, recursion, python]
source_hash: 0341de29f0d8
---

Dynamic programming सुनने में डरावना लगता है, लेकिन यह एक ही idea है: **brute-force recursion लिखो, ध्यान दो कि वह एक ही subproblems को बार-बार solve कर रहा है, और हर answer पहली बार में ही store कर लो।** बाकी सब (tables, loop order, space tricks) उसके ऊपर की housekeeping है।

"1-D" का मतलब है कि state एक single number है, आमतौर पर input में एक index `i` या एक amount `t`, इसलिए table एक single list है।

## इसे कैसे पहचानें

- **"कितने तरीके…"**, **"minimum/maximum cost/score/length…"**, **"क्या यह possible है कि…"**।
- हर step पर आप एक **choice** करते हो (लो या छोड़ो, कौन सा piece, कौन सा coin), और वह choice **आगे क्या possible है उस पर असर डालती है**।
- आपका brute-force recursion **same arguments को बार-बार compute करता है** (recursion tree बनाओ और repeats ढूँढो)।
- कोई greedy idea किसी छोटे counter-example पर fail हो गया ([greedy](pattern:greedy) देखें)।
- n ≤ 10³ से 10⁴ जैसे constraints, यानी O(n) या O(n²) expected है और exponential नहीं।

## Recursion से DP तक, चार steps में

हम **Tribonacci** numbers इस्तेमाल करेंगे (LeetCode 1137): `T(0) = 0`, `T(1) = T(2) = 1`, और `T(n) = T(n−1) + T(n−2) + T(n−3)`।

### Step 1: सादी recursion

```python
def trib(n):
    if n == 0:
        return 0
    if n <= 2:
        return 1
    return trib(n - 1) + trib(n - 2) + trib(n - 3)
```

यह सही है, लेकिन हर call तीन तरफ़ branch करती है, इसलिए यह लगभग O(3ⁿ) है। Tree से वजह दिखती है। `T(3)` दो बार solve होता है और `T(2)` चार बार, और n बढ़ने के साथ यह exponentially बदतर होता जाता है:

```mermaid
flowchart TD
  A["T(5)"] --> B["T(4)"]
  A --> C["T(3)"]
  A --> D["T(2)"]
  B --> E["T(3)"]
  B --> F["T(2)"]
  B --> G["T(1)"]
  C --> H["T(2)"]
  C --> I["T(1)"]
  C --> J["T(0)"]
  E --> K["T(2)"]
  E --> L["T(1)"]
  E --> M["T(0)"]
```

**Overlapping subproblems** (एक ही call का repeat होना) plus **optimal substructure** (answer छोटे versions के answers से बनता है), ठीक यही वह स्थिति है जब DP लागू होता है।

### Step 2: memoisation (top-down)

हर result को पहली बार compute होते ही cache कर लो। Python में यह एक decorator से हो जाता है:

```python
from functools import cache

@cache
def trib(n):
    if n == 0:
        return 0
    if n <= 2:
        return 1
    return trib(n - 1) + trib(n - 2) + trib(n - 3)
```

अब हर `n` एक बार compute होता है: **O(n) time, O(n) space** (cache plus recursion depth)। Interview में सही answer तक पहुँचने का यह अक्सर सबसे तेज़ रास्ता है: recursion लिखो, `@cache` जोड़ दो।

:::tip[LeetCode पर @cache]
Cached function को method के **अंदर** define करो, ताकि हर test case को नया cache मिले, और सिर्फ़ hashable arguments pass करो (ints, strings, tuples, lists नहीं)। अगर कोई argument कभी नहीं बदलता (जैसे input list), तो उसे pass ही मत करो; उसे enclosing scope से पढ़ लो।
:::

### Step 3: tabulation (bottom-up)

इसे उल्टा कर दो: base cases से ऊपर की तरफ़ table भरो, ताकि जो भी value चाहिए वह पहले से वहाँ हो।

```python
def tribonacci(n):
    dp = [0, 1, 1] + [0] * max(0, n - 2)   # dp[i] = T(i)
    for i in range(3, n + 1):
        dp[i] = dp[i - 1] + dp[i - 2] + dp[i - 3]
    return dp[n]
```

```text
i      0  1  2  3  4  5  6
dp[i]  0  1  1  2  4  7  13
```

यह अब भी O(n) time और space है, लेकिन recursion नहीं है, इसलिए बड़े n के लिए recursion-limit का risk नहीं।

### Step 4: space optimisation

`dp[i]` सिर्फ़ पिछली तीन values पढ़ता है, इसलिए list की जगह तीन variables रखो:

```python
def tribonacci(n):
    a, b, c = 0, 1, 1                 # T(i), T(i+1), T(i+2)
    for _ in range(n):
        a, b, c = b, c, a + b + c     # slide the window forward
    return a
```

**O(n) time, O(1) space।** यह step तभी करो जब table वाला version सही हो। यह एक optimisation है, शुरुआत यहाँ से नहीं करनी।

::video{id="oBt53YbR9Kk" title="Dynamic Programming - Learn to Solve Algorithmic Problems & Coding Challenges — freeCodeCamp.org"}

Alvin का course (JavaScript में) memoisation और tabulation का सबसे अच्छा visual explanation है। पहले Fibonacci और grid-traveller वाले sections और memoisation recipe देखो। बाद के sections ("bestSum", "canConstruct") [Coin Change](problem:coin-change) और [Word Break](problem:word-break) के करीबी रिश्तेदार हैं, इसलिए उन्हें तब तक बचाकर रखो जब तक आप वे problems attempt न कर लो।

## DP recipe

Code लिखने से पहले इन पाँच सवालों का जवाब **शब्दों में** दो। पूरा design यही है।

1. **State:** `dp[i]` का मतलब क्या है? Sentence लिखो, जैसे "questions `i` से आगे मैं ज़्यादा से ज़्यादा कितने points कमा सकता हूँ"।
2. **Transition:** `dp[i]` छोटे states से कैसे बनता है? Choices यहीं आती हैं (`max`, `min`, `+`)।
3. **Base cases:** सबसे छोटे states, जो आपको बिना compute किए पता हैं।
4. **Order:** states को ऐसे compute करो कि dependencies पहले से हो चुकी हों (अगर `dp[i]`, `dp[i−1]` पढ़ता है तो left to right, अगर `dp[i+1]` पढ़ता है तो right to left)।
5. **Answer:** final answer किस state में है: `dp[n]`, `dp[0]`, या `max(dp)`?

अगर state पर अटक गए हो, तो पूछो: **"अगला decision लेने के लिए मुझे अतीत (या भविष्य) के बारे में क्या जानना ज़रूरी है?"** वही आपका state है।

## Pattern 1: Fibonacci-like

`dp[i]` **पिछले states की एक fixed गिनती** पर depend करता है (ऊपर वाला Tribonacci)। "आप 1 या 2 steps चल सकते हो", "हर position पिछली k positions पर depend करती है" जैसी बातें ढूँढो। ये लगभग हमेशा O(1) space तक घट जाते हैं।

## Pattern 2: take or skip

हर item पर चुनो कि उसे **लेना** है (कुछ मिलता है, लेकिन आगे क्या allowed है उस पर असर पड़ता है) या **छोड़ना** है।

### Worked example 1: Solving Questions With Brainpower (LeetCode 2140)

`questions[i] = [points, brainpower]`। Questions को order में देखते जाओ। Question `i` solve करने पर `points` मिलते हैं, लेकिन अगले `brainpower` questions skip करने पड़ते हैं। उसे skip करने की कोई cost नहीं। Points maximise करो।

1. **State:** `dp[i]` = questions `i..n−1` से maximum points।
2. **Transition:** `dp[i] = max(dp[i + 1], points + dp[i + brainpower + 1])`, यानी skip करो या लो। End के पार वाला index 0 गिना जाता है।
3. **Base:** `dp[n] = 0`, क्योंकि कोई question बचा नहीं।
4. **Order:** `dp[i]` बड़े indexes पढ़ता है, इसलिए **right to left** चलो।
5. **Answer:** `dp[0]`।

```python
def mostPoints(questions):
    n = len(questions)
    dp = [0] * (n + 1)                          # dp[n] = 0
    for i in range(n - 1, -1, -1):
        points, skip = questions[i]
        take = points + dp[min(n, i + skip + 1)]
        dp[i] = max(dp[i + 1], take)            # skip it, or take it
    return dp[0]
```

Dry run: `questions = [[3,2],[4,3],[4,4],[2,5]]`।

```text
i   points  skip   skip it: dp[i+1]   take it: points + dp[...]   dp[i]
4   -       -      -                  -                           0
3   2       5      dp[4] = 0          2 + dp[4] = 2               2
2   4       4      dp[3] = 2          4 + dp[4] = 4               4
1   4       3      dp[2] = 4          4 + dp[4] = 4               4
0   3       2      dp[1] = 4          3 + dp[3] = 5               5
answer dp[0] = 5   (solve questions 0 and 3)
```

O(n) time, O(n) space। Jump की length बदलती रहती है, इसलिए इसे कुछ variables तक छोटा नहीं कर सकते।

## Pattern 3: unbounded choices (knapsack-ish)

आप ऐसे items से एक **target amount** बनाते हो जिन्हें जितनी बार चाहो reuse कर सकते हो। State amount है, और transition हर item को **आख़िरी** इस्तेमाल हुए item की तरह try करता है।

### Worked example 2: Combination Sum IV (LeetCode 377)

Distinct positive `nums` और एक `target` दिया है, `target` तक जोड़ने वाले **ordered** sequences गिनो (तो `1+2` और `2+1` अलग हैं)।

1. **State:** `dp[t]` = `t` तक जोड़ने वाले ordered sequences की गिनती।
2. **Transition:** आख़िरी number `nums` में से कोई `x` है, और उससे पहले `t − x` तक जोड़ने वाला कोई भी sequence है। तो `dp[t] = sum(dp[t − x] for x in nums if x <= t)`।
3. **Base:** `dp[0] = 1`, यानी empty sequence। (यह 1 है, 0 नहीं, क्योंकि ठीक `t` पर खत्म होने वाला sequence इसी पर बनता है।)
4. **Order:** छोटे `t` से बड़े तक।
5. **Answer:** `dp[target]`।

```python
def combinationSum4(nums, target):
    dp = [1] + [0] * target                     # one way to make 0: choose nothing
    for t in range(1, target + 1):
        for x in nums:
            if x <= t:
                dp[t] += dp[t - x]              # x is the last number
    return dp[target]
```

Dry run: `nums = [1, 2, 3]`, `target = 4`।

```text
t   dp[t-1]  dp[t-2]  dp[t-3]   dp[t]
0   -        -        -         1
1   1        -        -         1
2   1        1        -         2
3   2        1        1         4
4   4        2        1         7
```

O(target × len(nums)) time, O(target) space।

:::note[Shape वही, सवाल अलग]
- Sequences की गिनती की जगह **सबसे कम** items चाहिए? States वही हैं और "आख़िरी item" वाला idea भी वही, बस combine करने का तरीका अलग है और "impossible" के लिए value अलग। Coin Change में figure out करो कि कौन सी।
- **Combinations** चाहिए (जहाँ `1+2` और `2+1` बराबर हैं)? Loops swap कर दो: items बाहर और amounts अंदर। तब हर item एक बार, एक fixed order में consider होता है।
:::

## Pattern 4: string partition

String को ऐसे टुकड़ों में बाँटो जहाँ हर टुकड़ा valid हो (dictionary word, palindrome, valid code)। State **string में एक position** है। Transition वहाँ से शुरू होने वाला हर possible **अगला टुकड़ा** try करता है।

### Worked example 3: Extra Characters in a String (LeetCode 2707)

`s` को non-overlapping dictionary words में तोड़ो। जो characters किसी word से cover नहीं होते, वे "extra" हैं। Extra characters minimise करो।

1. **State:** `dp[i]` = suffix `s[i:]` में minimum extra characters।
2. **Transition:** या तो `s[i]` extra है (`1 + dp[i + 1]`), या कोई dictionary word `s[i:j]` यहाँ से शुरू होता है (`dp[j]`)। सारे options का min लो।
3. **Base:** `dp[n] = 0`, यानी empty suffix।
4. **Order:** right to left।
5. **Answer:** `dp[0]`।

```python
def minExtraChar(s, dictionary):
    words = set(dictionary)
    n = len(s)
    dp = [0] * (n + 1)                          # dp[n] = 0
    for i in range(n - 1, -1, -1):
        dp[i] = 1 + dp[i + 1]                   # s[i] is an extra character
        for j in range(i + 1, n + 1):
            if s[i:j] in words:
                dp[i] = min(dp[i], dp[j])       # s[i:j] is a word: jump past it
    return dp[0]
```

Dry run: `s = "leetscode"`, `dictionary = ["leet", "code", "leetcode"]`।

```text
i  char  1 + dp[i+1]   word starting at i        dp[i]
9  -     -             -                         0
8  e     1             -                         1
7  d     2             -                         2
6  o     3             -                         3
5  c     4             "code" -> dp[9] = 0       0
4  s     1             -                         1
3  t     2             -                         2
2  e     3             -                         3
1  e     4             -                         4
0  l     5             "leet" -> dp[4] = 1       1
answer dp[0] = 1  ("leet" + extra "s" + "code")
```

Worst case में O(n³) time (O(n²) start/end pairs, हर slice की cost O(n)), O(n) space। n ≤ 50 के लिए यह ठीक है। [Trie](pattern:tries) slicing की cost हटा देता है।

## Pattern 5: LIS-style, O(n²)

`dp[i]` = ऐसे sequence का best answer जो **element `i` पर खत्म होता है**। इसे compute करने के लिए **हर** उस पिछले `j` को देखो जो `i` से पहले आ सकता है। Final answer `max(dp)` है, क्योंकि best sequence कहीं भी खत्म हो सकता है।

### Worked example 4: Largest Divisible Subset (LeetCode 368)

सबसे बड़ा subset return करो जिसमें हर pair के लिए एक, दूसरे को divide करता हो।

**Sort** करने के बाद divisibility chain बनाती है: अगर `a | b` और `b | c`, तो `a | c`। तो valid subset एक chain है जिसमें हर element अगले को divide करता है, और आपको सिर्फ़ chain का **आख़िरी** element check करना है।

1. **State:** `dp[i]` = `nums[i]` पर खत्म होने वाली सबसे लंबी chain की length।
2. **Transition:** `dp[i] = 1 + max(dp[j])`, उन `j < i` पर जिनके लिए `nums[i] % nums[j] == 0` (या 1, अगर ऐसा कोई j नहीं)।
3. **Base:** हर `dp[i]` 1 से शुरू होता है, यानी element अकेला।
4. **Order:** left to right।
5. **Answer:** `max(dp)`। Problem subset खुद माँगता है, इसलिए `parent[i]` भी store करो और पीछे की तरफ़ चलो।

```python
def largestDivisibleSubset(nums):
    nums.sort()
    n = len(nums)
    dp = [1] * n                     # dp[i] = longest chain ending at nums[i]
    parent = [-1] * n                # previous index in that chain
    for i in range(n):
        for j in range(i):
            if nums[i] % nums[j] == 0 and dp[j] + 1 > dp[i]:
                dp[i] = dp[j] + 1
                parent[i] = j
    i = max(range(n), key=lambda k: dp[k])    # where the best chain ends
    out = []
    while i != -1:
        out.append(nums[i])
        i = parent[i]
    return out[::-1]
```

Dry run: `nums = [3, 4, 16, 8]`, sort करके `[3, 4, 8, 16]`।

```text
i  nums[i]  divisible by earlier          dp[i]  parent
0  3        -                             1      -1
1  4        3? no                         1      -1
2  8        3? no   4? yes (dp 1)         2      1
3  16       3? no   4? yes  8? yes (dp 2) 3      2
best ends at i=3 -> 16 -> 8 -> 4 -> answer [4, 8, 16]
```

O(n²) time, O(n) space। `parent` से reconstruct करना एक standard trick है, जब भी problem "कितने?" की जगह "कौन से?" पूछे।

## Complexity एक नज़र में

| Pattern | States | हर state पर काम | Time | Space (optimised) |
|---|---|---|---|---|
| Fibonacci-like | n | O(1) | O(n) | O(1) |
| Take or skip | n | O(1) | O(n) | O(n), या fixed jumps के साथ O(1) |
| Unbounded (amount) | target | O(items) | O(target · items) | O(target) |
| String partition | n | O(n) टुकड़े | O(n²) से O(n³) | O(n) |
| LIS-style | n | O(n) look-back | O(n²) | O(n) |

General rule: **time = states की गिनती × हर state पर काम।** Interviews में यह sentence बोलो।

## Common bugs

:::warning[DP के जाल]
- **गलत base case:** counting problems में आमतौर पर `dp[0] = 1` चाहिए (कुछ न करने का एक तरीका)। Min problems में "impossible" के लिए infinity चाहिए, 0 नहीं।
- **Table size में off-by-one:** अगर answer `dp[n]` है, तो list में `n + 1` slots चाहिए।
- **गलत iteration order:** left to right loop करते हुए `dp[i + 1]` पढ़ना एक ऐसी value पढ़ता है जो अभी compute ही नहीं हुई (वह अब भी 0 है)।
- **List argument के साथ `@cache`** `TypeError: unhashable type: 'list'` देता है। Indexes pass करो, या tuple में convert करो।
- **LeetCode पर module-level `@cache`** पिछले test case के results रख लेता है। उसे method के अंदर define करो।
- **Memoisation के साथ गहरी recursion** (n लगभग 10⁴ या ज़्यादा) Python की recursion limit से टकरा सकती है। Bottom-up table पर switch करो।
- **बहुत जल्दी space-optimise करना** और यह भूल जाना कि कौन सा variable क्या है। पहले table सही करो।
:::

## Interview में कैसे बोलें

:::interview[DP solution को narrate करना]
"Brute force हर index पर दोनों choices try करता है, जो exponential है, लेकिन same suffix कई बार solve होता है, इसलिए यह DP है। मेरा state dp[i] है, यानी i से शुरू होने वाले suffix का best answer। Index i पर मैं या तो skip करता हूँ, जिससे dp[i + 1] मिलता है, या उसे लेता हूँ, जिससे points plus जहाँ मैं अगली बार land करूँ वहाँ का dp मिलता है, और मैं max लेता हूँ। Base case dp[n] = 0 है, यानी empty suffix। dp[i] बड़े indexes पर depend करता है, इसलिए मैं table right से left भरूँगा और dp[0] return करूँगा। n states हैं और हर एक पर O(1) काम, तो यह O(n) time और O(n) space है। अगर dependencies सिर्फ़ अगले एक या दो states पर होतीं, तो मैं इसे कुछ variables से O(1) space तक घटा सकता था।"
:::

## आपके plan के problems

- [Climbing Stairs](problem:climbing-stairs): Fibonacci-like। Step i तक पहुँचने के कितने तरीके हैं?
- [Min Cost Climbing Stairs](problem:min-cost-climbing-stairs): min के साथ Fibonacci-like। ध्यान रखो कि "top" कहाँ है।
- [House Robber](problem:house-robber): adjacent houses के साथ take or skip।
- [House Robber II](problem:house-robber-ii): circle पर take or skip। इसे उस straight-line version तक कैसे घटाओगे जो आप पहले solve कर चुके हो?
- [Coin Change](problem:coin-change): unbounded shape, लेकिन minimise करते हुए। जिन amounts तक पहुँचा नहीं जा सकता, उन्हें संभालो।
- [Decode Ways](problem:decode-ways): string partition जहाँ हर टुकड़ा 1 या 2 characters का है। `'0'` ही जाल है।
- [Word Break](problem:word-break): yes या no answer वाला string partition। क्या `s[i:]` split हो सकता है?
- [Longest Increasing Subsequence](problem:longest-increasing-subsequence): LIS-style O(n²)। एक O(n log n) follow-up भी है।
- Stretch: [Palindromic Substrings](problem:palindromic-substrings) और [Longest Palindromic Substring](problem:longest-palindromic-substring): हर centre के आसपास expand करो (DP के करीब)।
- Stretch: [Maximum Product Subarray](problem:maximum-product-subarray): Kadane-style, यहाँ खत्म होने वाले max और min दोनों साथ रखते हुए।
- Stretch: [Partition Equal Subset Sum](problem:partition-equal-subset-sum): 0/1 knapsack। हर number एक बार इस्तेमाल करते हुए track करो कि कौन से sums reachable हैं।

## खुद को जाँचें

:::question[कौन सी दो properties का मतलब है कि problem DP से solve हो सकता है?]
Overlapping subproblems: brute-force recursion एक ही subproblem को कई बार solve करता है। Optimal substructure: answer छोटे subproblems के answers से बनाया जा सकता है। Memoisation पहली property का फ़ायदा उठाता है, और transition दूसरी को express करता है।
:::

:::question[DP recipe के पाँच steps क्या हैं?]
State (`dp[i]` का मतलब, शब्दों में), transition (`dp[i]` छोटे states से कैसे बनता है), base cases, computation का order (ताकि dependencies ready हों), और कौन सा state final answer रखता है।
:::

:::question[Memoisation और tabulation में क्या फ़र्क है?]
Memoisation top-down है: recursion रखो और results cache करो (जैसे `@cache` से), सिर्फ़ वही states compute करते हुए जो सच में reach होते हैं। Tabulation bottom-up है: loops से base cases से शुरू करके dependency order में table भरो, जिससे recursion limits से बचते हैं और space optimisation आसान होता है। दोनों का Big-O आमतौर पर एक ही होता है।
:::

:::question[1-D DP table को O(1) space तक कब घटा सकते हैं?]
जब `dp[i]` सिर्फ़ आसपास के states की एक fixed गिनती पर depend करता हो, जैसे `dp[i−1]` और `dp[i−2]`। सिर्फ़ वही values variables में रखो और उन्हें आगे slide करते जाओ। अगर dependency variable distance पर jump करती है (जैसे `dp[i + brainpower + 1]`), तो पूरी table चाहिए।
:::

:::question[DP solution की time complexity का अंदाज़ा कैसे लगाते हैं?]
States की गिनती × हर state पर काम। जैसे, target तक के हर amount के लिए `dp[t]`, हर item try करते हुए, O(target × items) है। LIS-style DP में n states हैं, और हर एक पीछे के n तक elements देखता है, तो यह O(n²) है।
:::

:::question["Count the ways" problems में base case dp[0] = 1 क्यों होता है?]
कुछ भी न बनाने का ठीक एक तरीका है: कुछ न चुनना। t तक पहुँचने का हर complete तरीका किसी छोटे amount तक पहुँचने के तरीके में एक आख़िरी item जोड़कर खत्म होता है। जब वह छोटा amount 0 हो, तो empty choice को 1 गिनना ज़रूरी है, वरना कभी कुछ गिना ही नहीं जाएगा।
:::

:::question[LeetCode पर @cache के साथ Python के कौन से pitfalls आते हैं?]
Arguments hashable होने चाहिए, इसलिए lists `TypeError` देती हैं (indexes या tuples इस्तेमाल करो)। Module level पर define किया cache test cases के बीच बना रहता है, इसलिए cached function को method के अंदर define करो। गहरी recursion recursion limit से टकरा सकती है, इसलिए बड़े n के लिए tabulation पर switch करो।
:::

:::question[LIS-style DP में answer dp[n−1] की जगह max(dp) क्यों है?]
`dp[i]` की definition है ठीक index i पर खत्म होने वाला best sequence, और overall best sequence किसी भी index पर खत्म हो सकता है, ज़रूरी नहीं कि आख़िरी पर।
:::
