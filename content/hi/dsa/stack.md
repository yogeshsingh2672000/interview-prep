---
title: Stack
summary: पहचानें कि कब "सबसे recent अधूरी चीज़" मायने रखती है, और matching, expression evaluation, monotonic next-greater scans और pairs के stacks के लिए Python list को stack की तरह use करें।
week: 5
order: 4
minutes: 22
tags: [dsa, python, stack, monotonic-stack]
source_hash: 528e864cc6e9
---

Stack **last in, first out** (LIFO) है: आप सिर्फ़ top को छू सकते हैं। सुनने में यह limiting लगता है, पर जब भी **सबसे recent अधूरी चीज़** को पहले resolve करना हो, तो ठीक यही चाहिए: सबसे अंदर वाला bracket, सबसे नया operand, वो element जो अब भी किसी बड़े neighbour का इंतज़ार कर रहा है।

::video{id="wjI1WNcIntg" title="Data Structures: Stacks and Queues — HackerRank"}

## इसे कैसे पहचानें

- **Nesting या matching**: brackets, tags, "undo", `..` वाले paths।
- **पिछले item के साथ cancel होना**: adjacent duplicates, collisions, backspaces।
- Operators और precedence वाले **expression को evaluate करना**।
- "हर element के लिए **next / previous greater या smaller** element ढूँढो", या "how many days until…"।
- Pushes और pops के **हर stage** पर आपको कोई operation (जैसे `min`) चाहिए।
- आपका brute force कुछ ढूँढने के लिए **हर element से पीछे या आगे scan** करता है: `O(n²)`।

## Python stack basics

एक plain `list` ही stack है। आपको जो operations चाहिए, वो सब `O(1)` हैं:

```python
stack: list[int] = []
stack.append(5)        # push
stack.append(7)
top = stack[-1]        # peek → 7 (IndexError if empty)
stack.pop()            # pop  → 7
if stack:              # empty check: never peek or pop without it
    ...
```

`pop(0)` कभी use मत कीजिए: वो `O(n)` है और list को queue बना देता है। Queues के लिए `collections.deque` use कीजिए।

## Use 1: matching और cancelling

जब कोई item सिर्फ़ **सबसे recent** unresolved item से resolve हो सकता हो, तो unresolved items को stack पर रखिए।

```python
def matching_template(tokens: list[str]) -> bool:
    stack: list[str] = []
    for t in tokens:
        if opens(t):
            stack.append(t)                       # wait for its partner
        else:
            if not stack or not pairs(stack[-1], t):
                return False                      # nothing (or the wrong thing) to close
            stack.pop()
    return not stack                              # leftovers were never closed
```

Example: सारे adjacent equal pairs को बार-बार हटाओ, तो `"abbaca"` बन जाता है `"ca"` (LeetCode 1047)। हर character या तो top को cancel करता है या इंतज़ार करता है।

```python
def remove_adjacent_duplicates(s: str) -> str:
    stack: list[str] = []
    for ch in s:
        if stack and stack[-1] == ch:
            stack.pop()           # cancels with the previous survivor
        else:
            stack.append(ch)
    return "".join(stack)
```

```text
ch   stack after
a    [a]
b    [a, b]
b    [a]          b cancels b
a    []           a cancels a  (the "chain reaction" is free)
c    [c]
a    [c, a]       → "ca"
```

**जब stack में हमेशा एक ही तरह का item हो, तो एक counter उसकी जगह ले लेता है।** `s` को valid बनाने के लिए सबसे कम कितने parentheses add करने होंगे (LeetCode 921):

```python
def min_add_to_make_valid(s: str) -> int:
    open_count = 0        # a stack of identical "(" only needs its size
    added = 0
    for ch in s:
        if ch == "(":
            open_count += 1
        elif open_count:
            open_count -= 1         # ")" closes the most recent "("
        else:
            added += 1              # unmatched ")": we must insert a "("
    return added + open_count       # every leftover "(" needs a ")"
```

Paths भी ऐसे ही काम करते हैं: `"/a/./b/../../c"` में folder names push कीजिए, `.` को ignore कीजिए, और `..` पर pop कीजिए। Result `"/c"` है।

## Use 2: expressions evaluate करना

