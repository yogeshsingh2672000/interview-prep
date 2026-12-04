---
title: Intervals
summary: Intervals को start के हिसाब से sort करें, एक ही condition से overlap test करें, ranges merge और insert करें, एक साथ होने वाले overlaps गिनें, और end time के हिसाब से greedy तरीके से non-overlapping intervals चुनें, Python में।
week: 14
order: 13
minutes: 18
tags: [dsa, intervals, sorting, greedy, sweep-line, python]
source_hash: 20f9d54fad13
---

Interval problems आपको `[start, end]` जैसे pairs देते हैं: meetings, bookings, numbers की ranges, एक line पर balloons। लगभग हर problem एक ही तरह शुरू होता है: **sort** करो, फिर **बाएँ से दाएँ एक बार sweep करो**, और अब तक जो देखा उसके बारे में थोड़ा सा state साथ रखो।

Trick यह चुनने में है कि **किसके हिसाब से sort करना है** (start या end) और **कौन सा state साथ रखना है** (current merged block, पिछले रखे गए interval का end, या end times का heap)।

:::tip[Spoiler से बचाव]
नीचे वाला merge template लगभग Merge Intervals (Tuesday) ही है। Insert Interval को जानबूझकर सिर्फ़ concept के रूप में बताया गया है, ताकि उसे आप खुद लिखें। अगर Merge Intervals पर साफ़ attempt चाहिए, तो "Template: overlapping intervals merge करना" पढ़ने से पहले try करें।
:::

## इसे कैसे पहचानें

- Input `[start, end]` pairs की list है, या कुछ ऐसा जो list बन जाए (time window, covered range)।
- ऐसे words: **overlap, conflict, merge, free time, intersect, cover**, "कितने rooms", "सबसे कम हटाओ"।
- Brute force हर pair को compare करता है, जो O(n²) है। Sorting इसे O(n log n) पर ले आती है।

## Overlap की condition

दो intervals `a` और `b` overlap **नहीं** करते जब एक, दूसरे के शुरू होने से पहले खत्म हो जाए: `a.end <= b.start` या `b.end <= a.start`। इसे negate करो, तो वह एक condition मिलती है जो याद रखनी है:

```python
def overlaps(a, b):
    return a[0] < b[1] and b[0] < a[1]     # a.start < b.end and b.start < a.end
```

```text
a: [-----)                    a ends before b starts -> no overlap
b:        [-----)

a: [--------)                 each starts before the other ends -> overlap
b:     [--------)

a: [--------------)           containment is an overlap too
b:     [-----)
```

जब वे overlap करते हैं, तो उनका intersection `[max(a.start, b.start), min(a.end, b.end)]` है।

:::warning[क्या छूने वाले intervals overlap करते हैं?]
यह problem पर depend करता है। Meetings के लिए `[1, 2]` और `[2, 3]` में conflict **नहीं** है: एक तब खत्म होती है जब दूसरी शुरू होती है, इसलिए `<` इस्तेमाल करो। Number ranges merge करते समय `[1, 4]` और `[4, 5]` आमतौर पर `[1, 5]` में merge **होते** हैं, इसलिए `<=` इस्तेमाल करो। Examples check करो, और बोलकर बताओ कि आप कौन सा assume कर रहे हो।
:::

## Start के हिसाब से sort क्यों?

Start के हिसाब से sort करने के बाद कोई interval सिर्फ़ **उस block से overlap कर सकता है जिसे आप अभी बना रहे हो**, किसी पहले वाले से कभी नहीं। पहले के सारे blocks current block शुरू होने से पहले ही खत्म हो गए थे। इसलिए "आख़िरी block" को state रखकर एक pass काफ़ी है।

```mermaid
flowchart LR
  A["sort by start"] --> B{"next interval starts before the last block ends?"}
  B -- yes --> C["extend the block's end to max(end, new end)"]
  B -- no --> D["start a new block"]
  C --> B
  D --> B
```

## Template: overlapping intervals merge करना

```python
def merge(intervals):
    intervals.sort(key=lambda iv: iv[0])
    merged = []
    for start, end in intervals:
        if merged and start <= merged[-1][1]:        # overlaps the last block (touching counts)
            merged[-1][1] = max(merged[-1][1], end)  # max() handles containment
        else:
            merged.append([start, end])
    return merged
```

```text
input    [[4,7], [1,3], [2,5], [9,12]]
sorted   [1,3]  [2,5]  [4,7]  [9,12]

[1,3]    merged empty         -> new block [1,3]
[2,5]    2 <= 3               -> extend to [1,5]
[4,7]    4 <= 5               -> extend to [1,7]
[9,12]   9 > 7                -> new block [9,12]
result   [[1,7], [9,12]]
```

Sort के लिए O(n log n) और sweep के लिए O(n)।

