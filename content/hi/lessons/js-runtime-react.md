---
title: JS Runtime, React और Next.js Rendering
summary: Event loop को microtask ordering तक समझाइए, promises, closures और this को ठीक से reason कीजिए, और बताइए कि React और Next.js App Router कैसे render करते हैं, जिसमें LLM response को UI में stream करना भी शामिल है।
week: 5
order: 4
minutes: 40
tags: [javascript, nodejs, react, nextjs, event-loop, streaming]
source_hash: a91c62b694de
---

## JavaScript runtime एक तस्वीर में

JavaScript आपका code **एक thread और एक call stack** पर चलाता है। फिर भी यह हज़ारों concurrent network requests संभाल लेता है, क्योंकि धीमा काम (timers, network, disk) JavaScript के **बाहर** host करता है (browser के Web APIs, या Node का **libuv**), और results **queues में callbacks** बनकर वापस आते हैं।

```mermaid
flowchart LR
    CS["Call stack: runs JS"] -->|"starts async work"| H["Host: Web APIs or libuv (timers, network, fs)"]
    H -->|"callback ready"| MQ["Macrotask queue: timers, I/O, UI events"]
    CS -->|"promise settles or await"| MI["Microtask queue: promise reactions"]
    EL["Event loop"] -->|"1. stack empty, so drain ALL microtasks"| MI
    EL -->|"2. then run ONE macrotask"| MQ
```

Loop, शब्दों में:
1. Current script या task को तब तक चलाओ जब तक **call stack खाली** न हो जाए। JS चलते हुए code को कभी बीच में नहीं रोकता: इसे **run-to-completion** कहते हैं।
2. **हर** microtask चलाओ, उन microtasks समेत जो दूसरे microtasks ने queue किए हैं, जब तक microtask queue खाली न हो जाए।
3. (Browser) ज़रूरत हो तो render करो।
4. **एक** macrotask उठाओ (timer callback, I/O callback, click handler) और step 1 पर वापस जाओ।

| Queue | इसमें क्या जाता है |
|---|---|
| **Microtasks** | `.then`/`.catch`/`.finally` callbacks, `await` के बाद का code, `queueMicrotask`, MutationObserver |
| **Macrotasks** (tasks) | `setTimeout`/`setInterval`, I/O callbacks, UI events, `MessageChannel`, Node का `setImmediate` |

::video{id="8aGhZQkoFbQ" title="What the heck is the event loop anyway? — Philip Roberts, JSConf EU"}

## "Output का order क्या होगा?"

Interview का classic सवाल:

```js
console.log('1: sync start');
setTimeout(() => console.log('2: setTimeout'), 0);
Promise.resolve().then(() => console.log('3: promise.then'));
queueMicrotask(() => console.log('4: queueMicrotask'));
(async () => {
  console.log('5: inside async fn, before await');
  await null;
  console.log('6: after await');
})();
console.log('7: sync end');
```

```text
1: sync start
5: inside async fn, before await
7: sync end
3: promise.then
4: queueMicrotask
6: after await
2: setTimeout
```

क्यों:
- **1, 5, 7** synchronous हैं। ध्यान दीजिए कि `async` function **अपने पहले `await` तक synchronously चलता है**, इसलिए 5, 7 से पहले print होता है।
- `setTimeout(..., 0)` का मतलब "अभी" नहीं है। इसका मतलब है "कम से कम 0 ms के बाद एक **macrotask** queue करो"। इसे सारे microtasks का इंतज़ार करना पड़ता है।
- **3, 4, 6** microtasks हैं, और उसी order में चलते हैं जिसमें queue हुए थे: पहले `.then` queue हुआ, फिर `queueMicrotask`, फिर `await null` के बाद का continuation।
- **2** सबसे आख़िर में, अगले macrotask के रूप में चलता है।

Node अपने दो और जोड़ता है: `process.nextTick` callbacks promise microtasks से **पहले** चलते हैं, और `setImmediate` I/O के बाद "check" phase में चलता है। Main module में `setTimeout(0)` और `setImmediate` का order guaranteed नहीं है। I/O callback के अंदर `setImmediate` हमेशा पहले आता है।

:::warning[Microtasks loop को भूखा रख सकते हैं]
क्योंकि loop आगे बढ़ने से पहले **सारे** microtasks drain करता है, एक promise chain जो लगातार नए microtasks queue करती रहे (या एक बहुत बड़ा synchronous loop) timers, I/O और rendering को block कर देती है। Browser में page freeze हो जाता है। Node में हर request अटक जाती है।
:::

