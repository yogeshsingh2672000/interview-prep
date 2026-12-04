---
title: Tries
summary: Python में prefix tree बनाना, prefix queries का जवाब O(word की length) में देना, और wildcard व grid-word problems के लिए उसे DFS से search करना।
week: 9
order: 8
minutes: 18
tags: [dsa, tries, prefix-tree, strings, dfs, python]
source_hash: eb39f4ade593
---

**Trie** (prefix tree, बोलते हैं "try") strings को हर level पर एक character के हिसाब से store करता है। इसलिए जिन words का prefix एक जैसा है, उनका path भी एक ही होता है। "car", "cart" और "cat" तीनों अलग होने से पहले `c → a` से होकर गुज़रते हैं।

यह sharing ही असली बात है। Trie "क्या कोई word इससे शुरू होता है?" का जवाब prefix की length के proportional time में दे देता है, चाहे उसमें कितने भी words हों। और यह काम **एक-एक character करके** भी कर सकता है, जो hash set नहीं कर सकता।

:::tip[Spoiler से बचाव]
नीचे वाला insert, search और startsWith template *ही* Implement Trie है, जो इस हफ़्ते का आपका Friday problem है। या तो वह section पढ़ने से पहले problem try कर लें, या अभी पढ़ लें और Friday को बिना वापस देखे memory से लिखें।
:::

## इसे कैसे पहचानें

- बहुत सारे words हैं, और सवाल **prefixes** के बारे में है: "starts with", autocomplete, "shortest root", "longest common prefix"।
- आप string को एक-एक letter करके बढ़ा रहे हैं (grid पर DFS, या characters का stream), और चाहते हैं कि जैसे ही कोई word match न हो सके, वहीं **जल्दी रुक जाएँ**।
- Lookup में **wildcards** हैं (`.` कोई भी letter match करता है), या "ठीक एक letter बदलकर match करो"।
- Design problem सीधे कहता है "ऐसी dictionary implement करो जो `addWord` और `search` support करे"।

अगर आपको सिर्फ़ "क्या यह exact word set में है?" जानना है, तो सादा `set` ज़्यादा simple है और उतना ही fast भी।

## Node

हर node में children की एक dictionary होती है (character → node) और एक flag जो बताता है कि "यहाँ एक word खत्म होता है"।

```python
class TrieNode:
    def __init__(self):
        self.children = {}      # char -> TrieNode
        self.is_end = False     # True if a word ends exactly at this node
```

Words "car", "cart", "cat", "dog" (`*` का मतलब `is_end`):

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

Flag ज़रूरी है। "cart" insert करने के बाद `c → a → r` path मौजूद है, लेकिन "car" तभी word है जब आपने उसे insert किया हो और `r` node पर `is_end` set किया हो।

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

`search` और `starts_with` में फ़र्क सिर्फ़ `is_end` check का है।

::video{id="zIjfhVPRZCg" title="Data Structures: Tries — HackerRank (Gayle Laakmann McDowell)"}

Insert और lookup का एक छोटा visual walkthrough। Video का code Python में नहीं है, लेकिन structure ऊपर वाले template जैसा ही है।

:::tip[4 lines वाला version]
जल्दी के script के लिए आप class छोड़कर nested dicts इस्तेमाल कर सकते हैं, और "end of word" के लिए एक sentinel key रख सकते हैं:

हर char के लिए `node = node.setdefault(ch, {})`, फिर `node["$"] = True`।

Interview में time कम हो तो यह काम आता है, लेकिन बोलकर बता दें कि `"$"` input में असली character नहीं होना चाहिए।
:::

## Complexity, और prefixes का set क्यों नहीं?

मान लीजिए `L` एक word की length है और `N` words की गिनती।

| Operation | Trie | सभी words का set | सभी prefixes का set |
|---|---|---|---|
| एक word insert करना | O(L) | hash करने में O(L) | O(L²): L slices, हर एक L chars तक |
| exact search | O(L) | O(L) | O(L) |
| prefix check | O(L) | O(N·L) scan | O(L) |
| एक char से आगे बढ़ाना | **O(1)**: एक child पर step | पूरी string दोबारा hash | पूरी string दोबारा hash |
| space | O(total chars), shared prefixes एक बार store | O(total chars) | O(sum of L²) |

