---
title: Linked List
summary: Dummy head, reversal, fast/slow और gap pointers के साथ singly linked lists को safely manipulate करें, और समझें कि hash map plus doubly linked list से O(1) LRU operations कैसे मिलते हैं।
week: 7
order: 6
minutes: 25
tags: [dsa, python, linked-list, pointers, fast-slow]
source_hash: e09217cc8941
---

Linked list problems में शायद ही कभी clever algorithms चाहिए होते हैं। ये test करते हैं कि क्या आप **nodes खोए बिना pointers को rewire** कर सकते हैं। पाँच core moves हैं: dummy head, reversal, fast/slow pointers, gap pointers, और split-and-join। इन्हें reflexes की तरह सीख लीजिए, फिर ज़्यादातर problems इनमें से दो-तीन का combination बन जाते हैं।

:::tip[Spoiler से बचाव]
नीचे के कुछ sections ठीक वही हैं जो आपके week 7 के problems test करते हैं: reversal ही Reverse Linked List है, और Floyd का algorithm ही Linked List Cycle है। ईमानदार 25-minute attempt के लिए, matching sections पढ़ने से पहले वो problems try कीजिए, या अभी पढ़ लीजिए और उस दिन code memory से लिखिए।
:::

::video{id="WwfhLC16bis" title="Introduction to Linked Lists (Data Structures & Algorithms #5) — CS Dojo"}

## इसे कैसे पहचानें

- Input एक `ListNode` head है। (ज़ाहिर है, पर ध्यान दीजिए कि आप क्या **नहीं** कर सकते: कोई indexing नहीं, पीछे नहीं जा सकते, पूरा walk किए बिना length नहीं मिलती।)
- List पर "in place" या "O(1) extra space": pointer rewiring, Python list में copy करना नहीं।
- "Middle", "cycle", "k-th from the end", "reverse a part", "merge", "reorder"।
- एक design सवाल जिसमें key से lookups के साथ **O(1) insert, delete और move-to-front** चाहिए: hash map + doubly linked list।

## Node और कुछ test helpers

LeetCode node को ऐसे define करता है:

```python
from typing import Optional

class ListNode:
    def __init__(self, val: int = 0, next: "Optional[ListNode]" = None):
        self.val = val
        self.next = next
```

दो helpers local testing को आसान बना देते हैं:

```python
def build(values: list[int]) -> Optional[ListNode]:
    dummy = tail = ListNode()
    for v in values:
        tail.next = ListNode(v)
        tail = tail.next
    return dummy.next

def to_list(head: Optional[ListNode]) -> list[int]:
    out = []
    while head:
        out.append(head.val)
        head = head.next
    return out
```

## Pointer basics

`curr` जैसा variable एक node पर लगा बस एक **name tag** है। Tag को move करने से (`curr = curr.next`) list में कुछ नहीं बदलता। `.next` assign करने से (`curr.next = other`) list **rewire** होती है। `x.next` को rewire करने से पहले पक्का कर लीजिए कि पुराने `x.next` को कोई और अब भी point कर रहा है, वरना list का वो हिस्सा खो जाएगा।

```text
curr = curr.next        moves a name tag            1 → 2 → 3      (list unchanged)
curr.next = None        cuts the list after curr    1 → 2   3      (3 is lost unless saved)
```

## Move 1: dummy head

जब भी **head ख़ुद बदल सकता हो** (वो delete हो जाए, या आप नई list बना रहे हों), उसके आगे एक fake node रख दीजिए। तब हर real node का एक predecessor होता है, और आप `dummy.next` return करते हैं।

**Worked example:** value `val` वाले हर node को हटाओ (LeetCode 203)।

```python
def remove_elements(head: Optional[ListNode], val: int) -> Optional[ListNode]:
    dummy = ListNode(0, head)              # sits before the real head
    prev = dummy
    while prev.next:
        if prev.next.val == val:
            prev.next = prev.next.next     # unlink; stay put to check the new next
        else:
            prev = prev.next
    return dummy.next
```

```mermaid
flowchart LR
  D["dummy"] --> A["6"] --> B["1"] --> C["6"] --> E["2"] --> N["None"]
```

`6 → 1 → 6 → 2`, `val = 6` के साथ dry run:

```text
prev    prev.next   action                     list from dummy
dummy   6           unlink                     dummy → 1 → 6 → 2
dummy   1           keep, prev = 1
1       6           unlink                     dummy → 1 → 2
1       2           keep, prev = 2
2       None        stop → return dummy.next   1 → 2
```

