---
title: Heap / Priority Queue
summary: समझें कि binary heap कैसे काम करता है, min-heaps, max-heaps और tuple priorities के लिए Python का heapq इस्तेमाल करें, और इसे top-K, K-way merge, running median और scheduling में लगाएँ।
week: 10
order: 9
minutes: 22
tags: [dsa, heap, priority-queue, heapq, top-k, python]
source_hash: fab96d7986b4
---

Heap एक सवाल का जवाब बहुत fast देता है: **"अभी इस वक़्त सबसे छोटी (या सबसे बड़ी) चीज़ कौन सी है?"** Peek करना O(1) है, और add या remove करना O(log n)। जब भी कोई problem बार-बार "अभी का best" पूछता रहे और items आते-जाते रहें, तो heap उठाइए।

:::tip[Spoiler से बचाव]
Pattern 1 का size-K template, Kth Largest Element in an Array और Kth Largest Element in a Stream दोनों का core है, और दोनों इसी हफ़्ते हैं। इसे पहले पढ़ लेना ठीक है (यही pattern है), लेकिन उस दिन code वापस देखकर नहीं, memory से लिखें।
:::

## इसे कैसे पहचानें

- **"k largest / k smallest / k closest / k most frequent / kth कुछ भी"**।
- **बार-बार सबसे बड़ा या सबसे छोटा निकालना**, उसे बदलना, और कुछ वापस डालना (stones smash करना, piles merge करना, अगला task चलाना)।
- **k sorted चीज़ों को merge करना:** lists, arrays, matrix की rows, streams।
- **"अगला available"** scheduling: rooms, CPUs, servers, time के हिसाब से ordered events।
- **Stream पर running statistic**, जैसे median।
- Weights वाले shortest paths ([Dijkstra](pattern:advanced-graphs)) और Prim का MST।

अगर order सिर्फ़ एक बार चाहिए और उसके बाद कुछ नहीं बदलता, तो `sorted()` ज़्यादा simple है। Heap तब फ़ायदेमंद है जब data **queries के बीच बदलता है**, या जब n में से सिर्फ़ top k चाहिए।

## Binary heap कैसे काम करता है

**Min-heap** एक complete binary tree है जिसमें हर parent ≤ उसके children। इसलिए minimum हमेशा root पर होता है। Siblings ordered **नहीं** होते, और heap sorted **नहीं** होता।

यह एक सादी list में store होता है, कोई node objects नहीं। Index `i` के लिए:

- children `2*i + 1` और `2*i + 2` पर हैं
- parent `(i - 1) // 2` पर है

List `[1, 3, 2, 7, 4, 5]` यह tree है:

```mermaid
flowchart TD
  A(("1 (i=0)")) --> B(("3 (i=1)"))
  A --> C(("2 (i=2)"))
  B --> D(("7 (i=3)"))
  B --> E(("4 (i=4)"))
  C --> F(("5 (i=5)"))
```

**Push = sift up।** End में append करो, फिर जब तक parent से छोटे हो, उससे swap करते रहो।

```text
push 0 into [1, 3, 2, 7, 4, 5]
append      [1, 3, 2, 7, 4, 5, 0]   0 at i=6, parent i=2 holds 2 -> swap
            [1, 3, 0, 7, 4, 5, 2]   0 at i=2, parent i=0 holds 1 -> swap
            [0, 3, 1, 7, 4, 5, 2]   0 at the root -> stop
```

**Pop = sift down।** Root निकालो, आख़िरी element को root पर ले आओ, फिर जब तक वह अपने **छोटे** child से बड़ा है, उससे swap करते रहो।

```text
pop from [1, 3, 2, 7, 4, 5]          returns 1
move last to root  [5, 3, 2, 7, 4]   children 3 and 2 -> smaller is 2 -> swap
                   [2, 3, 5, 7, 4]   5 at i=2 has no children -> stop
```

दोनों complete tree में एक root-to-leaf path पर चलते हैं, इसलिए दोनों **O(log n)** हैं। Code में:

```python
def sift_up(h, i):
    while i > 0:
        parent = (i - 1) // 2
        if h[i] >= h[parent]:
            break
        h[i], h[parent] = h[parent], h[i]
        i = parent

def sift_down(h, i):
    n = len(h)
    while True:
        smallest, l, r = i, 2 * i + 1, 2 * i + 2
        if l < n and h[l] < h[smallest]:
            smallest = l
        if r < n and h[r] < h[smallest]:
            smallest = r
        if smallest == i:
            break
        h[i], h[smallest] = h[smallest], h[i]
        i = smallest
```