**Precedence** वाले operators को memory चाहिए: `2 + 3 * 4` में आप `*` देखने से पहले 2 + 3 add नहीं कर सकते। Stack **उन terms को रखता है जो sum होने का इंतज़ार कर रहे हैं**: `+` और `-` एक नया term push करते हैं, जबकि `*` और `/` तुरंत top term के साथ combine हो जाते हैं।

Worked example: non-negative integers और `+ - * /` (division zero की तरफ़ truncate होता है) वाली एक string evaluate करो, बिना parentheses के (LeetCode 227, Basic Calculator II)।

```python
def calculate(s: str) -> int:
    stack: list[int] = []
    num = 0
    op = "+"                              # operator in front of the current number
    for i, ch in enumerate(s):
        if ch.isdigit():
            num = num * 10 + int(ch)      # build multi-digit numbers
        if ch in "+-*/" or i == len(s) - 1:
            if op == "+":
                stack.append(num)
            elif op == "-":
                stack.append(-num)
            elif op == "*":
                stack.append(stack.pop() * num)
            else:
                stack.append(int(stack.pop() / num))   # truncate toward zero
            op = ch
            num = 0
    return sum(stack)
```

`"14-3/2"` के साथ dry run:

```text
i  ch  num   action when an operator (or the end) arrives        stack
0  1   1
1  4   14
2  -   14    op was "+": push 14; op = "-"                        [14]
3  3   3
4  /   3     op was "-": push -3; op = "/"                        [14, -3]
5  2   2     end; op was "/": pop -3, int(-3 / 2) = -1, push       [14, -1]
sum → 13
```

`int(a / b)` पर ध्यान दीजिए: Python में `-3 // 2` का result `-2` है (यह floor करता है), पर problem zero की तरफ़ truncation चाहता है (`-1`)।

Postfix notation (पहले operands, फिर operator) और भी simple है: numbers push कीजिए, और हर operator पर दो pop कीजिए, उसे apply कीजिए, और result push कीजिए। दोनों pops के **order** का ध्यान रखिए: पहला pop *right* operand है।

## Use 3: monotonic stack

> हर element के लिए, उसके right में अगला element ढूँढो जो उससे बड़ा हो। (Next Greater Element.)

**Brute force:** हर `i` के लिए, right की तरफ़ तब तक scan करो जब तक कुछ बड़ा न मिल जाए: `O(n²)`।

**Insight:** उन indexes का एक stack रखो जो **अब भी अपने answer का इंतज़ार कर रहे हैं**। उनकी values bottom से top तक हमेशा **decreasing** होती हैं (अगर कोई बड़ी value आई होती, तो उसने उन्हें answer दे दिया होता)। जब कोई नई value `x` आती है, तो वो अपने से छोटे हर waiting element का answer है, और वो सब top पर ही हैं।

```python
def next_greater(nums: list[int]) -> list[int]:
    result = [-1] * len(nums)
    stack: list[int] = []                    # indexes still waiting for an answer
    for i, x in enumerate(nums):
        while stack and nums[stack[-1]] < x:
            result[stack.pop()] = x          # x is the next greater for that index
        stack.append(i)
    return result
```

`nums = [2, 1, 5, 3, 4]` के साथ dry run (stack को `index:value` के रूप में दिखाया है):

```text
i  x  pops (each gets answer x)       stack after         result
0  2  —                               [0:2]               [-1, -1, -1, -1, -1]
1  1  —  (2 is not < 1)               [0:2, 1:1]          [-1, -1, -1, -1, -1]
2  5  1:1 → 5,  0:2 → 5               [2:5]               [ 5,  5, -1, -1, -1]
3  3  —                               [2:5, 3:3]          [ 5,  5, -1, -1, -1]
4  4  3:3 → 4                         [2:5, 4:4]          [ 5,  5, -1,  4, -1]
end: indexes 2 and 4 never found a greater value → stay -1
```

हर index एक बार push होता है और ज़्यादा से ज़्यादा एक बार pop, इसलिए inner `while` के बावजूद यह `O(n)` time और `O(n)` space है।

Value की जगह **distance** चाहिए? `i - popped_index` store कीजिए। कुछ और चाहिए? Comparison बदल दीजिए:

| हर element के लिए आपको चाहिए… | Stack values (bottom → top) | कब तक pop करें | Answer कहाँ से आता है |
|---|---|---|---|
| Next greater (right की तरफ़) | decreasing | `nums[top] < x` | हर popped index के लिए `x` |
| Next smaller | increasing | `nums[top] > x` | हर popped index के लिए `x` |
| Previous greater (left की तरफ़) | decreasing | `nums[top] <= x` | popping के **बाद** वाला top |
| Previous smaller | increasing | `nums[top] >= x` | popping के **बाद** वाला top |

**Circular** array के लिए, `i` को `range(2 * n)` पर loop कीजिए और `i % n` use कीजिए, push सिर्फ़ पहले pass में कीजिए।

## Use 4: pairs का stack

कभी-कभी हर stack entry को अपनी value के साथ कुछ **extra state** भी रखनी होती है: एक running count, एक running min, एक index। Tuples push कीजिए।

Worked example: stock span (LeetCode 901)। हर नए price के लिए return करो कि लगातार कितने दिनों तक (आज को मिलाकर) price आज के price से ≤ था।

**Insight:** जब आज का price किसी पिछले दिन के price को हरा देता है, तो उस दिन का पूरा span आज के span में समा जाता है। `(price, span)` pairs store कीजिए ताकि आप span को दोबारा walk करने की जगह एक pop में absorb कर सकें।

```python
class StockSpanner:
    def __init__(self) -> None:
        self.stack: list[tuple[int, int]] = []    # (price, span), prices decreasing

    def next(self, price: int) -> int:
        span = 1
        while self.stack and self.stack[-1][0] <= price:
            span += self.stack.pop()[1]           # absorb that day's span
        self.stack.append((price, span))
        return span
```

```text
price  pops (price, span)          span    stack after
100    —                           1       [(100,1)]
80     —                           1       [(100,1), (80,1)]
60     —                           1       [(100,1), (80,1), (60,1)]
70     (60,1)                      2       [(100,1), (80,1), (70,2)]
60     —                           1       [(100,1), (80,1), (70,2), (60,1)]
75     (60,1), (70,2)              4       [(100,1), (80,1), (75,4)]
85     (75,4), (80,1)              6       [(100,1), (85,6)]
```

हर price एक बार push और एक बार pop होता है: हर call पर `O(1)` amortized।

## Complexity

| Use | Time | Space |
|---|---|---|
| Matching / cancelling | O(n) | O(n) |
| Expression evaluation | O(n) | O(n) |
| Monotonic stack | O(n) amortized: हर element के लिए एक push और ज़्यादा से ज़्यादा एक pop | O(n) |
| Pairs का stack | हर operation पर O(1) amortized | O(n) |

## Common variations

- **Values नहीं, indexes store कीजिए**, जब भी distances या positions चाहिए हों; values `nums[i]` से देख लीजिए।
- **End में sentinel**: एक `0` या `-inf` append कीजिए ताकि stack पर बचा हर item pop और process हो जाए।
- **Histogram में largest rectangle**: monotonic stack का "boss" problem; हर bar तब pop होता है जब कोई छोटा bar आता है, और उसकी width neighbours के बीच का gap है।
- **Nesting के लिए states का stack**: brackets में घुसते समय `(current_string, repeat_count)` push कीजिए, जैसे `"3[a2[c]]"` को decode करने में।
- **Stack से पहले sorting**: कुछ problems तब stack problem बनते हैं जब items को एक समझदार order में process किया जाए (जैसे position के हिसाब से)।
- **Iterative DFS**: एक explicit stack recursion की जगह ले लेता है (आगे trees और graphs में देखिए)।

:::warning[Common bugs]
- Empty stack को peek या pop करना: हमेशा `if stack` / `while stack and …` से guard कीजिए।
- Matching problem में **end पर stack empty है**, यह check करना भूल जाना: बंद न हुए openers का मतलब है कि वो invalid है।
- Monotonic stack में `<` vs `<=`: यही choice तय करती है कि equal values कैसे handle होंगी। Duplicates वाला एक example trace कीजिए।
- Values store करना जब बाद में indexes चाहिए हों (distances के लिए), या इसका उल्टा।
- Binary operators के लिए pop order: `b = stack.pop(); a = stack.pop(); push(a - b)`, न कि `b - a`।
- जब problem "truncate toward zero" कहे, तब `//` use करना। `int(a / b)` use कीजिए।
:::

## आपके plan के problems