Dummy के बिना, original head को delete करने के लिए अलग special case चाहिए। Dummy के साथ, सिर्फ़ एक code path है।

## Move 2: reversal

List पर चलिए, हर arrow को पलटकर पीछे की तरफ़ point कराइए। आपको तीन names चाहिए: `prev` (reversed हिस्सा), `curr` (जो node flip हो रहा है) और `nxt` (बाकी list, flip से पहले save की हुई)।

```python
def reverse(head: Optional[ListNode]) -> Optional[ListNode]:
    prev = None
    curr = head
    while curr:
        nxt = curr.next      # 1. save the rest
        curr.next = prev     # 2. flip the arrow
        prev = curr          # 3. grow the reversed part
        curr = nxt           # 4. move on
    return prev              # the old tail is the new head
```

```text
start         None    1 → 2 → 3 → None
              prev    curr

after 1 step  None ← 1    2 → 3 → None
                     prev curr

after 2 steps None ← 1 ← 2    3 → None
                         prev curr

after 3 steps None ← 1 ← 2 ← 3    None
                             prev curr      → return prev (node 3)
```

`O(n)` time, `O(1)` space। Recursive version इस भरोसे पर चलता है कि call `head` के बाद की हर चीज़ reverse कर देगी, फिर `head` को end पर जोड़ देता है:

```python
def reverse_rec(head: Optional[ListNode]) -> Optional[ListNode]:
    if head is None or head.next is None:
        return head                     # empty or one node: already reversed
    new_head = reverse_rec(head.next)   # 1 → [3 → 2]  (2 is still head.next)
    head.next.next = head               # 2 → 1
    head.next = None                    # 1 → None, so 1 becomes the tail
    return new_head
```

Time वही `O(n)` है, पर `O(n)` call-stack space, और लंबी lists पर Python की ~1,000-frame recursion limit काट सकती है। जब तक न कहा जाए, interviews में iterative version prefer कीजिए।

**एक sub-range को reverse करना** (positions `left..right`) वही loop है जो `right − left + 1` बार चलता है, `left` से पहले वाले node से शुरू होकर, और उसके बाद दोनों ends फिर से जोड़े जाते हैं। Dummy head `left = 1` को handle कर लेता है।

## Move 3: fast और slow pointers

हर iteration में `slow` को एक step और `fast` को दो steps move कीजिए। जब `fast` end पर पहुँचता है, `slow` आधे रास्ते पर होता है।

**List का middle** (LeetCode 876):

```python
def middle(head: Optional[ListNode]) -> Optional[ListNode]:
    slow = fast = head
    while fast and fast.next:          # fast needs two nodes ahead to jump
        slow = slow.next
        fast = fast.next.next
    return slow                        # even length: the second middle
```

```text
1 → 2 → 3 → 4 → 5          slow: 1, 2, 3     fast: 1, 3, 5      → 3
1 → 2 → 3 → 4 → 5 → 6      slow: 1, 2, 3, 4  fast: 1, 3, 5, None → 4
```

Even lengths के लिए **पहला** middle चाहिए (list को आधे में split करने के लिए काम का)? `while fast.next and fast.next.next` loop कीजिए।

### Floyd का cycle detection

अगर list में cycle है, तो `fast` कभी `None` तक नहीं पहुँचता। एक बार दोनों pointers loop के अंदर आ गए, तो `fast` हर step पर `slow` से ठीक एक node आगे निकलता है, इसलिए gap हर step पर एक से घटता है और वो एक lap के अंदर **ज़रूर मिलेंगे**। अगर cycle नहीं है, तो `fast` end से टकरा जाता है। `O(n)` time, `O(1)` space, जबकि visited nodes का `set` `O(n)` space लेता है।

```mermaid
flowchart LR
  A["1 (head)"] --> B["2"] --> C["3 (entrance)"] --> D["4"] --> E["5"] --> F["6"] --> C
```

**Worked example:** वो node return करो जहाँ cycle शुरू होती है, या `None` (LeetCode 142)।

```python
def cycle_start(head: Optional[ListNode]) -> Optional[ListNode]:
    slow = fast = head
    while fast and fast.next:
        slow = slow.next
        fast = fast.next.next
        if slow is fast:                  # met inside the cycle
            p = head
            while p is not slow:          # one from the head, one from the meeting point
                p = p.next
                slow = slow.next
            return p                      # they meet at the entrance
    return None
```