Interview में आप इन्हें लगभग कभी नहीं लिखेंगे, क्योंकि `heapq` यह काम आपके लिए करता है। लेकिन इनसे costs समझ आती हैं और "heap कैसे काम करता है?" जैसे follow-ups का जवाब देने में मदद मिलती है।

**`heapify` O(n) क्यों है, O(n log n) नहीं:** यह आख़िरी parent से root तक उल्टा `sift_down` चलाता है। आधे nodes leaves हैं और हिलते ही नहीं, एक चौथाई ज़्यादा से ज़्यादा एक level हिलते हैं, और इसी तरह आगे। कुल काम जोड़ने पर O(n) आता है।

::video{id="HqPJF2L5h9U" title="Heap, Heap Sort, Heapify, Priority Queues — Abdul Bari"}

Abdul Bari **1-based** indexes के साथ **max-heap** इस्तेमाल करते हैं (children `2i` और `2i+1` पर)। Python की 0-based lists में यह `2i+1` और `2i+2` है। Idea वही है।

## Python के heapq की cheat sheet

`heapq` एक normal list को **min-heap** बना देता है। कोई heap class नहीं है; आप हर function को list pass करते हैं।

```python
import heapq

h = []
heapq.heappush(h, 5)
heapq.heappush(h, 1)
heapq.heappush(h, 3)
h[0]                      # 1, peek the min in O(1)
heapq.heappop(h)          # 1, remove the min in O(log n)

nums = [5, 1, 8, 3]
heapq.heapify(nums)       # in place, O(n)

heapq.heappushpop(h, 4)   # push then pop: one sift, faster than two calls
heapq.heapreplace(h, 4)   # pop then push (the heap must not be empty)
heapq.nlargest(3, nums)   # top 3, O(n log k); also nsmallest, both accept key=
```

**Max-heap: negate करो।** `-x` push करो और pop करते समय फिर से negate करो।

```python
max_h = []
for x in [5, 1, 8]:
    heapq.heappush(max_h, -x)
largest = -max_h[0]               # 8
largest = -heapq.heappop(max_h)   # 8, removed
```

**Priorities: tuples इस्तेमाल करो।** Tuples element by element compare होते हैं, इसलिए `(priority, item)` पहले priority के हिसाब से order होता है।

```python
heapq.heappush(h, (dist, point_id))        # smallest dist first
heapq.heappush(h, (-count, word))          # biggest count first, ties by word
heapq.heappush(h, (val, i, node))          # i breaks ties so nodes are never compared
```

वह आख़िरी line ज़रूरी है। अगर दो priorities बराबर हों, तो Python अगला element compare करता है। `ListNode` जैसे objects `<` support नहीं करते, इसलिए `TypeError` आता है। बीच में एक unique index इसे रोक देता है।

## Pattern 1: size K वाले heap से top K

**K largest** items रखने के लिए size K का **min-heap** इस्तेमाल करो। उसका root **आपके current top K में सबसे छोटा** है: यही gatekeeper है। हर नया item या तो gatekeeper को हरा देता है (उसे replace करो), या cut में नहीं आता।

```python
def k_largest(nums, k):
    heap = []
    for x in nums:
        heapq.heappush(heap, x)
        if len(heap) > k:
            heapq.heappop(heap)     # evict the smallest of the k + 1
    return heap                     # the k largest; heap[0] is the kth largest
```

- Time **O(n log k)**, space **O(k)**। जब k, n से बहुत छोटा हो, तो यह sorting से बेहतर है, और यह ऐसे stream पर भी काम करता है जो memory में नहीं आ सकता।
- **K smallest** के लिए उल्टा करो: size K का **max-heap** (negated values), ताकि gatekeeper आपके current K में सबसे बड़ा हो।

:::tip["गलत" heap क्यों?]
यह उल्टा लगता है: largest values के लिए min-heap। लेकिन यहाँ heap का काम यह बताना है कि **किसे बाहर फेंकना है**, और "K largest" के लिए वह आपके पास रखा सबसे छोटा वाला है।
:::

### Worked example 1: The K Weakest Rows in a Matrix (LeetCode 1337)