`max()` ज़रूरी है। `[1, 10]` के बाद `[2, 3]` आए, तो सादा assignment block को छोटा करके 3 पर खत्म कर देगा।

**इसका इस्तेमाल: Count Days Without Meetings (LeetCode 3169)।** `days` और inclusive meeting ranges की list दी है (जो overlap कर सकती हैं), बिना meeting वाले days गिनो। पहले merge करो, ताकि overlapping days दो बार न गिने जाएँ, फिर busy days घटा दो:

```python
def countDays(days, meetings):
    busy = 0
    for start, end in merge(meetings):
        busy += end - start + 1          # inclusive range
    return days - busy
```

`days = 10, meetings = [[5,7],[1,3],[9,10]]` से busy = 3 + 3 + 2 = 8 मिलता है, तो **2** free days (4 और 8)।

## Sorted list में insert करना (concept)

अगर intervals **पहले से sorted और non-overlapping** हैं, तो नया interval insert करने के लिए दोबारा sort नहीं करना पड़ता। List पर तीन phases में एक बार चलो:

1. जो intervals नए वाले के शुरू होने से **पहले** खत्म हो जाते हैं: उन्हें बिना बदले copy करो।
2. जो intervals नए वाले से **overlap** करते हैं: नए interval के start और end को चौड़ा करके उन्हें absorb करो।
3. जो intervals नए वाले के खत्म होने के **बाद** शुरू होते हैं: उन्हें बिना बदले copy करो।

```text
existing:  [1,3]   [5,6]   [8,9]   [11,14]   [16,18]
new:                    [7 ---------- 12]
phase:     before  before  |-- absorb --|    after
result:    [1,3]   [5,6]   [7,14]            [16,18]
```

`[8,9]` और `[11,14]` दोनों `[7,12]` से overlap करते हैं, इसलिए नया interval चौड़ा होकर `[min(7, 8, 11), max(12, 9, 14)] = [7, 14]` बन जाता है।

यह O(n) है, क्योंकि list पहले से order में है।

## Worked example 1: Meeting Rooms (LeetCode 252)

क्या एक व्यक्ति हर meeting attend कर सकता है? मतलब कोई दो meetings overlap न करें।

Start के हिसाब से sort करने के बाद सिर्फ़ **पड़ोसियों** में conflict हो सकता है। अगर meeting `i`, `i − 1` से overlap नहीं करती, तो वह किसी पहले वाली से भी overlap नहीं कर सकती, क्योंकि वे सब और भी पहले खत्म हो गई थीं।

```python
def canAttendMeetings(intervals):
    intervals.sort()
    for i in range(1, len(intervals)):
        if intervals[i][0] < intervals[i - 1][1]:    # starts before the previous ends
            return False
    return True
```

```text
input   [[0,30], [5,10], [15,20]]
sorted  [[0,30], [5,10], [15,20]]
i=1     5 < 30 -> conflict -> False
```

O(n log n) time, O(1) extra space (Python का sort internally O(n) इस्तेमाल करता है)।

## Overlaps गिनना: एक साथ कितने?

"एक ही समय पर ज़्यादा से ज़्यादा कितने intervals active हैं?" वही सवाल है जो "हमें कितने rooms चाहिए?"। इसका जवाब देने के दो साफ़ तरीके हैं।

### Worked example 2: Meeting Rooms II (LeetCode 253)

सारी meetings के लिए चाहिए rooms की minimum गिनती return करो।

**Approach A: sorted starts और sorted ends (two pointers)।** आपको फ़र्क नहीं पड़ता कि कौन सी meeting खत्म होती है, सिर्फ़ यह कि **सबसे पहले कोई room कब free होता है**। Start times और end times को अलग-अलग sort करो। हर start के लिए, अगर वह सबसे पहले वाले unclaimed end से पहले है, तो नया room चाहिए। वरना एक room अभी-अभी free हुआ है, तो उसे reuse करो और अगले end पर जाओ।

```python
def minMeetingRooms(intervals):
    starts = sorted(s for s, _ in intervals)
    ends = sorted(e for _, e in intervals)
    rooms, j = 0, 0
    for s in starts:
        if s < ends[j]:          # nobody has left yet: open a room
            rooms += 1
        else:                    # a meeting ended at ends[j]: reuse its room
            j += 1
    return rooms
```

```text
intervals [[0,30],[5,10],[15,20]]
starts    0  5  15
ends      10 20 30

s=0    0 < ends[0]=10    -> rooms 1
s=5    5 < ends[0]=10    -> rooms 2
s=15   15 >= ends[0]=10  -> reuse, j=1, rooms stay 2
answer 2
```

**Approach B: end times का min-heap।** Start के हिसाब से sort करो। Heap इस्तेमाल में मौजूद हर room का end time रखता है, इसलिए उसका root वह room है जो सबसे पहले free होगा।