सिर्फ़ hints।

- [Valid Parentheses](problem:valid-parentheses): matching template; आपको हर closer से उसके opener तक की mapping चाहिए होगी।
- [Min Stack](problem:min-stack): pairs का stack (या एक दूसरा stack)। हर entry कौन सी extra state रख सकती है?
- [Evaluate Reverse Polish Notation](problem:evaluate-reverse-polish-notation): postfix evaluation। Operand order और truncation rule पर ध्यान दीजिए।
- [Daily Temperatures](problem:daily-temperatures): indexes का monotonic stack; answer एक distance है।
- [Car Fleet](problem:car-fleet): पहले starting position से sort कीजिए, फिर arrival times का एक stack। कोई car आगे वाले fleet में कब join करती है?
- [Generate Parentheses](problem:generate-parentheses): असल में backtracking है। String को step by step बनाइए, यह track करते हुए कि कितने opens और closes use हो चुके हैं।

:::interview[Monotonic stack को narrate करना]
"हर element के लिए मुझे उसके right में next greater element चाहिए। Brute force हर index से right की तरफ़ scan करता है, O(n²)। इसकी जगह मैं उन indexes का एक stack रखूँगा जो अब भी अपने answer का इंतज़ार कर रहे हैं। उनकी values decreasing हैं, क्योंकि कुछ भी बड़ा आया होता तो उन्हें पहले ही answer मिल गया होता। जब कोई नई value आती है, तो वो stack के top पर मौजूद हर छोटी value का answer है, इसलिए मैं उन्हें pop करके answer record करता हूँ, फिर नया index push करता हूँ। हर index ज़्यादा से ज़्यादा एक बार push और एक बार pop होता है, तो यह O(n) time और O(n) space है।"
:::

## खुद को जाँचें

:::question[Problem के कौन से signals stack use करने की तरफ़ इशारा करते हैं?]
Nesting या matching (brackets, tags, paths), ऐसे items जो पिछले वाले के साथ cancel होते हैं, precedence के साथ expression evaluation, "next या previous greater या smaller element", और हर push और pop के बाद minimum जैसी कोई property चाहिए होना। Short में: सबसे recent अधूरे item को पहले resolve करना है।
:::

:::question[For loop के अंदर while loop होने के बावजूद monotonic stack O(n) क्यों है?]
पूरे run में हर index ठीक एक बार push होता है और ज़्यादा से ज़्यादा एक बार pop। तो सारे iterations में कुल pops ज़्यादा से ज़्यादा n हैं, जिससे O(n) amortized मिलता है।
:::

:::question["Next greater element" के लिए stack increasing है या decreasing, और pop कब करते हैं?]
Bottom से top तक decreasing। जब नई value x आती है, तो जब तक top की value x से कम है, pop कीजिए; हर popped index के लिए x ही next greater element है। फिर नया index push कीजिए।
:::

:::question[हर index के लिए previous smaller element कैसे ढूँढते हैं?]
एक increasing stack रखिए। हर x के लिए, जब तक top की value x से बड़ी या बराबर है, pop कीजिए। Top पर जो बचता है (अगर कुछ बचता है), वही previous smaller element है। फिर x का index push कीजिए।
:::

:::question[Pairs का stack कब मदद करता है? एक example दीजिए।]
जब हर entry को अपनी value के साथ extra state चाहिए। Stock span में हर entry `(price, span)` होती है, ताकि pop हुए दिन का पूरा span एक step में absorb हो जाए। दूसरा example है हर value के बगल में एक running minimum store करना।
:::

:::question[Expression evaluation में stack पर क्या जाता है, और `*` और `/` को `+` और `-` से अलग कैसे handle करते हैं?]
Stack उन terms को रखता है जो sum होने का इंतज़ार कर रहे हैं। `+` number को push करता है और `-` उसका negative push करता है, जबकि `*` और `/` top term को pop करके current number के साथ combine करते हैं, और result push करते हैं। End में stack का sum कर दीजिए।
:::

:::question[Stack को एक simple counter से कब replace कर सकते हैं?]
जब push होने वाला हर item identical हो, जैसे एक ही bracket type के साथ। तब सिर्फ़ stack का size मायने रखता है, इसलिए एक integer जिसे आप increment और decrement करते हैं, O(1) space में वही काम कर देता है।
:::