हर row में पहले soldiers (1s) हैं और फिर civilians (0s)। Row `i`, row `j` से weaker है अगर उसमें soldiers कम हैं, या बराबर हैं और `i < j`। k weakest rows के indices return करो, सबसे weak पहले।

"`(soldiers, index)` के हिसाब से K smallest" का मतलब है size k का max-heap। Tuple के **दोनों** हिस्सों को negate करो, ताकि सबसे strong row root पर बैठे और evict होने को तैयार रहे।

```python
def kWeakestRows(mat, k):
    heap = []                                   # max-heap via negation
    for i, row in enumerate(mat):
        soldiers = sum(row)
        heapq.heappush(heap, (-soldiers, -i))
        if len(heap) > k:
            heapq.heappop(heap)                 # drop the strongest
    res = []
    while heap:
        _, neg_i = heapq.heappop(heap)          # pops strongest first
        res.append(-neg_i)
    return res[::-1]                            # weakest first
```

हर row में soldiers `[2, 4, 1, 2, 5]` और `k = 3` के साथ dry run (`(soldiers, row)` के रूप में दिखाया गया):

```text
row  push    heap after push                  evicted (strongest)
0    (2,0)   (2,0)                            -
1    (4,1)   (2,0) (4,1)                      -
2    (1,2)   (2,0) (4,1) (1,2)                -
3    (2,3)   (2,0) (4,1) (1,2) (2,3)          (4,1)
4    (5,4)   (2,0) (1,2) (2,3) (5,4)          (5,4)
pop order: (2,3) (2,0) (1,2) -> rows [3, 0, 2] -> reversed [2, 0, 3]
```

Soldiers गिनने में O(m·n) और heap के लिए O(m log k)। (एक one-liner भी चलता है: `heapq.nsmallest(k, range(len(mat)), key=lambda i: (sum(mat[i]), i))`।)

## Pattern 2: K sorted streams को merge करना

आपके पास k sorted lists हैं। पूरे में अगला सबसे छोटा item **उनमें से किसी एक का head** ही होगा। तो min-heap में सिर्फ़ k heads रखो: सबसे छोटा pop करो, फिर उसी list का अगला item push करो।

```python
def merge_k_sorted(lists):
    heap = [(lst[0], i, 0) for i, lst in enumerate(lists) if lst]   # (value, list, index)
    heapq.heapify(heap)
    out = []
    while heap:
        val, i, j = heapq.heappop(heap)
        out.append(val)
        if j + 1 < len(lists[i]):
            heapq.heappush(heap, (lists[i][j + 1], i, j + 1))
    return out
```

कुल N items और size k का heap: **O(N log k)** time, O(k) extra space। (Standard library में `heapq.merge(*lists)` भी है, जो यही काम lazily करता है।)

### Worked example 2: Kth Smallest Element in a Sorted Matrix (LeetCode 378)

n × n matrix की हर row और हर column sorted है। kth smallest value ढूँढो।

हर row एक sorted stream है, तो यह K-way merge है जिसमें k items के बाद रुक जाना है। k − 1 बार pop करो; फिर heap का root ही जवाब है।

```python
def kthSmallest(matrix, k):
    n = len(matrix)
    heap = [(matrix[r][0], r, 0) for r in range(min(n, k))]   # head of each row
    heapq.heapify(heap)
    for _ in range(k - 1):
        val, r, c = heapq.heappop(heap)
        if c + 1 < n:
            heapq.heappush(heap, (matrix[r][c + 1], r, c + 1))
    return heap[0][0]
```

Dry run: `matrix = [[1,5,9],[10,11,13],[12,13,15]]`, `k = 8`।

```text
pop #  popped (r,c)   pushed next       heap values after
-      -              heads             1, 10, 12
1      1   (0,0)      5   (0,1)         5, 10, 12
2      5   (0,1)      9   (0,2)         9, 10, 12
3      9   (0,2)      - row 0 done      10, 12
4      10  (1,0)      11  (1,1)         11, 12
5      11  (1,1)      13  (1,2)         12, 13
6      12  (2,0)      13  (2,1)         13, 13
7      13  (1,2)      - row 1 done      13
answer: heap[0] -> 13
```

O(k log n) time, O(n) space। हम सिर्फ़ `min(n, k)` rows seed करते हैं: columns भी sorted हैं, इसलिए पहली k rows में पहले से ही k values हैं जो नीचे की किसी भी value जितनी या उससे छोटी हैं।