```python
import heapq

def minMeetingRooms_heap(intervals):
    intervals.sort()
    ends = []                                # end times of rooms in use
    for start, end in intervals:
        if ends and ends[0] <= start:
            heapq.heapreplace(ends, end)     # earliest room is free: reuse it
        else:
            heapq.heappush(ends, end)        # all busy: open a new room
    return len(ends)
```

दोनों O(n log n) हैं। Heap वाला version बेहतर generalise होता है, जैसे जब आपको यह भी जानना हो कि हर meeting को कौन सा room मिलता है।

::video{id="FdzJmTCVyJU" title="Meeting Rooms II - Leetcode 253 - Python — NeetCode"}

NeetCode इसी problem के लिए sorted starts और ends वाला approach समझाते हैं। यह आपके plan में नहीं है, इसलिए अभी देखना safe है।

**तीसरा नज़रिया: events की sweep line।** हर interval को `(start, +1)` और `(end, -1)` में बदलो, events sort करो, और running sum रखो। Maximum running sum ही answer है। क्योंकि `-1 < +1`, time t पर end, time t पर start से पहले sort होता है, इसलिए छूने वाली meetings overlapping नहीं गिनी जातीं।

```python
events = sorted([(s, 1) for s, _ in intervals] + [(e, -1) for _, e in intervals])
```

## End time के हिसाब से greedy: जितने हो सकें उतने रखो

**Non-overlapping intervals की maximum गिनती** चुनने के लिए (या, इसी के बराबर, सबसे कम हटाने के लिए), **end** के हिसाब से sort करो और हमेशा वह interval रखो जो **सबसे पहले खत्म** होता है।

यह काम क्यों करता है? सबसे पहले खत्म होने वाला interval उसके बाद की हर चीज़ के लिए सबसे ज़्यादा जगह छोड़ता है। अगर कोई optimal solution किसी और interval से शुरू होता, तो आप उसकी जगह सबसे पहले खत्म होने वाला रख सकते थे, बिना बाद की किसी चीज़ से conflict के, इसलिए यह swap कभी नुकसान नहीं करता। यह [greedy lesson](pattern:greedy) वाला **exchange argument** है।

### Worked example 3: Minimum Number of Arrows to Burst Balloons (LeetCode 452)

Balloons horizontal ranges `[x_start, x_end]` हैं। `x` पर सीधा ऊपर छोड़ा गया arrow हर उस balloon को फोड़ देता है जिसके लिए `x_start <= x <= x_end`। Arrows की minimum गिनती क्या है?

End के हिसाब से sort करो। पहला arrow सबसे पहले खत्म होने वाले balloon के **end** पर चलाओ, यानी जितना हो सके दाएँ, फिर भी उसे hit करते हुए, जिससे और balloons ही पकड़ में आ सकते हैं। जो भी balloon उस x पर या उससे पहले शुरू होता है, वह पहले ही फूट चुका है। उसके बाद शुरू होने वाले पहले balloon को नया arrow चाहिए।

```python
def findMinArrowShots(points):
    points.sort(key=lambda p: p[1])          # by end
    arrows, arrow_x = 0, float("-inf")
    for start, end in points:
        if start > arrow_x:                  # not hit by the last arrow
            arrows += 1
            arrow_x = end                    # shoot at this balloon's end
    return arrows
```

```text
input           [[10,16],[2,8],[1,6],[7,12]]
sorted by end   [1,6]  [2,8]  [7,12]  [10,16]

[1,6]    1 > -inf   -> arrow #1 at x=6
[2,8]    2 <= 6     -> already burst
[7,12]   7 > 6      -> arrow #2 at x=12
[10,16]  10 <= 12   -> already burst
answer 2
```

O(n log n) time। यहाँ छूना hit गिना जाता है (`[1,2]` और `[2,3]` दोनों में x = 2 है), इसीलिए test `start > arrow_x` है, न कि `>=`।

## Variations

- **दो sorted lists के intersections** (Interval List Intersections, LeetCode 986): two pointers इस्तेमाल करो, valid हो तो `[max(starts), min(ends)]` लो, और जो interval पहले खत्म होता है उसे आगे बढ़ाओ।
- **कई schedules में free time:** सब कुछ merge करो, फिर merged blocks के बीच के gaps ही free slots हैं।
- **सबसे कम intervals से एक range cover करना:** "सबसे दूर तक पहुँच" वाला greedy, जो [greedy lesson](pattern:greedy) में cover है।
- **Point queries** ("कितने intervals में x है?"): starts और ends sort करो, फिर दो binary searches।

## Common bugs

