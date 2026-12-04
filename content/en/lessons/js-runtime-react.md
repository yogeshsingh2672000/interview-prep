---
title: JS Runtime, React and Next.js Rendering
summary: Explain the event loop down to microtask ordering, reason about promises, closures and this, and describe how React and the Next.js App Router render, including streaming an LLM response into the UI.
week: 5
order: 4
minutes: 40
tags: [javascript, nodejs, react, nextjs, event-loop, streaming]
---

## The JavaScript runtime in one picture

JavaScript runs your code on **one thread with one call stack**. It still handles thousands of concurrent network requests, because the slow work (timers, network, disk) is done **outside** JavaScript by the host (the browser's Web APIs, or Node's **libuv**), and the results come back as **callbacks in queues**.

```mermaid
flowchart LR
    CS["Call stack: runs JS"] -->|"starts async work"| H["Host: Web APIs or libuv (timers, network, fs)"]
    H -->|"callback ready"| MQ["Macrotask queue: timers, I/O, UI events"]
    CS -->|"promise settles or await"| MI["Microtask queue: promise reactions"]
    EL["Event loop"] -->|"1. stack empty, so drain ALL microtasks"| MI
    EL -->|"2. then run ONE macrotask"| MQ
```

The loop, in words:
1. Run the current script or task until the **call stack is empty**. JS never interrupts running code: this is **run-to-completion**.
2. Run **every** microtask, including microtasks queued by other microtasks, until the microtask queue is empty.
3. (Browser) Render if needed.
4. Take **one** macrotask (a timer callback, an I/O callback, a click handler) and go back to step 1.

| Queue | What goes there |
|---|---|
| **Microtasks** | `.then`/`.catch`/`.finally` callbacks, code after an `await`, `queueMicrotask`, MutationObserver |
| **Macrotasks** (tasks) | `setTimeout`/`setInterval`, I/O callbacks, UI events, `MessageChannel`, Node's `setImmediate` |

::video{id="8aGhZQkoFbQ" title="What the heck is the event loop anyway? — Philip Roberts, JSConf EU"}

## "What's the output order?"

The classic interview question:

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

Why:
- **1, 5, 7** are synchronous. Note that an `async` function runs **synchronously up to its first `await`**, so 5 prints before 7.
- `setTimeout(..., 0)` doesn't mean "now". It means "queue a **macrotask** after at least 0 ms". It has to wait for all microtasks.
- **3, 4, 6** are microtasks, run in the order they were queued: the `.then` was queued first, then `queueMicrotask`, then the continuation after `await null`.
- **2** runs last, as the next macrotask.

Node adds two of its own: `process.nextTick` callbacks run **before** promise microtasks, and `setImmediate` runs in the "check" phase after I/O. In the main module, the order of `setTimeout(0)` vs `setImmediate` isn't guaranteed. Inside an I/O callback, `setImmediate` always comes first.

:::warning[Microtasks can starve the loop]
Because the loop drains **all** microtasks before moving on, a promise chain that keeps queuing more microtasks (or a giant synchronous loop) blocks timers, I/O and rendering. In the browser, the page freezes. In Node, every request stalls.
:::

::video{id="eiC58R16hb8" title="JavaScript Visualized - Event Loop, Web APIs, (Micro)task Queue — Lydia Hallie"}

## Promises and async/await

A **promise** is an object representing a future value. It's *pending*, then settles exactly once as *fulfilled* (with a value) or *rejected* (with a reason). `async/await` is syntax over promises: an `async` function **always returns a promise**, and `await p` pauses that function (not the thread) until `p` settles, then resumes it as a microtask.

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

:::warning[Accidental sequential awaits]
```ts
for (const doc of docs) await embed(doc);        // sequential: N x latency
await Promise.all(docs.map((doc) => embed(doc))); // concurrent: about 1 x latency
```
The second form is much faster, but for hundreds of LLM or embedding calls you must **cap concurrency** (a small pool or a library like p-limit), or you'll hit rate limits.
:::

### The combinators

| Combinator | Fulfils when | Rejects when | Typical use |
|---|---|---|---|
| `Promise.all` | **all** fulfil (array of values) | the **first** rejection (the others keep running, results discarded) | Every result is required |
| `Promise.allSettled` | **all** settle (array of `{status, value}` or `{status, reason}`) | Never | Fan out to several providers and keep what succeeded |
| `Promise.race` | the **first to settle**, fulfilled or rejected | the first to settle was a rejection | Timeouts (though the loser keeps running) |
| `Promise.any` | the **first to fulfil** | **all** reject (`AggregateError`) | Hedged requests: fastest successful provider wins |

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