दूसरा phase क्यों काम करता है। मान लीजिए `a` = head से entrance तक के steps, `b` = entrance से meeting point तक के steps, `c` = cycle length।

```text
slow walked   a + b
fast walked   2(a + b)  =  a + b + k·c     (it lapped the cycle k extra times)
so            a + b = k·c   →   a = k·c − b
```

Meeting point से `a` steps चलना "`b` पीछे जाओ, plus पूरे laps" जैसा है, जो ठीक entrance पर पहुँचता है। Head से `a` steps चलने वाला pointer भी वहीं पहुँचता है, इसलिए दोनों entrance पर मिलते हैं।

Diagram पर dry run, जहाँ `a = 2` (1 → 2 → 3) और `c = 4` (3, 4, 5, 6):

```text
phase 1   step   slow   fast
          0      1      1
          1      2      3      (1 → 2 → 3)
          2      3      5      (3 → 4 → 5)
          3      4      3      (5 → 6 → 3)
          4      5      5      (3 → 4 → 5)   meet at 5, so b = 2 and a + b = 4 = 1·c

phase 2   step   p      slow
          0      1      5
          1      2      6
          2      3      3      meet at 3, the entrance (after a = 2 steps)
```

जल्दी में बनाए mental sketch पर भरोसा करने की जगह, ऐसी table trace कीजिए। यही आदत pointer bugs पकड़ती है।

## Move 4: gap pointers (k-th from the end)

End से k-th node एक pass में ढूँढने के लिए, `lead` को `trail` से `k` nodes आगे शुरू कीजिए, फिर दोनों को तब तक move कीजिए जब तक `lead` end से बाहर न गिर जाए। Gap `k` ही रहता है, इसलिए `trail` end से `k` पर खत्म होता है।

```python
def kth_from_end(head: Optional[ListNode], k: int) -> Optional[ListNode]:
    lead = trail = head
    for _ in range(k):              # give lead a k-node head start
        if lead is None:
            return None             # fewer than k nodes
        lead = lead.next
    while lead:
        lead = lead.next
        trail = trail.next
    return trail
```

```text
k = 2        1 → 2 → 3 → 4 → 5 → None
start        T       L
end                      T       L = None     → trail at 4 (2nd from the end)
```

उस node को **delete** करने के लिए, `trail` को एक node **पहले** (उसके predecessor पर) रुकना होगा। आगे एक dummy head रखने से यह तब भी काम करता है जब delete होने वाला node head ही हो।

## Move 5: dummy tails के साथ split और join

Existing nodes से एक या ज़्यादा नई lists बना रहे हैं? हर एक को एक dummy और एक `tail` pointer दीजिए, `tail.next` को rewire करके append कीजिए, फिर pieces को जोड़ दीजिए। यही "dummy + tail" shape दो sorted lists को merge करता है।

**Worked example:** partition करो ताकि `< x` वाले nodes `>= x` वाले nodes से पहले आएँ, relative order बनाए रखते हुए (LeetCode 86)।

```python
def partition(head: Optional[ListNode], x: int) -> Optional[ListNode]:
    before = b_tail = ListNode()        # dummy for nodes < x
    after = a_tail = ListNode()         # dummy for nodes >= x
    while head:
        if head.val < x:
            b_tail.next = head
            b_tail = head
        else:
            a_tail.next = head
            a_tail = head
        head = head.next
    a_tail.next = None                  # cut the old link, or you may create a cycle
    b_tail.next = after.next            # join: before-list then after-list
    return before.next
```

```text
input 1 → 4 → 3 → 2 → 5 → 2,  x = 3
node  goes to   before list      after list
1     before    1
4     after     1                4
3     after     1                4 → 3
2     before    1 → 2            4 → 3
5     after     1 → 2            4 → 3 → 5
2     before    1 → 2 → 2        4 → 3 → 5
join → 1 → 2 → 2 → 4 → 3 → 5 → None
```

`a_tail.next = None` वाली line मायने रखती है: आख़िरी "after" node (5) अब भी पुराने next node (2) को point कर रहा है, जिससे cycle बन जाती।

## Hash map + doubly linked list (LRU idea)

एक LRU (least recently used) cache को `get` और `put` `O(1)` में चाहिए, और भर जाने पर वो least recently used key को evict करता है। कोई एक structure यह सब नहीं करता:

- एक **dict** key से `O(1)` lookup देता है, पर कोई order नहीं।
- एक **doubly linked list** `O(1)` move-to-front और remove-from-back देती है, **अगर node पहले से आपके हाथ में है**, पर lookup slow है।

दोनों साथ में: dict `key → node` map करता है, और list nodes को recency order में रखती है।

```text
cache = { k1: node1, k2: node2, k3: node3 }

head <-> [k3] <-> [k1] <-> [k2] <-> tail
sentinel  most recent ... least recent  sentinel
```

```python
class DNode:
    def __init__(self, key: int = 0, val: int = 0):
        self.key = key            # stored so eviction can delete the dict entry
        self.val = val
        self.prev: Optional["DNode"] = None
        self.next: Optional["DNode"] = None
```

Operations, शब्दों में:

- **get(key)**: missing → -1। मिला → node को unlink कीजिए, उसे `head` के ठीक बाद फिर से insert कीजिए, उसकी value return कीजिए।
- **put(key, val)**: मौजूद है → value update कीजिए और उसे front पर move कीजिए। नया है → node बनाइए, `head` के बाद insert कीजिए, dict में add कीजिए; अगर capacity से ज़्यादा हो गया, तो `tail` से ठीक पहले वाला node least recent है: उसे unlink कीजिए और `cache[node.key]` delete कीजिए।

**Doubly** linked क्यों? बीच के किसी node को unlink करना है `node.prev.next = node.next` और `node.next.prev = node.prev`: इसे `O(1)` में करने के लिए `prev` चाहिए। **Sentinel** `head` और `tail` nodes क्यों? ताकि insert और remove करते समय कभी ends पर `None` check न करना पड़े।

Python का `collections.OrderedDict` (`move_to_end` और `popitem(last=False)` के साथ) यह अंदर ही अंदर करता है। इसे mention कीजिए, पर उम्मीद रखिए कि interviewer manual version माँगेगा।

## Complexity

| Move | Time | Space |
|---|---|---|
| Traverse / dummy-head edits | O(n) | O(1) |
| Iterative reversal | O(n) | O(1) |
| Recursive reversal | O(n) | O(n) call stack |
| Fast/slow (middle, cycle) | O(n) | O(1) |
| Gap pointers | O(n), एक pass | O(1) |
| LRU get / put | O(1) | O(capacity) |

## Common variations

- **Moves को combine करना**: middle ढूँढो, second half reverse करो, फिर दोनों halves पर साथ-साथ चलो (palindrome checks, reordering)।
- **दो lists पर साथ चलना**, carry या comparison के साथ (lists के रूप में stored numbers को add करना, merging)।
- **k lists merge करना**: current heads का एक heap (देखिए [Heap / priority queue](pattern:heap-priority-queue)), या बार-बार pairs merge करना।
- **Extra pointers वाली list copy करना**: old node से new node का एक dict, फिर pointers wire करने के लिए दूसरा pass।
- **Arrays as linked lists**: जब `nums[i]` एक valid index हो, तो `i → nums[i]` एक list बनाता है, और Floyd का algorithm लागू होता है।

:::warning[Common bugs]
- पुराना `curr.next` save किए बिना `curr.next` को rewire करना: बाकी list खो जाती है।
- पहले `fast` check किए बिना `while fast.next`: `AttributeError: 'NoneType' object has no attribute 'next'`। `while fast and fast.next` use कीजिए।
- `dummy.next` की जगह `dummy` return करना।
- नए tail का `next` `None` set करना भूल जाना, जिससे cycle रह जाती है (reversal या partition के बाद)।
- जब identity चाहिए तब nodes को `==` से compare करना: `is` use कीजिए।
- Gap pointers के साथ off-by-one: delete करने के लिए target से **पहले** वाला node चाहिए, इसलिए एक step पहले रुकिए।
- लंबी lists पर recursion Python की recursion limit hit कर देती है।
:::

## आपके plan के problems

सिर्फ़ hints।

