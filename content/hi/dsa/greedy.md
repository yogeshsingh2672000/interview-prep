---
title: Greedy
summary: पहचानें कि locally best choice कब safe है, उसे exchange argument से justify करें, running-best (Kadane-style) और furthest-reach scans इस्तेमाल करें, और पकड़ें कि greedy कब fail होता है और DP चाहिए।
week: 14
order: 14
minutes: 20
tags: [dsa, greedy, kadane, sorting, python]
source_hash: b4733db93d09
---

Greedy algorithm वह choice करता है जो **अभी इस वक़्त** सबसे अच्छी लगती है, और फिर कभी पीछे जाकर उस पर दोबारा विचार नहीं करता। जब यह काम करता है, तो आमतौर पर सबसे simple और सबसे fast solution होता है: एक sort और एक pass, O(n log n) या O(n)।

मुश्किल हिस्सा code नहीं है। मुश्किल है **यह जानना कि greedy choice safe है**। यह lesson आपको खुद को (और interviewer को) convince करने का तरीका देता है, common greedy shapes देता है, और वे warning signs बताता है जिनका मतलब है कि आपको उसकी जगह [dynamic programming](pattern:dp-1d) चाहिए।

## इसे कैसे पहचानें

- ऐसी choices पर **optimisation** वाला सवाल (min या max) जिन्हें **naturally order** किया जा सके: deadline, end time, size, cost या ratio के हिसाब से।
- एक natural "सबसे अच्छा अगला step": सबसे छोटी चीज़ जो fit हो, सबसे पहले खत्म होने वाली चीज़, जहाँ तक सबसे दूर पहुँच सकते हो।
- बड़े constraints (n 10⁵ या उससे ज़्यादा) जहाँ O(n²) DP बहुत धीमा होगा, जो hint है कि कोई linear या n log n idea मौजूद है।
- हर decision बाद के लिए बचे options को किसी complicated तरीके से **नहीं बदलता**।

Greedy ideas सोचना आसान है और गलत होना भी आसान है, इसलिए code करने से पहले हमेशा एक छोटे counter-example से **अपने greedy को तोड़ने** की कोशिश करो।

## Greedy choice safe क्यों हो सकती है: exchange argument

Standard intuition यह है। कोई भी optimal solution लो। अगर वह पहले step पर आपकी greedy choice से अलग है, तो greedy choice को उसकी जगह **swap** कर दो। अगर result अब भी valid है और बुरा नहीं हुआ, तो कोई न कोई optimal solution greedy choice से शुरू होता है। यही argument step by step दोहराओ, और greedy optimal साबित हो जाता है।

### Example: Assign Cookies (LeetCode 455)

हर child `i` का एक greed factor `g[i]` है, और वह size `>= g[i]` वाली किसी भी cookie से खुश है। हर child को ज़्यादा से ज़्यादा एक cookie मिलती है। खुश children की गिनती maximise करो।

**Greedy:** दोनों lists sort करो। सबसे कम greedy child को पहले serve करो, **सबसे छोटी cookie से जो उसे satisfy करे**।

```python
def findContentChildren(g, s):
    g.sort()
    s.sort()
    child = 0
    for cookie in s:                          # smallest cookies first
        if child < len(g) and cookie >= g[child]:
            child += 1                        # this cookie satisfies the next child
    return child
```

**Exchange argument:** मान लो कोई optimal answer सबसे कम greedy child को ज़रूरत से बड़ी cookie देता है। उसे सबसे छोटी काफ़ी cookie से swap कर दो। वह child अब भी खुश है, और बड़ी cookie अब किसी ज़्यादा greedy child के लिए free है। Result कभी बुरा नहीं होता, इसलिए greedy choice safe है।

Sorts के लिए O(n log n + m log m), फिर एक pass।

::video{id="bC7o8P_Ste4" title="Greedy Algorithms Tutorial – Solve Coding Challenges — freeCodeCamp.org"}