:::warning[Interval के जाल]
- **Sort करना भूल जाना** (या गलत key से sort करना: merging के लिए start, greedy keeping के लिए end)।
- **छूने वाले intervals के लिए `<` बनाम `<=`।** Problem के examples से तय करो।
- **Merge करते समय `max` लेने की जगह end overwrite कर देना**, जो `[1,10]` और `[2,3]` जैसे containment पर टूट जाता है।
- **Input को iterate करते हुए ही mutate करना।** एक नई `merged` list बनाओ।
- **बिना tie rule के events sort करना।** Ends के लिए `(time, -1)` और starts के लिए `(time, +1)` के साथ, बराबर times पर ends पहले आते हैं। अगर छूना overlapping गिनना है, तो इसे उल्टा कर दो।
- **Inclusive ranges पर off-by-one:** days `[1, 3]` में 3 days हैं (`end - start + 1`), 2 नहीं।
:::

## Interview में कैसे बोलें

:::interview[Interval solution को narrate करना]
"हर pair compare करना O(n²) होगा, इसलिए मैं पहले start time के हिसाब से sort करूँगा। Sort करने के बाद नया interval सिर्फ़ उस block से overlap कर सकता है जिसे मैं अभी बना रहा हूँ, इसलिए मैं सिर्फ़ उस block का end रखता हूँ। अगर अगला start उस पर या उससे पहले है, तो मैं end को max से बढ़ाता हूँ, ताकि एक interval के दूसरे के अंदर होने वाला case संभल जाए। वरना मैं block बंद करके नया शुरू करता हूँ। Sort के लिए O(n log n) और एक linear pass। पहले एक सवाल: जो intervals सिर्फ़ छूते हैं, जैसे [1,2] और [2,3], क्या उन्हें overlapping गिनना है?"
:::

## आपके plan के problems

- [Insert Interval](problem:insert-interval): list पहले से sorted है। तीन phases इस्तेमाल करो (before, overlaps absorb करो, after); sort की ज़रूरत नहीं।
- [Merge Intervals](problem:merge-intervals): start के हिसाब से sort, फिर merge sweep।
- [Non-overlapping Intervals](problem:non-overlapping-intervals): end time के हिसाब से greedy। गिनो कि कितने हटाने पड़ेंगे।

## खुद को जाँचें

:::question[दो intervals a और b के overlap करने की condition क्या है?]
`a.start < b.end and b.start < a.end`। यह "a, b के शुरू होने से पहले खत्म होता है, या b, a के शुरू होने से पहले खत्म होता है" का negation है। अगर छूने वाले endpoints को overlapping गिनना है, तो `<=` इस्तेमाल करो।
:::

:::question[Intervals merge करना start time के हिसाब से sort करके क्यों शुरू होता है?]
Start के हिसाब से sort करने के बाद, कोई भी interval जो किसी पहले वाले से overlap करता है, उसे सबसे हाल के merged block से overlap करना ही होगा, क्योंकि पहले के सारे blocks उस block के शुरू होने से पहले खत्म हो गए थे। इसलिए आख़िरी block से compare करने वाला एक left-to-right pass काफ़ी है: कुल O(n log n)।
:::

:::question[Merge करते समय सिर्फ़ end की जगह max(last_end, end) क्यों लेते हैं?]
बाद वाला interval पूरी तरह current block के अंदर हो सकता है, जैसे `[1,10]` के अंदर `[2,3]`। उसका end assign करने से block छोटा होकर 3 पर आ जाएगा। Max लेने से block का असली end बना रहता है।
:::

:::question[किसी भी पल पर overlapping intervals की maximum गिनती कैसे ढूँढते हैं?]
या तो start times और end times को अलग-अलग sort करके two pointers से sweep करो (सबसे पहले वाले unused end से पहले का start मतलब एक नया overlap), या start के हिसाब से sort करके active end times का min-heap रखो, और current start से पहले खत्म हो चुके को pop करते जाओ। दोनों O(n log n) हैं। Answer peak count है, या heap का final size।
:::

:::question[Non-overlapping intervals की maximum गिनती रखने के लिए किसके हिसाब से sort करते हैं, और क्यों?]
End time के हिसाब से sort करो और हमेशा वह interval रखो जो सबसे पहले खत्म होता है, और उससे overlap करने वाले हर interval को skip करो। सबसे पहले खत्म होना बाकी के लिए सबसे ज़्यादा जगह छोड़ता है। Exchange argument से, उसे किसी भी optimal solution में swap करने से कभी conflict नहीं होता, इसलिए greedy optimal है।
:::

:::question[Sorted, non-overlapping list में नया interval O(n) में कैसे insert करते हैं?]
List पर एक बार चलो: जो intervals नए वाले के शुरू होने से पहले खत्म होते हैं उन्हें copy करो, जो भी interval उससे overlap करता है उसे absorb करो (min और max से उसका start और end चौड़ा करते हुए), फिर बाकी copy कर दो। Sort की ज़रूरत नहीं, क्योंकि input पहले से ordered है।
:::