आख़िरी दो rows बताती हैं कि tries क्यों जीतते हैं। Prefix set memory बर्बाद करता है, क्योंकि "c", "ca", "car", "cart" चार अलग strings हैं। और जब आप string को letter by letter बढ़ा रहे हों (जैसे grid DFS में), तो trie **आप कहाँ हैं उसका pointer** रखता है, इसलिए हर नया letter O(1) में होता है। Set के साथ आपको हर step पर string को दोबारा slice और hash करना पड़ेगा।

## Worked example 1: Replace Words (LeetCode 648)

आपको **roots** की एक dictionary (`["cat", "bat", "rat"]`) और एक sentence मिलता है। हर word को उस **सबसे छोटे** root से बदलना है जो उसका prefix हो, अगर ऐसा कोई है।

`"the cattle was rattled by the battery"` → `"the cat was rat by the bat"`

**Brute force:** हर word के लिए हर root को `startswith` से try करो। यह O(words × roots × L) है।

**Trie:** roots insert करो। हर word के लिए trie में चलो और **पहले** ही `is_end` वाले node पर return कर दो। Construction से ही वह सबसे छोटा root है।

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

कुछ words के लिए dry run:

```text
word       walk                          result
the        't' not a child of root       "the"   (unchanged)
cattle     c -> a -> t (is_end)          "cat"
rattled    r -> a -> t (is_end)          "rat"
battery    b -> a -> t (is_end)          "bat"
```

**Complexity:** build करने में O(dictionary के total characters), और scan करने में O(sentence की length), क्योंकि हर word अपने root पर या अपने end पर रुक जाता है।

## DFS से search: जब एक path काफ़ी नहीं

Normal lookup हर character के लिए **एक** child follow करता है। कुछ queries में **कई** children explore करने पड़ते हैं, जैसे:

- `.` कोई भी letter match करता है, तो उस position पर **हर** child try करो।
- "ठीक एक letter अलग हो सकता है", तो हर position पर आप matching child follow कर सकते हैं, **या** अपना एक mismatch किसी दूसरे child पर खर्च कर सकते हैं।

दोनों ही trie पर `(node, query में index, extra state)` वाला DFS बन जाते हैं। जैसे ही किसी character का child नहीं मिलता, branch वहीं खत्म हो जाती है। इसी से practice में search fast रहता है।

### Worked example 2: Implement Magic Dictionary (LeetCode 676)

`buildDict(words)` words store करता है। `search(word)` तब `True` देता है जब `word` का **ठीक एक** character बदलने पर कोई stored word बन जाए।

State है `(node, i, changed)`। हर position पर:

- वह child follow करो जो `word[i]` से **match** करता है, `changed` को जैसा है वैसा रखते हुए, या
- कोई **अलग** child follow करो, लेकिन सिर्फ़ तब जब हमने अब तक कुछ बदला न हो।

Query के end पर हमें `changed` True चाहिए और `node.is_end` भी True चाहिए।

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

Dictionary `["hello", "leetcode"]` के साथ dry run:

```text
search("hhllo")
root --h (match)--> h --e (differs from 'h', spend change)--> e
     --l (match)--> l --l (match)--> l --o (match)--> o
end: changed = True, is_end = True              -> True

search("hello")
the only full path is the exact match, so changed stays False -> False
(root --l (change)--> l, then 'e' vs 'e' matches, but 'e' vs 'l' would need a second change -> dead end)
```

**Complexity:** worst case में mismatch `L` में से किसी भी position पर खर्च हो सकता है, और हर position पर हम 26 तक children try कर सकते हैं। तो एक search लगभग O(26 · L²) का है। Typical word lengths के लिए यह फिर भी बहुत छोटा है, और असली tries ज़्यादातर branches जल्दी prune कर देते हैं।