## Pattern 3: running median के लिए दो heaps (concept)

बढ़ते हुए stream का median पाने के लिए numbers को दो हिस्सों में बाँटो:

- `small`: एक **max-heap** (negated), जिसमें निचला आधा है
- `large`: एक **min-heap**, जिसमें ऊपरी आधा है

हर insert के बाद दो invariants बनाए रखो:

1. `small` का हर number ≤ `large` का हर number।
2. Sizes में ज़्यादा से ज़्यादा 1 का फ़र्क।

तब median बड़े heap का top है, या sizes बराबर हों तो दोनों tops का average। हर insert O(log n) है और हर median query O(1)।

```text
after adding   small (lower half)   large (upper half)   median
5              5                    -                    5
2              2                    5                    3.5
8              2, 5                 8                    5
1              1, 2                 5, 8                 3.5
```

जब नया number आए, उसे सही side पर रखो, फिर अगर sizes का फ़र्क बढ़ जाए तो एक top को दूसरी तरफ़ shift करो। यह rebalancing step खुद figure out करना ही आपके plan की main exercise है।

## Pattern 4: heap से scheduling

कई simulation problems का shape एक जैसा होता है: **time के हिसाब से sorted events**, और **जो अभी ready है उसका एक heap**, problem की priority के हिसाब से ordered।

Example, Single-Threaded CPU (LeetCode 1834): tasks `enqueue_time` पर आते हैं और उनका एक `processing_time` होता है। जब CPU free होता है, तो वह available tasks में से **सबसे कम processing time** वाला चलाता है, और tie होने पर छोटे index वाला। Order return करो।

```python
def getOrder(tasks):
    order = sorted(range(len(tasks)), key=lambda i: tasks[i][0])   # by arrival
    available, res = [], []
    time, i = 0, 0
    while len(res) < len(tasks):
        if not available and time < tasks[order[i]][0]:
            time = tasks[order[i]][0]                 # CPU idle: jump to the next arrival
        while i < len(order) and tasks[order[i]][0] <= time:
            idx = order[i]
            heapq.heappush(available, (tasks[idx][1], idx))   # (processing time, index)
            i += 1
        proc, idx = heapq.heappop(available)          # best ready task
        time += proc
        res.append(idx)
    return res
```

`[[1,2],[2,4],[3,2],[4,1]]` से `[0, 2, 3, 1]` मिलता है। Sorting O(n log n) है और हर task एक बार push और एक बार pop होता है, इसलिए कुल O(n log n)।

## Complexity table

| Operation | कैसे | Time |
|---|---|---|
| Min peek करना | `h[0]` | O(1) |
| Push | `heappush` | O(log n) |
| Min pop करना | `heappop` | O(log n) |
| Push और pop एक साथ | `heappushpop` / `heapreplace` | O(log n) |
| List से build करना | `heapify` | O(n) |
| n में से top K | size-K heap | O(n log k) |
| k sorted lists merge, N items | heads का heap | O(N log k) |
| कोई भी arbitrary item ढूँढना या हटाना | scan | O(n), क्योंकि heaps searchable नहीं होते |

## Common bugs

:::warning[Heap के जाल]
- **`h[-1]` को max समझना।** सिर्फ़ `h[0]` का कोई मतलब है। बाकी सिर्फ़ आंशिक रूप से ordered है।
- **Max-heap से pop करते समय वापस negate करना भूल जाना**, या दो बार negate कर देना।
- **Tuples में uncomparable items:** `(dist, node)` tie होने पर crash करता है जब `node` एक `ListNode` हो। एक unique tiebreaker जोड़ो: `(dist, i, node)`।
- **ऐसी list पर `heappush` जो कभी heapify नहीं हुई।** Heap property hold नहीं करती, इसलिए `h[0]` min नहीं है। पहले `heapify` call करो।
- **Top-K के लिए गलत heap:** K largest के लिए size K का min-heap चाहिए, और K smallest के लिए size K का max-heap।
- **Empty heap से pop करना** `IndexError` देता है। पहले `if heap:` check करो।
:::

## Interview में कैसे बोलें