## Closures, and the loop-variable gotcha

A **closure** is a function plus the variables it captured from the scope where it was **created**. They're everywhere: event handlers, callbacks, React hooks, factories.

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

The classic gotcha:

```js
for (var i = 0; i < 3; i++) setTimeout(() => console.log('var', i)); // var 3, var 3, var 3
for (let j = 0; j < 3; j++) setTimeout(() => console.log('let', j)); // let 0, let 1, let 2
```

`var` is function-scoped, so there's **one** `i`, shared by all three callbacks, and by the time they run, it's 3. `let` is block-scoped, so each iteration gets a **fresh** binding. (Python's late-binding lambdas in [Python runtime](lesson:python-runtime) are the same bug.) React's **stale closure** problem, below, is this idea again.

## `this` binding

`this` is decided by **how a function is called**, not where it's defined, except for arrow functions.

| Call style | `this` is |
|---|---|
| `obj.method()` | `obj` |
| `fn()` (plain call) | `undefined` in strict mode, ES modules and class bodies (`globalThis` in old sloppy scripts) |
| `fn.call(x)`, `fn.apply(x)`, `fn.bind(x)()` | `x` |
| `new Fn()` | The newly created object |
| Arrow function | Inherited from the enclosing scope (lexical), and can't be rebound |

```js
class Uploader {
  constructor() { this.count = 0; }
  onChunk() { this.count++; }
}
const u = new Uploader();
const cb = u.onChunk;
cb(); // TypeError: Cannot read properties of undefined (reading 'count')
```

Passing `u.onChunk` as a callback detaches it from `u`. Fixes: `u.onChunk.bind(u)`, `() => u.onChunk()`, or define it as an arrow-function class field (`onChunk = () => { this.count++; }`).

## Node.js specifics

- **Your JS runs on one thread.** libuv handles I/O. Network sockets use the OS's async mechanisms (epoll, kqueue, IOCP), so they don't need threads.
- **libuv's thread pool** (default **4** threads, set with `UV_THREADPOOL_SIZE`) runs work that has no async OS API: `fs` operations, `dns.lookup`, `crypto.pbkdf2`/`scrypt`, `zlib`. Four slow `pbkdf2` hashes can therefore delay *file reads* elsewhere in the app.
- **Never block the main thread.** A synchronous CPU-heavy call (a huge `JSON.parse`, sync crypto, image processing, tokenizing a big document) stalls *every* request. Move it to `worker_threads`, a separate service, or a queue.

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

**Streams** process data in chunks with **backpressure**: a fast producer pauses when the consumer can't keep up, so memory stays flat. Use `pipeline`, which wires up backpressure and error handling and cleans up on failure:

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

:::interview[Explain the event loop.]
"JavaScript runs on a single thread with one call stack, and code runs to completion without being interrupted. Slow operations like timers, network and file I/O are handed to the host, meaning the browser's Web APIs or libuv in Node, and their callbacks are queued when ready. Whenever the call stack empties, the event loop first drains the whole microtask queue (promise reactions and code after `await`), then takes one macrotask, like a timer or I/O callback, and repeats. That's why a resolved promise's `.then` runs before a `setTimeout(0)`. The practical consequence: never block the thread with CPU-heavy synchronous work. In Node I move that to worker threads, and I keep everything else async."
:::

## React's rendering model

"Rendering" in React means **calling your components to work out what the UI should be**. It isn't the same as updating the DOM.

```mermaid
flowchart LR
    T["Trigger: first mount, setState, parent re-render, context change"] --> R["Render phase: call components, get a new element tree"]
    R --> D["Reconcile: diff against the previous tree"]
    D --> C["Commit phase: apply minimal DOM changes, run layout effects"]
    C --> P["Browser paints"]
    P --> E["useEffect callbacks run"]
```

- **Render phase:** must be **pure**: same props and state give the same output, with no side effects. React may run it more than once or throw it away (concurrent rendering). In development, StrictMode deliberately renders twice to catch impurity.
- **Commit phase:** React applies the minimal set of DOM mutations, then runs layout effects (synchronously, before paint), and after paint runs `useEffect`s.
- **What triggers a re-render:** the component's state changes, its **parent** re-renders (by default, children re-render even if their props didn't change), or a context it reads changes.