यह course लगभग दस InterviewBit greedy problems पर काम करता है और बार-बार पूछता है "यहाँ greedy choice safe क्यों है?"। एक ही बार में पूरा देखने की जगह कुछ हिस्से देखो। इसका "Disjoint Intervals" problem [Non-overlapping Intervals](problem:non-overlapping-intervals) के काफ़ी करीब है, इसलिए वह हिस्सा तब तक बचाकर रखो जब तक आप उसे attempt न कर लो।

## Shape 1: running best साथ लेकर चलो (Kadane वाला idea)

कई array problems सबसे अच्छा **contiguous** हिस्सा, या सबसे अच्छा pair `i < j` पूछते हैं। Brute force हर pair try करता है: O(n²)। Greedy insight यह है कि बाएँ से दाएँ scan करो और **एक ऐसा number साथ रखो जो अतीत के best को summarise करे**, ताकि हर नए element पर सिर्फ़ O(1) काम लगे।

**Kadane's algorithm** इसका मशहूर example है, maximum-sum contiguous subarray के लिए। हर index पर इसका decision यह है:

> **यहाँ** खत्म होने वाला best subarray, पिछले index पर खत्म होने वाले को आगे बढ़ाए, या यहीं से **restart** करे?

अगर आपके पीछे वाले subarray का running sum negative है, तो वह आगे जो भी बनाओगे उसे सिर्फ़ नीचे खींचेगा, इसलिए उसे छोड़कर restart करो। वरना extend करो। किसी भी index पर देखी गई best value track करो। यह एक pass है, O(n) time और O(1) space। इसे आप अपने plan में खुद लिखोगे, इसलिए यहाँ इसी "अतीत का best साथ रखो" shape वाले दो *दूसरे* problems हैं।

:::note[Kadane आगे कहाँ जाता है]
- **Circular arrays** (Maximum Sum Circular Subarray, LeetCode 918): सबसे अच्छा wrap-around subarray `total − (minimum subarray)` के बराबर है। वही idea दो बार चलाओ (एक बार max के लिए, एक बार min के लिए) और all-negative case संभालो।
- **Products** (Maximum Product Subarray, आपके plan का एक stretch problem): negative number सबसे बड़े product को सबसे छोटा बना देता है, इसलिए यहाँ खत्म होने वाले max और min **दोनों** साथ रखो।
:::

### Worked example 1: Best Sightseeing Pair (LeetCode 1014)

Spots `i < j` का score `values[i] + values[j] + i − j` है। Maximum score return करो।

सारे pairs पर brute force O(n²) है। Formula को index के हिसाब से regroup करो:

`score = (values[i] + i) + (values[j] − j)`

किसी fixed `j` के लिए सबसे अच्छा partner बस **अब तक देखा गया सबसे बड़ा `values[i] + i`** है। वही एक number साथ रखो।

```python
def maxScoreSightseeingPair(values):
    best_left = values[0] + 0                 # best values[i] + i for i < j
    best = float("-inf")
    for j in range(1, len(values)):
        best = max(best, best_left + values[j] - j)   # pair j with the best i so far
        best_left = max(best_left, values[j] + j)     # j may be a future i
    return best
```

Dry run: `values = [8, 1, 5, 2, 6]`।

```text
j   values[j]-j   best_left   score   best   new best_left (values[j]+j)
1   0             8           8       8      max(8, 2) = 8
2   3             8           11      11     max(8, 7) = 8
3   -1            8           7       11     max(8, 5) = 8
4   2             8           10      11     max(8, 10) = 10
answer 11 (i = 0, j = 2: 8 + 5 + 0 - 2)
```

Loop के अंदर order पर ध्यान दो: `best_left` को `j` से update करने से **पहले** इस्तेमाल करो, क्योंकि `i` को `j` से strictly छोटा होना चाहिए।

### Worked example 2: Gas Station (LeetCode 134)

