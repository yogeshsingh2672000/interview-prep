'use client';

import { useSyncExternalStore } from 'react';
import { mergeStates, type State } from './merge';

export { mergeStates };
export type { Entry, State } from './merge';

/**
 * Progress lives in one key–value map, saved to localStorage on every change and (when cloud sync is
 * configured) merged across devices. Every entry carries the time it was last changed; merging keeps the
 * newest entry per key, except `activity:*` counters, which keep the larger count.
 *
 * Keys:
 *   task:<id>        boolean            a checklist item (week tasks, guide checklists)
 *   lesson:<slug>    boolean            lesson marked complete
 *   pattern:<slug>   boolean            DSA pattern lesson marked complete
 *   guide:<slug>     boolean            guide marked complete
 *   problem:<slug>   'solved' | 'help' | 'redo' | 'attempted'
 *   pnote:<slug>     string             notes on a problem
 *   card:<id>        { box, due, n }    flashcard (Leitner box 1–5, next due date)
 *   log:w<NN>        { hours, mock, gap, next }   weekly log
 *   explain:<ts>     { date, text } | null        "explain it back" line from work
 *   activity:<date>  number             actions done that day (streak + heatmap)
 */
const LS_KEY = 'prepos:v1';
const EMPTY: State = Object.freeze({}) as State;

let state: State = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();
let changeHook: (() => void) | null = null;

function load() {
  if (loaded || typeof window === 'undefined') return;
  loaded = true;
  try {
    state = JSON.parse(localStorage.getItem(LS_KEY) || '{}') as State;
  } catch {
    state = {};
  }
  window.addEventListener('storage', (e) => {
    if (e.key !== LS_KEY || !e.newValue) return;
    try {
      state = JSON.parse(e.newValue) as State;
      emit();
    } catch {
      /* ignore */
    }
  });
}

function emit() {
  listeners.forEach((l) => l());
}

function persist() {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(state));
  } catch {
    /* storage full or private mode: progress still works for this session */
  }
}

export function subscribe(listener: () => void) {
  load();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getState(): State {
  load();
  return state;
}

export function localDate(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function countsAsActivity(key: string, v: unknown): boolean {
  if (v === null || v === undefined || v === false || v === '') return false;
  return /^(task|lesson|pattern|guide|problem|card|log|explain):/.test(key);
}

export function setValue(key: string, v: unknown) {
  load();
  const t = Date.now();
  const next: State = { ...state, [key]: { v, t } };
  if (countsAsActivity(key, v)) {
    const ak = `activity:${localDate()}`;
    next[ak] = { v: Number(next[ak]?.v ?? 0) + 1, t };
  }
  state = next;
  persist();
  emit();
  changeHook?.();
}

/** Merge state from another device (or an imported file). Does not trigger a push back. */
export function absorb(remote: State) {
  load();
  const merged = mergeStates(state, remote);
  if (JSON.stringify(merged) === JSON.stringify(state)) return;
  state = merged;
  persist();
  emit();
}

export function resetAll() {
  state = {};
  persist();
  emit();
  changeHook?.();
}

export function onLocalChange(hook: (() => void) | null) {
  changeHook = hook;
}

// ---------- hooks ----------
export function useProgress(): State {
  return useSyncExternalStore(subscribe, getState, () => EMPTY);
}

export function useValue<T>(key: string): T | undefined {
  const s = useProgress();
  return s[key]?.v as T | undefined;
}

/** True once the component is running in the browser with real progress loaded (avoids hydration flashes). */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

// ---------- derived helpers ----------
export function isDone(s: State, key: string): boolean {
  return s[key]?.v === true;
}

export function countDone(s: State, taskIds: string[]): number {
  let n = 0;
  for (const id of taskIds) if (s[`task:${id}`]?.v === true) n++;
  return n;
}

export function activityByDate(s: State): Map<string, number> {
  const m = new Map<string, number>();
  for (const [k, e] of Object.entries(s)) {
    if (k.startsWith('activity:')) m.set(k.slice(9), Number(e.v) || 0);
  }
  return m;
}

export function streak(s: State, today = localDate()): { current: number; best: number; activeToday: boolean } {
  const act = activityByDate(s);
  const has = (iso: string) => (act.get(iso) ?? 0) > 0;
  const prev = (iso: string) => {
    const d = new Date(iso + 'T12:00:00');
    d.setDate(d.getDate() - 1);
    return localDate(d);
  };
  const activeToday = has(today);
  let cur = 0;
  let day = activeToday ? today : prev(today);
  while (has(day)) {
    cur++;
    day = prev(day);
  }
  // best streak over all recorded days
  const days = [...act.keys()].filter((d) => has(d)).sort();
  let best = 0;
  let run = 0;
  let last = '';
  for (const d of days) {
    run = last && prev(d) === last ? run + 1 : 1;
    best = Math.max(best, run);
    last = d;
  }
  return { current: cur, best: Math.max(best, cur), activeToday };
}

export type ProblemStatus = 'solved' | 'help' | 'redo' | 'attempted';

export interface CardState { box: number; due: string; n: number }
const INTERVALS = [0, 1, 2, 4, 8, 16]; // days until next review, by box

export function reviewCard(id: string, prev: CardState | undefined, knewIt: boolean) {
  const box = knewIt ? Math.min((prev?.box ?? 0) + 1, 5) : 1;
  const d = new Date();
  d.setDate(d.getDate() + INTERVALS[box]);
  setValue(`card:${id}`, { box, due: localDate(d), n: (prev?.n ?? 0) + 1 } satisfies CardState);
}

export function isCardDue(c: CardState | undefined, today = localDate()): boolean {
  return !c || c.due <= today;
}