::video{id="eiC58R16hb8" title="JavaScript Visualized - Event Loop, Web APIs, (Micro)task Queue — Lydia Hallie"}

## Promises और async/await

**Promise** एक object है जो भविष्य में आने वाली value को represent करता है। यह पहले *pending* होता है, फिर ठीक एक बार settle होता है: या तो *fulfilled* (value के साथ) या *rejected* (reason के साथ)। `async/await` promises के ऊपर की syntax है: `async` function **हमेशा एक promise return करता है**, और `await p` उस function को (thread को नहीं) तब तक रोकता है जब तक `p` settle न हो जाए, फिर उसे एक microtask के रूप में resume करता है।

```ts
async function getReport(id: string) {
  try {
    const res = await fetch(`/api/reports/${id}`, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`); // fetch does NOT reject on 4xx/5xx
    return await res.json();
  } catch (err) {
    console.error('report failed', err); // network error, timeout or a thrown error
    throw err;
  }
}
```

:::warning[गलती से sequential awaits]
```ts
for (const doc of docs) await embed(doc);        // sequential: N x latency
await Promise.all(docs.map((doc) => embed(doc))); // concurrent: about 1 x latency
```
दूसरा तरीका काफ़ी तेज़ है, लेकिन सैकड़ों LLM या embedding calls के लिए आपको **concurrency cap करनी होगी** (एक छोटा pool या p-limit जैसी library), वरना rate limits लग जाएँगी।
:::

### Combinators

| Combinator | कब fulfil होता है | कब reject होता है | आम इस्तेमाल |
|---|---|---|---|
| `Promise.all` | **सभी** fulfil हों (values का array) | **पहले** rejection पर (बाकी चलते रहते हैं, results फेंक दिए जाते हैं) | जब हर result ज़रूरी हो |
| `Promise.allSettled` | **सभी** settle हों (`{status, value}` या `{status, reason}` का array) | कभी नहीं | कई providers को fan out करो और जो सफल हुआ वो रख लो |
| `Promise.race` | **जो पहले settle हो**, fulfilled हो या rejected | पहले settle होने वाला rejection था | Timeouts (हालाँकि हारने वाला चलता रहता है) |
| `Promise.any` | **जो पहले fulfil हो** | **सभी** reject हों (`AggregateError`) | Hedged requests: सबसे तेज़ सफल provider जीतता है |

```ts
type Report = { provider: string; score: number };

async function analyzeEverywhere(transcript: string, analyzers: Array<(t: string) => Promise<Report>>) {
  const results = await Promise.allSettled(analyzers.map((analyze) => analyze(transcript)));
  const ok = results
    .filter((r): r is PromiseFulfilledResult<Report> => r.status === 'fulfilled')
    .map((r) => r.value);
  const failed = results.filter((r) => r.status === 'rejected').length;
  return { ok, failed }; // one provider down shouldn't sink the whole analysis
}
```

::video{id="Xs1EMmBLpn4" title="JavaScript Visualized - Promise Execution — Lydia Hallie"}

## Closures, और loop-variable वाला gotcha

**Closure** एक function है, साथ में वे variables जो उसने उस scope से capture किए जहाँ वह **बना** था। ये हर जगह हैं: event handlers, callbacks, React hooks, factories।

```js
function makeRateLimiter(maxPerSecond) {
  let tokens = maxPerSecond; // private state: only the returned function can touch it
  setInterval(() => { tokens = maxPerSecond; }, 1000);
  return function tryAcquire() {
    if (tokens > 0) { tokens--; return true; }
    return false;
  };
}
```

Classic gotcha:

```js
for (var i = 0; i < 3; i++) setTimeout(() => console.log('var', i)); // var 3, var 3, var 3
for (let j = 0; j < 3; j++) setTimeout(() => console.log('let', j)); // let 0, let 1, let 2
```

`var` function-scoped है, इसलिए **एक ही** `i` है, जो तीनों callbacks में shared है, और जब तक वे चलते हैं, वह 3 हो चुका होता है। `let` block-scoped है, इसलिए हर iteration को एक **नया** binding मिलता है। ([Python runtime](lesson:python-runtime) में Python के late-binding lambdas भी यही bug हैं।) React की **stale closure** problem, जो नीचे है, फिर से यही idea है।

## `this` binding

`this` इस बात से तय होता है कि **function को कैसे call किया गया**, इससे नहीं कि वह कहाँ define हुआ, सिवाय arrow functions के।

| Call style | `this` क्या है |
|---|---|
| `obj.method()` | `obj` |
| `fn()` (plain call) | strict mode, ES modules और class bodies में `undefined` (पुरानी sloppy scripts में `globalThis`) |
| `fn.call(x)`, `fn.apply(x)`, `fn.bind(x)()` | `x` |
| `new Fn()` | नया बना हुआ object |
| Arrow function | बाहरी scope से inherit होता है (lexical), और इसे rebind नहीं किया जा सकता |

```js
class Uploader {
  constructor() { this.count = 0; }
  onChunk() { this.count++; }
}
const u = new Uploader();
const cb = u.onChunk;
cb(); // TypeError: Cannot read properties of undefined (reading 'count')
```

`u.onChunk` को callback की तरह pass करने पर वह `u` से अलग हो जाता है। Fixes: `u.onChunk.bind(u)`, `() => u.onChunk()`, या इसे arrow-function class field की तरह define करें (`onChunk = () => { this.count++; }`)।

## Node.js की ख़ास बातें

- **आपका JS एक thread पर चलता है।** I/O को libuv संभालता है। Network sockets OS के async mechanisms (epoll, kqueue, IOCP) इस्तेमाल करते हैं, इसलिए उन्हें threads की ज़रूरत नहीं पड़ती।
- **libuv का thread pool** (default में **4** threads, `UV_THREADPOOL_SIZE` से set होता है) वह काम चलाता है जिसका कोई async OS API नहीं है: `fs` operations, `dns.lookup`, `crypto.pbkdf2`/`scrypt`, `zlib`। इसलिए चार धीमे `pbkdf2` hashes app में कहीं और की *file reads* को भी delay कर सकते हैं।
- **Main thread को कभी block मत कीजिए।** कोई synchronous CPU-heavy call (बहुत बड़ा `JSON.parse`, sync crypto, image processing, बड़े document को tokenize करना) *हर* request को रोक देती है। उसे `worker_threads`, किसी अलग service, या queue में भेजिए।

```js
import { Worker } from 'node:worker_threads';