Stations एक circle पर हैं। Station `i` पर `gas[i]` fuel मिलता है, और station `i + 1` तक drive करने की cost `cost[i]` है। खाली tank से शुरू करके, वह station return करो जहाँ से शुरू करके loop पूरा हो सके, या −1। अगर answer है तो unique है।

दो greedy facts:

1. अगर total gas < total cost, तो impossible है। अगर total gas ≥ total cost, तो एक valid start मौजूद है।
2. अगर आप `s` से शुरू करते हो और `i + 1` तक पहुँचने की कोशिश में पहली बार tank खाली होता है, तो **`s` और `i` के बीच का कोई station भी काम नहीं करेगा**। आप उनमें से हर एक पर कम से कम 0 वाले tank के साथ पहुँचे थे, और वहाँ से fresh शुरू करने पर 0 मिलता है, जो बेहतर नहीं है। इसलिए start को सीधे `i + 1` पर ले जाओ।

दूसरा fact वही "running total negative हो तो restart करो" वाला move है जो Kadane में है।

```python
def canCompleteCircuit(gas, cost):
    if sum(gas) < sum(cost):
        return -1                             # not enough fuel overall
    tank, start = 0, 0
    for i in range(len(gas)):
        tank += gas[i] - cost[i]
        if tank < 0:                          # can't reach i + 1 from start...
            start, tank = i + 1, 0            # ...nor from anything in between
    return start
```

Dry run: `gas = [1,2,3,4,5]`, `cost = [3,4,5,1,2]` (totals 15 और 15, तो start मौजूद है)।

```text
i   gas-cost   tank   action
0   -2         -2     dry -> start = 1, tank = 0
1   -2         -2     dry -> start = 2, tank = 0
2   -2         -2     dry -> start = 3, tank = 0
3   +3          3
4   +3          6
answer: start = 3
```

O(n) time, O(1) space।

## Shape 2: furthest reach

कुछ problems **cover** करने या **पहुँचने** के बारे में होते हैं: array पर jump करना, clips से एक time range cover करना, taps से garden को पानी देना। Greedy idea यह है कि **अब तक जहाँ तक सबसे दूर पहुँच सकते हो** उसे track करो, और नया step तभी लो जब मजबूरी हो।

BFS की तरह "layers" में सोचो। `k` steps में पहुँचने लायक सब कुछ एक range `[.., cur_end]` बनाता है। उस range को scan करते समय याद रखो कि उसमें से **कोई भी** point सबसे दूर कहाँ तक पहुँच सकता है (`next_end`)। जब आप `cur_end` पर पहुँचो, तो एक और step लेना ही पड़ेगा, और सबसे अच्छा step `next_end` तक जाता है। अगर `next_end` आपकी current जगह से आगे नहीं बढ़ा, तो आप फँस गए हो।

### Worked example 3: Video Stitching (LeetCode 1024)

आपके पास video `clips` `[start, end]` हैं और `[0, time]` cover करना है। Clips overlap कर सकते हैं और काटे जा सकते हैं। Clips की minimum गिनती return करो, या −1।

```python
def videoStitching(clips, time):
    reach = [0] * (time + 1)                  # reach[s] = furthest end of a clip starting at s
    for start, end in clips:
        if start <= time:
            reach[start] = max(reach[start], end)

    count = cur_end = next_end = 0
    for t in range(time):                     # we must cover every [t, t + 1]
        next_end = max(next_end, reach[t])    # best reach from anything started by t
        if t == cur_end:                      # current clips end here: forced to add one
            if next_end <= t:
                return -1                     # nothing gets past t: a gap
            count += 1
            cur_end = next_end
    return count
```

Dry run: `clips = [[0,2],[4,6],[8,10],[1,9],[1,5],[5,9]]`, `time = 10`।

```text
reach: reach[0]=2, reach[1]=9, reach[4]=6, reach[5]=9, reach[8]=10

t    next_end   cur_end before   action
0    2          0                forced: take a clip -> count 1, cur_end 2
1    9          2
2    9          2                forced: count 2, cur_end 9
3-7  9          9
8    10         9
9    10         9                forced: count 3, cur_end 10
answer 3   ([0,2] + [1,9] + [8,10])
```