- [Reverse Linked List](problem:reverse-linked-list): Move 2, memory से, पहले iteratively, फिर recursively।
- [Merge Two Sorted Lists](problem:merge-two-sorted-lists): Move 5, dummy + tail, दोनों heads को compare करते हुए।
- [Linked List Cycle](problem:linked-list-cycle): Floyd का, सिर्फ़ phase one।
- [Reorder List](problem:reorder-list): तीन moves combine कीजिए जो आपको आते हैं। कौन से?
- [Remove Nth Node From End of List](problem:remove-nth-node-from-end-of-list): gap pointers plus एक dummy head; एक node पहले रुकिए।
- [LRU Cache](problem:lru-cache): sentinels के साथ dict + doubly linked list; पहले unlink और insert-at-front helpers लिखिए।
- Stretch: [Add Two Numbers](problem:add-two-numbers) (carry के साथ दोनों lists पर चलना, dummy + tail), [Copy List With Random Pointer](problem:copy-list-with-random-pointer) (old → new dict), [Find The Duplicate Number](problem:find-the-duplicate-number) (array as a linked list, फिर Floyd का phase two), [Merge K Sorted Lists](problem:merge-k-sorted-lists) (heads का heap, या pairwise merging)।

:::interview[Pointer manipulation को narrate करना]
"मैं यह in place, O(1) extra space के साथ करूँगा। क्योंकि head भी remove हो सकता है, मैं head को point करने वाले एक dummy node से शुरू करूँगा, ताकि हर real node का एक predecessor हो और मुझे special case न चाहिए। मैं एक prev pointer के साथ चलूँगा और prev.next को देखूँगा: अगर उसे remove करना है तो मैं उसे bypass कर दूँगा, वरना आगे बढ़ूँगा। End में मैं dummy.next return करूँगा। Pointer updates check करने के लिए मैं इसे value 6 के साथ 6, 1, 6, 2 पर trace करता हूँ… यह O(n) time और O(1) space है।"
:::

## खुद को जाँचें

:::question[Dummy head node कब use करना चाहिए?]
जब भी head बदल सकता हो: ऐसे nodes delete करना जिनमें head भी शामिल हो सकता है, या नई list बनाना (merging, partitioning)। इससे हर real node को एक predecessor मिलता है, special cases हट जाते हैं, और आप `dummy.next` return करते हैं।
:::

:::question[Iterative reversal loop और उसकी complexity याद कीजिए।]
`prev, curr = None, head`; जब तक `curr` है: `nxt = curr.next` save करो, `curr.next = prev` से flip करो, फिर `prev = curr` और `curr = nxt`। `prev` return करो। O(n) time, O(1) space।
:::

:::question[अगर cycle है, तो fast और slow pointers का मिलना ज़रूरी क्यों है?]
एक बार दोनों cycle के अंदर आ गए, तो fast हर step पर slow से ठीक एक node आगे निकलता है, इसलिए gap हर step पर एक से घटता है और उसे लाँघा नहीं जा सकता। वो एक lap के अंदर मिल जाते हैं। Cycle के बिना, fast None तक पहुँच जाता है।
:::

:::question[Fast और slow के मिलने के बाद, cycle कहाँ शुरू होती है यह कैसे ढूँढते हैं, और यह काम क्यों करता है?]
Head पर एक pointer शुरू कीजिए और उसे और slow को एक-एक step move कीजिए; वो entrance पर मिलते हैं। a = head से entrance, b = entrance से meeting point और c = cycle length के साथ, 2(a + b) = a + b + kc से a = kc − b मिलता है, इसलिए meeting point से a steps चलने पर आप entrance पर पहुँचते हैं।
:::

:::question[End से k-th node एक pass में कैसे ढूँढते हैं?]
एक lead pointer को k nodes आगे ले जाइए, फिर lead और trail को साथ में तब तक move कीजिए जब तक lead None न हो जाए। तब trail end से k पर होता है। उसे delete करने के लिए, trail को एक node पहले रोकिए (दोनों को एक dummy head से शुरू कीजिए)।
:::

:::question[LRU cache को hash map और doubly linked list, दोनों क्यों चाहिए?]
Map key से node तक O(1) lookup देता है। Doubly linked list recency order बनाए रखती है और किसी भी node को unlink करके front पर O(1) में insert करने देती है, क्योंकि हर node अपना prev और next जानता है। Nodes अपनी key store करते हैं ताकि eviction map entry को delete कर सके।
:::

:::question[Recursive reversal की space complexity क्या है, और यह Python में fail क्यों हो सकता है?]
O(n), क्योंकि हर node एक stack frame जोड़ता है। Python की default recursion limit लगभग 1,000 है, इसलिए लंबी lists पर RecursionError आ सकता है। Iterative version O(1) space use करता है।
:::