:::interview[Heap solution को narrate करना]
"सब कुछ sort करना O(n log n) होगा, लेकिन मुझे सिर्फ़ top k चाहिए, इसलिए मैं size k का min-heap रखूँगा। Root अब तक देखे गए k best में सबसे छोटा है, इसलिए जब कुछ बेहतर आए तो उसी को evict करना है। हर push और pop O(log k) है, तो कुल O(n log k) होता है O(k) extra space के साथ, और यह तब भी काम करता है जब input एक stream हो। Python का heapq min-heap है, तो उल्टे order के लिए मैं values negate करूँगा। मैं (priority, index) के tuples store करूँगा ताकि ties में payload objects कभी compare न हों।"
:::

## आपके plan के problems

- [Kth Largest Element in a Stream](problem:kth-largest-element-in-a-stream): size-K min-heap जो calls के बीच बना रहता है।
- [Last Stone Weight](problem:last-stone-weight): negation से max-heap; बार-बार दो सबसे बड़े निकालो।
- [K Closest Points to Origin](problem:k-closest-points-to-origin): distance के हिसाब से top-K। K *smallest*, तो gatekeeper कौन सा heap है?
- [Kth Largest Element in an Array](problem:kth-largest-element-in-an-array): size-K min-heap pattern। Quickselect bonus follow-up है।
- [Task Scheduler](problem:task-scheduler): बची हुई counts के max-heap के साथ greedy scheduling। सोचो कि cool down के दौरान task के साथ क्या होता है।
- [Find Median from Data Stream](problem:find-median-from-data-stream): दो heaps, जैसे Pattern 3 में।
- Stretch: [Merge K Sorted Lists](problem:merge-k-sorted-lists): linked lists पर K-way merge। Tiebreaker की ज़रूरत पड़ेगी।
- दोबारा देखें: [Top K Frequent Elements](problem:top-k-frequent-elements) (week 1): पहले count करो, फिर size-K heap (या bucket sort)।

## खुद को जाँचें

:::question[Array-backed binary heap में index i के children और parent कहाँ होते हैं?]
0-based indexes के साथ children `2*i + 1` और `2*i + 2` पर होते हैं, और parent `(i - 1) // 2` पर। इसीलिए heap को node objects या pointers की ज़रूरत नहीं पड़ती।
:::

:::question[Push या pop O(log n) क्यों है, लेकिन heapify O(n)?]
Push और pop एक element को एक ही root-to-leaf path पर move करते हैं, और complete tree की height log n होती है। Heapify आख़िरी parent से root तक sift down करता है। ज़्यादातर nodes नीचे की तरफ़ होते हैं और सिर्फ़ एक-दो level हिलते हैं, और वह काम जोड़कर O(n) होता है।
:::

:::question[Python में max-heap कैसे बनाते हैं?]
`heapq` सिर्फ़ min-heap देता है, इसलिए negated values (`-x`) push करो और पढ़ते या pop करते समय फिर से negate करो। Tuples में priority field को negate करो, जैसे `(-count, item)`।
:::

:::question[K largest elements ढूँढने के लिए size K का min-heap क्यों?]
Heap अब तक के best K रखता है, और उसका root उनमें सबसे छोटा है, जिसे बड़ा element आने पर evict करना है। हर step O(log K) है, तो कुल O(n log K) होता है O(K) space के साथ। Max-heap root पर गलत element रख देगा।
:::

:::question[Heap से k sorted lists कैसे merge करते हैं, और इसकी cost क्या है?]
हर list का पहला element (value, list index, position) के रूप में push करो। बार-बार सबसे छोटा pop करो, उसे output करो, और उसी list का अगला element push करो। Heap में कभी k से ज़्यादा items नहीं होते, इसलिए कुल N items की cost O(N log k) है।
:::

:::question[लोग heap tuples के बीच में index क्यों रखते हैं, जैसे (priority, i, node)?]
जब दो priorities बराबर हों, तो Python tuple का अगला element compare करता है। अगर वह बिना ordering वाला object है (जैसे `ListNode`), तो `TypeError` आता है। एक unique index यह पक्का करता है कि object तक पहुँचने से पहले ही comparison तय हो जाए।
:::

:::question[Two-heap running median कौन से invariants बनाए रखता है?]
एक max-heap निचला आधा रखता है और एक min-heap ऊपरी आधा। निचले heap का हर element ≤ ऊपरी heap का हर element, और उनकी sizes में ज़्यादा से ज़्यादा 1 का फ़र्क होता है। तब median बड़े heap का top है, या दोनों tops का average।
:::