O(n + time) time। यही "layers of reach" वाला loop classic minimum-jumps problem भी solve करता है, जहाँ index `i` से reach `i + nums[i]` है।

## Greedy कब fail होता है, और तब क्या करें

**Arbitrary coins के साथ coin change।** Coins `[1, 3, 4]`, amount `6`:

```text
greedy (biggest coin first):  4 + 1 + 1  -> 3 coins
optimal:                      3 + 3      -> 2 coins
```

4 लेना locally सबसे अच्छा लगता है, लेकिन इससे 2 बचता है, जो सिर्फ़ खराब तरीके से बन सकता है। यह choice **बचे हुए हिस्से का shape बदल देती है**, ऐसे तरीके से जो greedy नहीं देख सकता। (1, 5, 10, 25 जैसे "अच्छे" coin systems के लिए greedy संयोग से काम करता है। यह उन खास coins की property है, algorithm की नहीं।)

दूसरे classic failures:

- **0/1 knapsack:** सबसे अच्छी value-per-weight वाला item पहले लेना किसी बेहतर combination को block कर सकता है। (**Fractional** knapsack के लिए, जहाँ item का हिस्सा भी ले सकते हो, greedy सही है।)
- **Interacting choices के साथ longest path या "best total":** एक element चुनने से बदल जाता है कि कौन से दूसरे allowed हैं।

**Rule of thumb:** अगर आप एक छोटा counter-example बना सकते हो, या best choice उन choices पर depend करती है जो अभी तक नहीं हुईं, तो [dynamic programming](pattern:dp-1d) पर switch करो, जो हर step पर हर option try करता है लेकिन overlapping subproblems को reuse करता है।

:::tip[एक quick sanity check]
एक छोटा सा brute force लिखो (हर option को recursively try करो) और कुछ छोटे random inputs पर उसे अपने greedy से compare करो। दो minute का यह काम ज़्यादातर गलत greedy ideas पकड़ लेता है। Interview में यही काम 2 या 3 tricky examples के साथ हाथ से करो।
:::

## Complexity

| Shape | Typical time | Space |
|---|---|---|
| Sort, फिर एक pass (cookies, intervals) | O(n log n) | O(1) से O(n) |
| Running best या Kadane-style scan | O(n) | O(1) |
| Furthest reach, layers | O(n) | O(1), या reach array के लिए O(range) |
| Heap के साथ greedy (scheduling) | O(n log n) | O(n) |

## Common bugs

:::warning[Greedy के जाल]
- **बिना test किए greedy पर भरोसा करना।** पहले छोटे counter-examples try करो, खासकर "सबसे बड़ा लो" वाले ideas के लिए।
- **Running best को इस्तेमाल करने से पहले ही update कर देना** (Best Sightseeing Pair), जिससे `i == j` चुपके से अंदर आ जाता है।
- Kadane-style problems में **all-negative case**। अगर answer non-empty होना ज़रूरी है, तो answer को 0 से नहीं, पहले element या `-inf` से initialise करो।
- Reach problems के **end पर off-by-one**: आप index `n − 1` cover कर रहे हो या point `time`? क्या ठीक end पर land करना काफ़ी है?
- **गलत key से sort करना:** start बनाम end time, या ascending बनाम descending।
:::

## Interview में कैसे बोलें

:::interview[Greedy solution को narrate करना]
"Brute force हर combination try करेगा, लेकिन मुझे लगता है यहाँ एक greedy choice safe है: हमेशा वह option लो जो सबसे पहले खत्म होता है। इसे justify करने के लिए: अगर किसी optimal answer ने पहली choice अलग की होती, तो मैं उसकी जगह अपनी वाली swap कर सकता था बिना आगे कुछ तोड़े, क्योंकि मेरी वाली कम से कम उतनी ही जगह छोड़ती है। तो कोई न कोई optimal answer हर step पर greedy से मेल खाता है। पहले एक छोटे tricky case से sanity-check कर लेता हूँ। वह काम करता है, तो algorithm एक sort plus एक pass है: O(n log n) time और O(1) extra space। अगर मुझे counter-example मिलता, तो मैं DP पर जाता।"
:::