:::note[Wildcard search भी इसी shape का है]
`.` wildcard के लिए "एक change खर्च करो" की जगह यह रखो: "अगर query char `.` है, तो सारे children पर loop करो; वरना matching child follow करो"। k wildcards के लिए worst case O(26^k · L) है, लेकिन missing children ज़्यादातर branches prune कर देते हैं।
:::

## Grid पर tries plus backtracking

यहाँ का classic hard problem है letter grid में dictionary के **सारे** words ढूँढना (Word Search II)। हर word के लिए अलग grid search चलाने में बहुत सारा काम दोहराया जाता है। Trie वाला version सबको एक साथ ढूँढता है:

1. हर word को trie में insert करो। End node पर boolean की जगह पूरा word store करने से results collect करना आसान हो जाता है।
2. हर cell से grid DFS शुरू करो, और cell के साथ **current trie node** भी लेकर चलो।
3. किसी पड़ोसी cell पर तभी जाओ जब उसका letter **current trie node का child** हो। अगर नहीं है, तो इस रास्ते कोई word आगे नहीं बढ़ता, इसलिए prune करो।
4. जब ऐसे node पर पहुँचो जहाँ कोई word खत्म होता है, उसे record करो और marker clear कर दो ताकि वह दो बार न मिले।
5. Recurse करने से पहले cell को visited mark करो और बाद में restore करो (standard backtracking)।

```mermaid
flowchart LR
  A["cell (r, c), trie node"] --> B{"grid letter is a child of node?"}
  B -- no --> C["prune this branch"]
  B -- yes --> D["move to child, record a word if one ends here"]
  D --> E["mark cell, DFS 4 neighbours, unmark"]
```

Trie "क्या यह path किसी word का prefix है?" (list या set के साथ महँगा) को हर step पर एक dictionary lookup में बदल देता है। इसका grid वाला हिस्सा आप [backtracking lesson](pattern:backtracking) में practice करेंगे।

## Variations

- **हर node पर counts:** कितने words किसी node से गुज़रते हैं, यह store करो, ताकि "कितने words X से शुरू होते हैं?" का जवाब O(L) में मिले।
- **Autocomplete / search suggestions:** prefix node तक चलो, फिर DFS करके sorted order में words collect करो (children को alphabetically iterate करो)।
- **End node पर word store करो** boolean की जगह, जो तब काम आता है जब DFS में मिले words output करने हों।
- **Fixed 26-slot arrays** (`[None] * 26`) dicts की जगह: थोड़े fast और छोटे, Java/C++ solutions में common, Python में शायद ही ज़रूरत पड़ती है।
- **Binary trie:** numbers को bit by bit store करो (दो children: 0 और 1), ताकि greedy तरीके से maximum XOR pair मिले।

## Common bugs

:::warning[Trie के जाल]
- **`is_end` भूल जाना, या गलत node पर set करना।** तब `search("car")` True देता है जबकि सिर्फ़ "cart" insert हुआ था, या आपका insert किया word मिलता ही नहीं।
- **Search के दौरान nodes बनाना।** `search` में `setdefault` इस्तेमाल करने से चुपचाप paths जुड़ जाते हैं, और बाद के prefix checks गलत जवाब देते हैं। पढ़ते समय `.get()` या `in` इस्तेमाल करो।
- **Mutable default arguments:** `def __init__(self, children={})` हर node में एक ही dict share कर देता है। Dict हमेशा `__init__` के अंदर बनाओ।
- **DFS में पहली fail branch के बाद return कर देना।** जैसे ही कोई branch succeed करे, `True` return करो, लेकिन `False` तभी return करो जब **हर** branch fail हो चुकी हो।
- **Root को पहला letter समझ लेना:** root में कोई character नहीं होता। उसके children पहले letters हैं।
:::

## Interview में कैसे बोलें

