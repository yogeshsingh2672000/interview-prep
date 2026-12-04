/** Shared by the browser store and the sync API: newest entry per key wins; activity counters keep the max. */
export type Entry = { v: unknown; t: number };
export type State = Record<string, Entry>;

export function mergeStates(a: State, b: State): State {
  const out: State = { ...a };
  for (const [k, e] of Object.entries(b)) {
    if (!e || typeof e !== 'object' || typeof e.t !== 'number') continue;
    const cur = out[k];
    if (!cur) out[k] = e;
    else if (k.startsWith('activity:')) out[k] = { v: Math.max(Number(cur.v) || 0, Number(e.v) || 0), t: Math.max(cur.t, e.t) };
    else if (e.t > cur.t) out[k] = e;
  }
  return out;
}