function runInWorker(data) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./tokenize-worker.mjs', import.meta.url), { workerData: data });
    worker.once('message', resolve);
    worker.once('error', reject);
  });
}
// tokenize-worker.mjs:
//   import { parentPort, workerData } from 'node:worker_threads';
//   parentPort.postMessage(expensiveTokenize(workerData));
```

**Streams** data को chunks में **backpressure** के साथ process करते हैं: जब consumer साथ नहीं दे पाता, तो तेज़ producer रुक जाता है, इसलिए memory flat रहती है। `pipeline` इस्तेमाल कीजिए, जो backpressure और error handling को जोड़ देता है और failure पर cleanup भी करता है:

```js
import { createReadStream, createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';

await pipeline(
  createReadStream('transcripts.jsonl'),
  createGzip(),
  createWriteStream('transcripts.jsonl.gz'),
);
```

:::interview[Event loop समझाइए।]
"JavaScript एक single thread और एक call stack पर चलता है, और code बिना रुके completion तक चलता है। Timers, network और file I/O जैसे धीमे operations host को दे दिए जाते हैं, यानी browser के Web APIs या Node में libuv, और ready होने पर उनके callbacks queue हो जाते हैं। जब भी call stack खाली होता है, event loop पहले पूरी microtask queue drain करता है (promise reactions और `await` के बाद का code), फिर एक macrotask उठाता है, जैसे timer या I/O callback, और यही दोहराता है। इसीलिए resolved promise का `.then` `setTimeout(0)` से पहले चलता है। Practical नतीजा: CPU-heavy synchronous काम से thread को कभी block मत करो। Node में मैं ऐसा काम worker threads में भेजता हूँ, और बाकी सब async रखता हूँ।"
:::

## React का rendering model

React में "rendering" का मतलब है **आपके components को call करके यह निकालना कि UI कैसा होना चाहिए**। यह DOM update करने जैसा नहीं है।

```mermaid
flowchart LR
    T["Trigger: first mount, setState, parent re-render, context change"] --> R["Render phase: call components, get a new element tree"]
    R --> D["Reconcile: diff against the previous tree"]
    D --> C["Commit phase: apply minimal DOM changes, run layout effects"]
    C --> P["Browser paints"]
    P --> E["useEffect callbacks run"]
```

- **Render phase:** इसे **pure** होना चाहिए: same props और state से same output मिले, और कोई side effect न हो। React इसे एक से ज़्यादा बार चला सकता है या फेंक भी सकता है (concurrent rendering)। Development में StrictMode जानबूझकर दो बार render करता है, ताकि impurity पकड़ी जा सके।
- **Commit phase:** React DOM mutations का minimal set apply करता है, फिर layout effects चलाता है (synchronously, paint से पहले), और paint के बाद `useEffect`s चलाता है।
- **Re-render किससे trigger होता है:** component की state बदले, उसका **parent** re-render हो (default में children re-render होते हैं, भले ही उनके props न बदले हों), या वह जो context पढ़ता है वह बदले।

### Reconciliation और keys

Efficiently diff करने के लिए React ये मानकर चलता है: **अलग element type, अलग subtree** (पुराना फेंको और नया बनाओ), और **list में, `key` renders के पार items की पहचान करता है**।

```tsx
{messages.map((m) => <ChatMessage key={m.id} message={m} />)}   // stable identity: correct
{messages.map((m, i) => <ChatMessage key={i} message={m} />)}   // breaks on insert, delete or reorder
```

Index keys के साथ, top पर कुछ insert करने से React को लगता है कि *हर* item बदल गया। इससे भी बुरा, component state (खुला हुआ panel, input का text) **position** से चिपक जाती है, item से नहीं। Stable ID इस्तेमाल कीजिए। बदलती हुई `key` किसी component की state को जानबूझकर **reset** करने की trick भी है: `<Editor key={documentId} />`।

## Hooks: rules और वे क्यों हैं

1. **Hooks को सिर्फ़ top level पर call करें**: conditions, loops या nested functions के अंदर कभी नहीं।
2. **Hooks को सिर्फ़ React function components या custom hooks से call करें।**

**क्यों:** React आपके hooks को नाम से नहीं जानता। यह हर component की hook state को एक **ordered list** में रखता है और hooks को state से **call order के हिसाब से** match करता है। अगर कोई hook conditionally call होता है, तो अगले render पर order खिसक जाता है, और उसके बाद का हर hook किसी और की state पढ़ने लगता है।

```tsx
function Profile({ showBio }: { showBio: boolean }) {
  const [name, setName] = useState('');     // hook #1
  if (showBio) {
    const [bio, setBio] = useState('');     // hook #2 only sometimes: BREAKS the order
  }
  const [age, setAge] = useState(0);        // is it #2 or #3? React can't tell
  // ...
}
```

`eslint-plugin-react-hooks` के rules ये गलतियाँ पकड़ लेते हैं, साथ में missing effect dependencies भी। इन्हें चालू रखिए।

## useEffect के pitfalls

`useEffect` **React के बाहर की किसी चीज़ के साथ synchronize करने** के लिए है: subscriptions, timers, WebSockets, manual DOM APIs, client पर fetching। ज़्यादातर bugs यह भूलने से आते हैं कि **हर render के अपने props, state और closures होते हैं**।

**1. Stale closures**

```tsx
function Timer() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSeconds(seconds + 1), 1000); // BUG: `seconds` is always 0 here
    return () => clearInterval(id);
  }, []); // the effect captured the FIRST render's closure
  return <p>{seconds}</p>; // stuck at 1
}
// Fix: a functional update reads the latest state instead of the captured one
//   setInterval(() => setSeconds((s) => s + 1), 1000);
```

**2. ऐसी dependencies जो हर render पर बदलती हैं।** Render के दौरान बने objects, arrays और functions **हर बार नए** होते हैं, इसलिए उन पर depend करने वाला effect हर render के बाद चलता है, और अगर वह state set करता है, तो infinite loop बन जाता है। Primitives पर depend कीजिए (`[model, temperature]`), या object को memoize कीजिए।

**3. Fetching के समय race conditions.** अगर `id` जल्दी-जल्दी बदलता है, तो एक पुराना, धीमा response आख़िर में आकर नए वाले को overwrite कर सकता है। Cleanup में उसे cancel कीजिए:

```tsx
useEffect(() => {
  const controller = new AbortController();
  fetch(`/api/reports/${id}`, { signal: controller.signal })
    .then((r) => r.json())
    .then(setReport)
    .catch((e) => { if (e.name !== 'AbortError') setError(e); });
  return () => controller.abort(); // id changed or component unmounted
}, [id]);
```

**4. Derived data के लिए effects.** `useEffect(() => setFullName(first + ' ' + last), [first, last])` एक extra render और एक पल के लिए गलत UI पैदा करता है। इसे render के दौरान ही compute कर लीजिए: `const fullName = first + ' ' + last`।

**5. Cleanup भूल जाना.** Subscriptions, intervals और sockets को return किए गए function में बंद करना ज़रूरी है। Development में StrictMode effects को mount, unmount, mount की तरह चलाता है, ताकि missing cleanups सामने आ जाएँ। अगर dev में आपका WebSocket दो बार connect होता है, तो वजह यही है, और इसे आपका cleanup ही ठीक करता है।

## Memoization: memo, useMemo, useCallback

| Tool | क्या cache करता है | कब मदद करता है |
|---|---|---|
| `React.memo(Component)` | अगर props shallow-equal हों तो component का re-render skip करता है | जब child expensive हो और उसका parent अक्सर same props के साथ re-render होता हो |
| `useMemo(fn, deps)` | एक computed **value** | जब computation सच में expensive हो, या किसी memoized child या effect dependency को stable object identity चाहिए |
| `useCallback(fn, deps)` | **Function की identity** | `memo` किए गए child को callbacks pass करते समय, या effect dependencies में इस्तेमाल करते समय |

**कब ये बेकार हैं:** किसी ऐसे child को pass किए गए function पर `useCallback` जो `memo` में wrapped **नहीं** है (child वैसे भी re-render होगा); ऐसे component पर `memo` जिसके props हर render पर नए objects हैं; सस्ते arithmetic के चारों ओर `useMemo` (bookkeeping की cost बचत से ज़्यादा होती है)। पहले React Profiler से measure कीजिए। **React Compiler** अब इसका ज़्यादातर memoization अपने आप insert कर सकता है, और ecosystem इसी दिशा में जा रहा है।

## State कहाँ रहे, यह चुनना

| State किस तरह की है | अच्छा default |
|---|---|
| Local UI state (open/closed, input text) | Component में `useState` / `useReducer` |
| किसी subtree में shared, कम बदलती है (theme, current user) | Context। Value बदलने पर हर consumer re-render होता है, इसलिए इसे छोटा रखिए |
| **Server data** (lists, details, caching, refetching) | TanStack Query या SWR, या Server Components में fetch (Next.js) |
| Global client state जो अक्सर बदलती है (editor, complex dashboard) | Zustand, Redux Toolkit या Jotai |
| Share करने लायक UI state (filters, tabs, pagination) | URL (`searchParams`) |

सबसे आम गलती है **server data** को हाथ से global client store में copy करना, और फिर caching, deduplication और invalidation को ख़राब तरीके से दोबारा implement करना।

## Next.js App Router

### Server बनाम Client Components

`app/` directory में **components default में Server Components होते हैं**। File के top पर `'use client'` एक **boundary** mark करता है: वह component और जो कुछ भी वह import करता है, सब Client Components बन जाते हैं।

| | Server Component (default) | Client Component (`'use client'`) |
|---|---|---|
| कहाँ चलता है | सिर्फ़ server पर (build time पर या हर request पर) | Server पर HTML में pre-render होता है, **फिर browser में hydrate होकर चलता है** |
| क्या कर सकता है | `async`/`await` से data fetching, सीधा DB access, secrets पढ़ना, भारी server-only libraries इस्तेमाल करना | `useState`, `useEffect`, event handlers, browser APIs (`window`, `localStorage`) |
| Browser को भेजा गया JS | Component के लिए ख़ुद **कुछ नहीं** | उसका code और dependencies |
| क्या नहीं कर सकता | State या effects वाले hooks, event handlers | Secrets पढ़ना, server-only modules import करना |

Composition rules:
- Server से client को pass किए गए props **serializable** होने चाहिए: कोई functions नहीं, सिवाय Server Actions के।
- एक Client Component किसी Server Component को *import* नहीं कर सकता, लेकिन **`children` के रूप में pass किए गए Server Component को render कर सकता है**। Tree का ज़्यादातर हिस्सा server पर रखने का यही तरीका है।
- `'use client'` को पूरे page पर नहीं, **नीचे leaves तक** धकेलिए (button, chat box)।

:::interview[Server Components बनाम Client Components?]
"Server Components सिर्फ़ server पर चलते हैं: ये async हो सकते हैं, database query कर सकते हैं या secrets सीधे पढ़ सकते हैं, और browser को कोई JavaScript नहीं भेजते, इसलिए data-heavy, non-interactive UI के लिए ये default हैं। Client Components, जो 'use client' से mark होते हैं, server पर pre-render तो होते हैं, लेकिन फिर browser में hydrate होते हैं, इसलिए वे state, effects और event handlers इस्तेमाल कर सकते हैं। मैं 'use client' boundary को जितना हो सके नीचे रखता हूँ, जैसे सिर्फ़ chat input और streaming message list, और server-rendered content को children के रूप में नीचे pass करता हूँ। Boundary पार करने वाले props serializable होने चाहिए, और कोई भी secret चीज़, जैसे LLM API keys, server side पर ही रहती है।"
:::

### Rendering strategies

| Strategy | HTML कब बनता है | App Router में कैसे मिलता है | किसके लिए अच्छा |
|---|---|---|---|
| **Static (SSG)** | Build time पर | जब route कोई request-time data इस्तेमाल नहीं करता, तब यही default है। Dynamic segments के लिए `generateStaticParams` | Docs, marketing, इस site जैसी markdown से बनी site |
| **Dynamic (SSR)** | हर request पर | `cookies()`, `headers()` या `searchParams` पढ़ना, uncached data, या `export const dynamic = 'force-dynamic'` | Personalized dashboards |
| **ISR** | Build पर, फिर background में regenerate होता है | `export const revalidate = 60`, या `revalidatePath` / `revalidateTag` से on demand | ऐसा content जो कभी-कभी बदलता है |
| **Streaming** | Shell तुरंत भेज दिया जाता है और धीमे हिस्से resolve होते ही stream होकर आते हैं | `loading.tsx` या `<Suspense>` boundaries | ऐसे pages जिनमें एक हिस्सा धीमा है, जैसे LLM summary |

Caching के defaults major versions के बीच बदलते रहे हैं (जैसे Next.js 15 ने default में `fetch` को cache करना बंद कर दिया), इसलिए caching को detail में समझाने से पहले अपने version के docs देख लीजिए।

Page को block किए बिना एक धीमे, LLM-backed हिस्से को stream करना:

```tsx
// app/interviews/[id]/page.tsx: a Server Component
import { Suspense } from 'react';