:::interview[Trie solution को narrate करना]
"हमारे पास बहुत सारे words हैं और queries prefixes के बारे में हैं, इसलिए मैं words को trie में रखूँगा। हर node में children की dict है और 'यहाँ word खत्म होता है' का flag। Insert और lookup word की length में O(L) हैं, words की गिनती से independent, और shared prefixes एक ही बार store होते हैं। इस query में कुछ positions पर मुझे एक से ज़्यादा child explore करने हैं, तो मैं trie पर DFS करूँगा जो node, query में मेरा index, और कोई भी extra state साथ लेकर चलेगा। जिन branches का matching child नहीं है, वे तुरंत खत्म हो जाती हैं, इसलिए practice में यह fast है। Worst case free positions की गिनती में exponential है, जिसे मैं trade-off के तौर पर mention करूँगा।"
:::

## आपके plan के problems

- [Implement Trie (Prefix Tree)](problem:implement-trie-prefix-tree): यही template है। Memory से लिखें, फिर `search` को `startsWith` से compare करके check करें।
- Stretch: [Design Add and Search Words Data Structure](problem:design-add-and-search-words-data-structure): trie पर DFS, जहाँ `.` हर child में branch करता है।
- बाद में: [Word Search](problem:word-search) (week 11) trie के बिना single-word grid version है। इसे पहले करें; यह Word Search II का backtracking वाला हिस्सा है।

## खुद को जाँचें

:::question[हर trie node क्या store करता है?]
Character से child node तक की mapping (Python में dict) और एक boolean, जो बताता है कि कोई word ठीक इसी node पर खत्म होता है या नहीं। Root में कोई character नहीं होता। उसके children संभावित पहले letters हैं।
:::

:::question[Trie में insert और search की time complexity क्या है?]
O(L), जहाँ L word या prefix की length है: हर character के लिए एक step। यह इस पर depend नहीं करता कि कितने words stored हैं। Space O(insert हुए total characters) है, और shared prefixes सिर्फ़ एक बार store होते हैं।
:::

:::question[search is_end check करता है, लेकिन startsWith क्यों नहीं?]
`startsWith` को सिर्फ़ prefix का path मौजूद होना चाहिए। `search` को path भी चाहिए और यह भी कि वहाँ सच में कोई word खत्म हो। "cart" insert करने के बाद "car" का path मौजूद है, लेकिन "car" stored word नहीं है जब तक उसके `r` node पर `is_end` set न हो।
:::

:::question[Words के hash set से trie कब बेहतर है?]
जब आपको prefix queries चाहिए, या जब आप string को एक-एक character करके बनाते हैं और चाहते हैं कि जैसे ही कोई word match न हो सके, रुक जाएँ। Trie आपकी current position का pointer रखता है, इसलिए हर extra character O(1) का है और आप तुरंत prune कर सकते हैं। सिर्फ़ exact-match lookups के लिए set ज़्यादा simple है।
:::

:::question[Trie में wildcard search कैसे काम करता है, और इसकी cost क्या है?]
(node, index) पर DFS करो। Normal character के लिए matching child follow करो। Wildcard के लिए हर child try करो और अगर कोई भी branch succeed करे तो True return करो। k wildcards के लिए worst case O(26^k · L) है, लेकिन missing children ज़्यादातर branches prune कर देते हैं।
:::

:::question[Letter grid में बहुत सारे words ढूँढने में trie speed क्यों बढ़ाता है?]
इसके बिना आपको हर word के लिए अलग grid search चलानी पड़ती। सारे words एक trie में हों, तो हर cell से एक ही DFS current trie node साथ लेकर चलता है, और जिस step का letter उस node का child नहीं है, वह तुरंत prune हो जाता है। यानी सारे words एक साथ search होते हैं, और dead-end paths एक lookup के बाद ही रुक जाते हैं।
:::

:::question[जब trie node को def __init__(self, children={}) से लिखा जाए, तो Python का कौन सा bug आता है?]
Default dict सिर्फ़ एक बार बनता है, जब function define होता है, और default इस्तेमाल करने वाले हर node में share होता है। फिर एक node के children में insert करने से सबके children बदल जाते हैं। इसकी जगह dict को `__init__` के अंदर बनाओ: `self.children = {}`।
:::