### Reconciliation and keys

To diff efficiently, React assumes: **different element type, different subtree** (throw it away and rebuild), and **in a list, `key` identifies items across renders**.

```tsx
{messages.map((m) => <ChatMessage key={m.id} message={m} />)}   // stable identity: correct
{messages.map((m, i) => <ChatMessage key={i} message={m} />)}   // breaks on insert, delete or reorder
```

With index keys, inserting at the top makes React think *every* item changed. Worse, component state (an expanded panel, an input's text) sticks to the **position**, not the item. Use a stable ID. A changing `key` is also a deliberate trick for **resetting** a component's state: `<Editor key={documentId} />`.

## Hooks: the rules and why they exist

1. **Only call hooks at the top level**: never inside conditions, loops or nested functions.
2. **Only call hooks from React function components or custom hooks.**

**Why:** React doesn't know your hooks by name. It stores each component's hook state in an **ordered list** and matches hooks to state **by call order**. If a hook is called conditionally, the order shifts on the next render, and every later hook reads someone else's state.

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

The `eslint-plugin-react-hooks` rules catch these mistakes, along with missing effect dependencies. Keep them on.

## useEffect pitfalls

`useEffect` is for **synchronizing with something outside React**: subscriptions, timers, WebSockets, manual DOM APIs, fetching on the client. Most bugs come from forgetting that **each render has its own props, state and closures**.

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

**2. Dependencies that change on every render.** Objects, arrays and functions created during render are **new each time**, so an effect depending on them runs after every render, and if it sets state, you get an infinite loop. Depend on primitives (`[model, temperature]`), or memoize the object.

**3. Race conditions when fetching.** If `id` changes quickly, an older, slower response can arrive last and overwrite the newer one. Cancel it in the cleanup:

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

**4. Effects for derived data.** `useEffect(() => setFullName(first + ' ' + last), [first, last])` causes an extra render and a moment of wrong UI. Just compute it during render: `const fullName = first + ' ' + last`.

**5. Missing cleanup.** Subscriptions, intervals and sockets must be torn down in the returned function. In development, StrictMode runs effects as mount, unmount, mount to expose missing cleanups. If your WebSocket connects twice in dev, that's the reason, and your cleanup is what fixes it.

## Memoization: memo, useMemo, useCallback

| Tool | What it caches | Helps when |
|---|---|---|
| `React.memo(Component)` | Skips re-rendering a component if its props are shallow-equal | A child is expensive and its parent re-renders often with the same props |
| `useMemo(fn, deps)` | A computed **value** | The computation is genuinely expensive, or a stable object identity is needed by a memoized child or an effect dependency |
| `useCallback(fn, deps)` | A **function's identity** | Passing callbacks to a `memo`'d child, or using them in effect dependencies |

**When they're useless:** `useCallback` on a function passed to a child that **isn't** wrapped in `memo` (the child re-renders anyway); `memo` on a component whose props are new objects every render; `useMemo` around cheap arithmetic (the bookkeeping costs more than it saves). Measure with the React Profiler first. The **React Compiler** can now insert most of this memoization automatically, which is where the ecosystem is heading.

## Choosing where state lives

| Kind of state | Good default |
|---|---|
| Local UI state (open/closed, input text) | `useState` / `useReducer` in the component |
| Shared by a subtree, changes rarely (theme, current user) | Context. Every consumer re-renders when the value changes, so keep it small |
| **Server data** (lists, details, caching, refetching) | TanStack Query or SWR, or fetch in Server Components (Next.js) |
| Global client state that changes often (an editor, a complex dashboard) | Zustand, Redux Toolkit or Jotai |
| Shareable UI state (filters, tabs, pagination) | The URL (`searchParams`) |

The most common mistake is copying **server data** into a global client store by hand, and then re-implementing caching, deduplication and invalidation badly.

## Next.js App Router

### Server vs Client Components

In the `app/` directory, **components are Server Components by default**. `'use client'` at the top of a file marks a **boundary**: that component and everything it imports become Client Components.

| | Server Component (default) | Client Component (`'use client'`) |
|---|---|---|
| Where it runs | Only on the server (at build time or per request) | Pre-rendered to HTML on the server, **then hydrated and run in the browser** |
| Can do | `async`/`await` data fetching, direct DB access, read secrets, use heavy server-only libraries | `useState`, `useEffect`, event handlers, browser APIs (`window`, `localStorage`) |
| JS sent to the browser | **None** for the component itself | Its code and dependencies |
| Can't do | Hooks with state or effects, event handlers | Read secrets, import server-only modules |

Composition rules:
- Props passed from server to client must be **serializable**: no functions, except Server Actions.
- A Client Component can't *import* a Server Component, but it **can render one passed as `children`**. That's how you keep most of the tree on the server.
- Push `'use client'` **down to the leaves** (the button, the chat box), not the whole page.

:::interview[Server Components vs Client Components?]
"Server Components run only on the server: they can be async, query the database or read secrets directly, and they ship no JavaScript to the browser, so they're the default for data-heavy, non-interactive UI. Client Components, marked with 'use client', are still pre-rendered on the server but then hydrate in the browser, so they can use state, effects and event handlers. I keep the 'use client' boundary as low as possible, for example only the chat input and the streaming message list, and pass server-rendered content down as children. Props crossing the boundary must be serializable, and anything secret, like LLM API keys, stays on the server side."
:::

### Rendering strategies

| Strategy | When the HTML is produced | How you get it in the App Router | Good for |
|---|---|---|---|
| **Static (SSG)** | At build time | The default when a route uses no request-time data. `generateStaticParams` for dynamic segments | Docs, marketing, a markdown-built site like this one |
| **Dynamic (SSR)** | On every request | Reading `cookies()`, `headers()` or `searchParams`, uncached data, or `export const dynamic = 'force-dynamic'` | Personalized dashboards |
| **ISR** | At build, then regenerated in the background | `export const revalidate = 60`, or on demand with `revalidatePath` / `revalidateTag` | Content that changes occasionally |
| **Streaming** | The shell is sent immediately and slow parts stream in as they resolve | `loading.tsx` or `<Suspense>` boundaries | Pages with one slow section, like an LLM summary |

Caching defaults have changed between major versions (for example, Next.js 15 stopped caching `fetch` by default), so check the docs for your version before explaining caching in detail.

Streaming a slow LLM-backed section without blocking the page:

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

**Hydration** is React attaching event handlers and state to server-rendered HTML. It expects the client's first render to produce **exactly the same markup** as the server's. When it doesn't, you get "Text content does not match server-rendered HTML" or "Hydration failed".

Common causes and fixes:
- **Non-deterministic values in render:** `Date.now()`, `Math.random()`, `new Date().toLocaleString()` (the server's timezone and locale differ from the user's). Compute them in `useEffect` after mount, pass them from the server as props, or use `suppressHydrationWarning` on a single timestamp element.
- **Browser-only branches:** `typeof window !== 'undefined' ? A : B` renders B on the server and A on the client. Use state set in `useEffect`, or load the component client-only (`next/dynamic` with `ssr: false`, inside a Client Component).
- **Invalid HTML nesting:** a `div` inside a `p`, or nested `a` tags. The browser "fixes" the HTML, so the DOM no longer matches.
- **Browser extensions** that inject attributes (password managers, Grammarly). These are usually harmless warnings.

## Streaming an LLM response into the UI

Users judge AI products by **time to first token**. Stream tokens as they're generated instead of waiting 10 seconds for the full answer.

**Server: a Next.js route handler** (the API key stays on the server):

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

**Client: read the stream incrementally:**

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

Notice how many concepts from this lesson show up: `'use client'` because it uses state and handlers; a **functional state update** to avoid stale closures inside the read loop; **AbortController** for Stop and for superseded requests; and the server's `cancel()`, so a closed tab stops the upstream LLM call.

**SSE (Server-Sent Events)** is the other common format: the response is `text/event-stream`, with messages framed as `data: ...` followed by a blank line. That's what the OpenAI and Anthropic APIs send you. The browser's built-in `EventSource` only supports GET without custom headers, so chat UIs that POST a prompt usually read the stream with `fetch` as above and parse the `data:` lines themselves. Libraries like the Vercel AI SDK wrap this pattern, but you should be able to write it by hand.

:::yourwork[Tern, Friday and your own UIs]
- **Tern interview platform:** live transcripts and AI responses update many times a second. Check whether state updates used functional `setState` (stale closures are a classic real-time bug), whether list items had stable keys, and whether WebSocket or LiveKit subscriptions were cleaned up in effect cleanups (double connections in dev are the symptom).
- **Next.js boundaries:** which files in the Tern app were `'use client'`? Could any provider SDK or key have leaked into a client bundle? Be ready to say where the LLM call lived: a route handler, a server action, or a separate Node service.
- **Friday / Promitly:** if responses stream, can you explain end to end how tokens get from the provider to the screen, and what happens when the user presses Stop?
:::

## Check yourself

:::question[What is the output order of sync code, setTimeout(0), a resolved promise's then, and code after await?]
Synchronous code first, including an async function's body up to its first await. Then all microtasks in queue order: `.then` callbacks, `queueMicrotask`, and continuations after `await`. Then macrotasks like `setTimeout(0)`. So a `.then` always beats `setTimeout(0)`, even though the timeout was scheduled first.
:::

:::question[Microtasks vs macrotasks?]
Microtasks are promise reactions, await continuations, `queueMicrotask` and MutationObserver. The loop drains the **entire** microtask queue every time the stack empties. Macrotasks are timers, I/O callbacks and UI events, and the loop takes **one** per iteration. Because microtasks drain completely, an endless chain of them can starve timers, I/O and rendering.
:::

:::question[Promise.all vs allSettled vs race vs any?]
`all` resolves with every value but rejects on the first failure. `allSettled` waits for everything and reports each outcome, which is good for fanning out to several providers and keeping partial results. `race` settles with whichever settles first, success or failure, so it's used for timeouts. `any` resolves with the first success and only rejects if all fail, which suits hedged requests.
:::

:::question[If Node is single-threaded, how does it handle concurrency, and what's the libuv thread pool for?]
JS runs on one thread, but network I/O is delegated to the OS's async APIs through libuv, so thousands of sockets wait concurrently and their callbacks are queued for the event loop. Operations without async OS support, like fs, dns.lookup, crypto hashing and zlib, run on libuv's thread pool (4 threads by default). CPU-heavy JS still blocks the single thread, so it goes to worker_threads.
:::

:::question[Why do React hooks have to be called in the same order every render?]
React stores each component's hook state in an ordered list and identifies hooks purely by call position. A conditional or looped hook shifts the positions on later renders, so hooks read the wrong state. Hence the rules: hooks only at the top level of components and custom hooks. The ESLint plugin enforces this.
:::

:::question[What's a stale closure in useEffect, and how do you fix it?]
An effect or callback captures the props and state of the render it was created in. If it lives on (an interval, a subscription) with empty or missing dependencies, it keeps reading old values, like a timer stuck at 1. Fix it with functional updates (`setX(prev => ...)`), correct dependencies, or a ref holding the latest value.
:::

:::question[When are useMemo and useCallback pointless?]
When the memoized value goes to a child that isn't wrapped in `React.memo` (it re-renders anyway), when other props are new objects each render anyway, or when the computation is cheap, since memoization has its own cost. They pay off for expensive computations and for keeping identities stable for memoized children or effect dependencies. The React Compiler now automates much of this.
:::

:::question[Why are keys important in lists, and why not use the index?]
Keys tell reconciliation which item is which across renders, so React can move, insert or delete precisely and keep each item's state attached to the right item. Index keys change when items are inserted, removed or reordered, causing unnecessary re-renders and state (like input text) sticking to the wrong row. Use a stable unique ID.
:::

:::question[What's a hydration error and what typically causes it?]
Hydration attaches React to server-rendered HTML, and it requires the client's first render to match the server output exactly. Mismatches come from non-deterministic values (dates, random numbers, locale formatting), `typeof window` branches, invalid HTML nesting like a div inside a p, and browser extensions. Fix it by moving client-only values into effects, passing them from the server, or rendering that piece client-only.
:::

:::question[How would you stream an LLM response to a React UI?]
A server route handler calls the provider with `stream: true` and returns a `ReadableStream` that enqueues encoded text chunks, aborting the upstream call in `cancel()` if the client disconnects. The client calls `fetch`, reads `res.body.getReader()` in a loop, decodes with `TextDecoder` (stream mode), and appends with functional state updates. An AbortController powers the Stop button. SSE framing is the alternative when you need event types.
:::

## Say it out loud

1. Talk through the seven-line output-order puzzle above without looking, naming the queue for each line.
2. Explain to a teammate why their `setInterval` counter is stuck at 1, and give two fixes.
3. Explain Server vs Client Components and where you'd put the `'use client'` boundary in a chat page that streams LLM answers.