export default async function InterviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;              // Next.js 15+: params is a Promise
  const interview = await getInterview(id); // fast DB query: part of the shell
  return (
    <main>
      <h1>{interview.candidateName}</h1>
      <Suspense fallback={<p>Generating AI summary...</p>}>
        <AiSummary id={id} />
      </Suspense>
    </main>
  );
}

async function AiSummary({ id }: { id: string }) {
  const summary = await summarizeInterview(id); // slow LLM call: streams in when ready
  return <p>{summary}</p>;
}
```

### Hydration errors

**Hydration** का मतलब है React का server-rendered HTML से event handlers और state जोड़ना। React उम्मीद करता है कि client का पहला render server वाले render जैसा **बिल्कुल same markup** दे। जब ऐसा नहीं होता, तो "Text content does not match server-rendered HTML" या "Hydration failed" error आता है।

आम वजहें और fixes:
- **Render में non-deterministic values:** `Date.now()`, `Math.random()`, `new Date().toLocaleString()` (server का timezone और locale user से अलग होता है)। इन्हें mount के बाद `useEffect` में compute कीजिए, server से props के रूप में pass कीजिए, या किसी एक timestamp element पर `suppressHydrationWarning` लगाइए।
- **सिर्फ़ browser वाली branches:** `typeof window !== 'undefined' ? A : B` server पर B और client पर A render करता है। `useEffect` में set होने वाली state इस्तेमाल कीजिए, या component को सिर्फ़ client पर load कीजिए (Client Component के अंदर `ssr: false` के साथ `next/dynamic`)।
- **गलत HTML nesting:** `p` के अंदर `div`, या nested `a` tags। Browser HTML को "ठीक" कर देता है, इसलिए DOM फिर match नहीं करता।
- **Browser extensions** जो attributes inject करते हैं (password managers, Grammarly)। ये आमतौर पर harmless warnings होती हैं।

## LLM response को UI में stream करना

Users AI products को **time to first token** से judge करते हैं। पूरे answer के लिए 10 seconds इंतज़ार करने की बजाय tokens को generate होते ही stream कीजिए।

**Server: एक Next.js route handler** (API key server पर ही रहती है):

```ts
// app/api/chat/route.ts
import OpenAI from 'openai';