## आपके plan के problems

- [Maximum Subarray](problem:maximum-subarray): Kadane, हर index पर extend और restart में से चुनते हुए।
- [Jump Game](problem:jump-game): furthest reach। अब तक पहुँचने लायक सबसे दूर का index track करो; आप ठीक-ठीक कब फँसते हो?
- Related: [Non-overlapping Intervals](problem:non-overlapping-intervals) end time के हिसाब से greedy है ([intervals](pattern:intervals) देखें), और [Best Time to Buy and Sell Stock](problem:best-time-to-buy-and-sell-stock) (week 4) भेस बदला हुआ running-best scan है।
- Stretch: [Maximum Product Subarray](problem:maximum-product-subarray) Kadane है जो max और min दोनों साथ रखता है।

## खुद को जाँचें

:::question[Exchange argument क्या है?]
यह दिखाने का तरीका कि greedy choice safe है। कोई भी optimal solution लो जो greedy की पहली choice से अलग है, उसमें greedy की choice swap करो, और दिखाओ कि result अब भी valid है और बुरा नहीं हुआ। तब कोई न कोई optimal solution greedy choice करता है, और यही argument दोहराने से साबित होता है कि greedy पूरी तरह optimal है।
:::

:::question[Kadane's algorithm का core decision बिना code के बताओ।]
बाएँ से दाएँ scan करो, और current index पर खत्म होने वाले subarray का best sum रखो। हर element पर या तो पिछले subarray को extend करो या इस element से restart करो; restart तब करो जब पिछला running sum negative हो, क्योंकि वह total को सिर्फ़ कम करेगा। किसी भी index पर देखा गया maximum track करो। यह O(n) time और O(1) space है।
:::

:::question[Gas Station में fail हुए start और failure point के बीच के हर station को skip क्यों कर सकते हैं?]
पहले वाले start से शुरू करके आप उनमें से हर station पर कम से कम 0 वाले tank के साथ पहुँचे थे। उनमें से किसी पर fresh शुरू करने पर tank ठीक 0 होता है, जो बेहतर नहीं है, इसलिए आपका tank उसी जगह खाली होगा। अगला candidate start failure के ठीक बाद वाला station है।
:::

:::question[Furthest-reach greedy steps की minimum गिनती कैसे निकालता है?]
हर step को एक layer मानो। Current layer के end तक की positions scan करते समय उनमें से किसी से भी पहुँचने लायक सबसे दूर का point track करो। जब current end पर पहुँचो, तो एक और step लेना ही पड़ेगा, इसलिए count बढ़ाओ और end को उस सबसे दूर वाले point पर ले जाओ। अगर सबसे दूर वाला point आगे नहीं बढ़ा, तो target तक नहीं पहुँचा जा सकता।
:::

:::question[ऐसा counter-example दो जहाँ greedy coin change fail होता है।]
Coins [1, 3, 4] और amount 6। Greedy 4 लेता है, फिर 1 और 1, कुल 3 coins। Optimal 3 + 3 है, यानी 2 coins। Locally best coin ऐसा remainder छोड़ता है जिसे बनाना महँगा है, इसलिए यहाँ DP चाहिए।
:::

:::question[कौन से signals greedy की जगह DP की तरफ़ इशारा करते हैं?]
आप जो भी greedy rule try करते हो, हर एक का छोटा counter-example मिल जाता है। अभी की best choice उन choices पर depend करती है जो अभी तक नहीं हुईं। Choices आपस में interact करती हैं (एक item लेने से दूसरे block हो जाते हैं)। या problem एक best ढूँढने की जगह सारे तरीके गिनने को कहता है।
:::