const openai = new OpenAI(); // reads OPENAI_API_KEY (never a NEXT_PUBLIC_ variable)

export async function POST(req: Request) {
  const { prompt } = await req.json();
  const completion = await openai.chat.completions.create({
    model: process.env.OPENAI_MODEL!,
    messages: [{ role: 'user', content: prompt }],
    stream: true,
  });

  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const chunk of completion) {
          const text = chunk.choices[0]?.delta?.content ?? '';
          if (text) controller.enqueue(encoder.encode(text));
        }
        controller.close();
      } catch (err) {
        controller.error(err);
      }
    },
    cancel() {
      completion.controller.abort(); // the browser went away: stop generating (and paying)
    },
  });

  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache' },
  });
}
```

**Client: stream को थोड़ा-थोड़ा करके पढ़िए:**

```tsx
'use client';
import { useRef, useState } from 'react';

export default function Chat() {
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  async function ask(prompt: string) {
    abortRef.current?.abort(); // cancel any previous stream
    const controller = new AbortController();
    abortRef.current = controller;
    setAnswer('');
    setBusy(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        // stream: true handles multi-byte characters split across chunks
        const text = decoder.decode(value, { stream: true });
        setAnswer((prev) => prev + text); // functional update: no stale closure
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') setAnswer((prev) => prev + '\n[stream failed]');
    } finally {
      if (abortRef.current === controller) setBusy(false);
    }
  }

  return (
    <div>
      <button onClick={() => ask('Explain the event loop in three sentences')} disabled={busy}>Ask</button>
      <button onClick={() => abortRef.current?.abort()} disabled={!busy}>Stop</button>
      <pre style={{ whiteSpace: 'pre-wrap' }}>{answer}</pre>
    </div>
  );
}
```

ध्यान दीजिए इस lesson के कितने concepts यहाँ दिखते हैं: `'use client'` क्योंकि यह state और handlers इस्तेमाल करता है; read loop के अंदर stale closures से बचने के लिए **functional state update**; Stop और पुरानी पड़ चुकी requests के लिए **AbortController**; और server का `cancel()`, ताकि tab बंद होने पर upstream LLM call भी रुक जाए।

**SSE (Server-Sent Events)** दूसरा आम format है: response `text/event-stream` होता है, और messages `data: ...` के रूप में frame होते हैं, जिनके बाद एक खाली line होती है। OpenAI और Anthropic APIs आपको यही भेजते हैं। Browser का built-in `EventSource` सिर्फ़ GET को support करता है, वो भी बिना custom headers के, इसलिए जो chat UIs prompt को POST करते हैं, वे आमतौर पर ऊपर की तरह `fetch` से stream पढ़ते हैं और `data:` lines को ख़ुद parse करते हैं। Vercel AI SDK जैसी libraries इस pattern को wrap कर देती हैं, लेकिन आपको इसे हाथ से लिखना आना चाहिए।

:::yourwork[Tern, Friday और आपके अपने UIs]
- **Tern interview platform:** live transcripts और AI responses एक second में कई बार update होते हैं। Check कीजिए कि state updates में functional `setState` इस्तेमाल हुआ था या नहीं (stale closures real-time apps का classic bug है), list items की keys stable थीं या नहीं, और WebSocket या LiveKit subscriptions effect cleanups में बंद किए गए थे या नहीं (dev में double connections इसका लक्षण है)।
- **Next.js boundaries:** Tern app की कौन-सी files `'use client'` थीं? क्या कोई provider SDK या key client bundle में leak हो सकती थी? यह बताने के लिए तैयार रहिए कि LLM call कहाँ थी: route handler में, server action में, या किसी अलग Node service में।
- **Friday / Promitly:** अगर responses stream होते हैं, तो क्या आप end to end समझा सकते हैं कि tokens provider से screen तक कैसे पहुँचते हैं, और जब user Stop दबाता है तब क्या होता है?
:::

## खुद को जाँचें

:::question[Sync code, setTimeout(0), resolved promise का then, और await के बाद के code का output order क्या है?]
पहले synchronous code, जिसमें async function का body उसके पहले await तक शामिल है। फिर queue के order में सारे microtasks: `.then` callbacks, `queueMicrotask`, और `await` के बाद के continuations। फिर `setTimeout(0)` जैसे macrotasks। इसलिए `.then` हमेशा `setTimeout(0)` से पहले चलता है, भले ही timeout पहले schedule हुआ हो।
:::

:::question[Microtasks बनाम macrotasks?]
Microtasks हैं promise reactions, await continuations, `queueMicrotask` और MutationObserver। हर बार stack खाली होने पर loop **पूरी** microtask queue drain करता है। Macrotasks हैं timers, I/O callbacks और UI events, और loop हर iteration में इनमें से **एक** उठाता है। क्योंकि microtasks पूरी तरह drain होते हैं, उनकी एक कभी न ख़त्म होने वाली chain timers, I/O और rendering को भूखा रख सकती है।
:::

:::question[Promise.all बनाम allSettled बनाम race बनाम any?]
`all` हर value के साथ resolve होता है, लेकिन पहली failure पर reject हो जाता है। `allSettled` सबका इंतज़ार करता है और हर एक का outcome बताता है, जो कई providers को fan out करके partial results रखने के लिए अच्छा है। `race` उसके साथ settle होता है जो सबसे पहले settle हो, success हो या failure, इसलिए इसे timeouts के लिए इस्तेमाल करते हैं। `any` पहली success के साथ resolve होता है और तभी reject होता है जब सब fail हों, जो hedged requests के लिए सही है।
:::

:::question[अगर Node single-threaded है, तो यह concurrency कैसे संभालता है, और libuv thread pool किसलिए है?]
JS एक thread पर चलता है, लेकिन network I/O libuv के ज़रिए OS के async APIs को सौंप दिया जाता है, इसलिए हज़ारों sockets एक साथ इंतज़ार करते हैं और उनके callbacks event loop के लिए queue हो जाते हैं। जिन operations का async OS support नहीं है, जैसे fs, dns.lookup, crypto hashing और zlib, वे libuv के thread pool पर चलते हैं (default में 4 threads)। CPU-heavy JS अब भी single thread को block करता है, इसलिए वह worker_threads में जाता है।
:::

:::question[React hooks को हर render में same order में call करना क्यों ज़रूरी है?]
React हर component की hook state को एक ordered list में रखता है और hooks को सिर्फ़ उनकी call position से पहचानता है। Condition या loop के अंदर का hook आगे के renders में positions खिसका देता है, जिससे hooks गलत state पढ़ते हैं। इसीलिए rules हैं: hooks सिर्फ़ components और custom hooks के top level पर। ESLint plugin इसे enforce करता है।
:::

:::question[useEffect में stale closure क्या है, और इसे कैसे ठीक करते हैं?]
कोई effect या callback उस render के props और state को capture करता है जिसमें वह बना था। अगर वह लंबे समय तक ज़िंदा रहता है (interval, subscription) और dependencies खाली या अधूरी हैं, तो वह पुरानी values ही पढ़ता रहता है, जैसे 1 पर अटका हुआ timer। इसे functional updates (`setX(prev => ...)`), सही dependencies, या latest value रखने वाले ref से ठीक कीजिए।
:::

:::question[useMemo और useCallback कब बेकार हैं?]
जब memoized value ऐसे child को जाती है जो `React.memo` में wrapped नहीं है (वह वैसे भी re-render होगा), जब बाकी props हर render पर वैसे भी नए objects हैं, या जब computation सस्ता है, क्योंकि memoization की अपनी cost होती है। ये expensive computations के लिए, और memoized children या effect dependencies के लिए identities stable रखने में फ़ायदेमंद हैं। React Compiler अब इसका बहुत सारा हिस्सा automate कर देता है।
:::

:::question[Lists में keys क्यों ज़रूरी हैं, और index क्यों नहीं इस्तेमाल करना चाहिए?]
Keys reconciliation को बताती हैं कि renders के पार कौन-सा item कौन-सा है, ताकि React सटीक तरीके से move, insert या delete कर सके और हर item की state सही item से जुड़ी रहे। Items insert, remove या reorder होने पर index keys बदल जाती हैं, जिससे बेवजह re-renders होते हैं और state (जैसे input text) गलत row से चिपक जाती है। Stable unique ID इस्तेमाल कीजिए।
:::

:::question[Hydration error क्या है और आमतौर पर इसकी वजह क्या होती है?]
Hydration React को server-rendered HTML से जोड़ता है, और इसके लिए ज़रूरी है कि client का पहला render server output से बिल्कुल match करे। Mismatch आते हैं non-deterministic values (dates, random numbers, locale formatting), `typeof window` branches, p के अंदर div जैसी गलत HTML nesting, और browser extensions से। इसे ठीक करने के लिए client-only values को effects में ले जाइए, उन्हें server से pass कीजिए, या उस हिस्से को सिर्फ़ client पर render कीजिए।
:::

:::question[आप LLM response को React UI में कैसे stream करेंगे?]
एक server route handler provider को `stream: true` के साथ call करता है और एक `ReadableStream` return करता है जो encoded text chunks enqueue करता है, और अगर client disconnect हो जाए तो `cancel()` में upstream call abort कर देता है। Client `fetch` call करता है, loop में `res.body.getReader()` पढ़ता है, `TextDecoder` (stream mode) से decode करता है, और functional state updates से text जोड़ता जाता है। Stop button के पीछे एक AbortController होता है। जब event types चाहिए हों, तो SSE framing इसका विकल्प है।
:::

## बोलकर बताइए

1. ऊपर वाली सात-line की output-order puzzle को बिना देखे समझाइए, और हर line के लिए queue का नाम बताइए।
2. किसी teammate को समझाइए कि उनका `setInterval` counter 1 पर क्यों अटका है, और दो fixes बताइए।
3. Server बनाम Client Components समझाइए, और बताइए कि LLM answers stream करने वाले chat page में आप `'use client'` boundary कहाँ रखेंगे।
