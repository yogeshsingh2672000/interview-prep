'use client';

import { useSyncExternalStore } from 'react';
import { absorb, getState, onLocalChange, type State } from './store';

/**
 * Cloud sync: on load, pull the server copy and merge it in; after local changes, push (debounced); when the
 * tab regains focus, pull again. The server merges too, so two devices never overwrite each other.
 * Without cloud storage configured, everything stays in this browser and status is 'local'.
 */
export type SyncStatus = 'local' | 'syncing' | 'synced' | 'error' | 'offline';

let status: SyncStatus = 'local';
let enabled = false;
let started = false;
let pushTimer: ReturnType<typeof setTimeout> | null = null;
let lastPull = 0;
const listeners = new Set<() => void>();

function setStatus(s: SyncStatus) {
  status = s;
  listeners.forEach((l) => l());
}

async function pull() {
  if (!enabled) return;
  lastPull = Date.now();
  try {
    setStatus('syncing');
    const res = await fetch('/api/sync', { cache: 'no-store' });
    if (!res.ok) throw new Error(String(res.status));
    const data = (await res.json()) as { enabled: boolean; state?: State };
    if (data.state) absorb(data.state);
    setStatus('synced');
  } catch {
    setStatus(navigator.onLine ? 'error' : 'offline');
  }
}

async function push() {
  if (!enabled) return;
  try {
    setStatus('syncing');
    const res = await fetch('/api/sync', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ state: getState() }),
    });
    if (!res.ok) throw new Error(String(res.status));
    const data = (await res.json()) as { state?: State };
    if (data.state) absorb(data.state);
    setStatus('synced');
  } catch {
    setStatus(navigator.onLine ? 'error' : 'offline');
  }
}

export async function startSync() {
  if (started || typeof window === 'undefined') return;
  started = true;
  try {
    const res = await fetch('/api/sync', { cache: 'no-store' });
    if (res.ok) {
      const data = (await res.json()) as { enabled: boolean; state?: State };
      enabled = data.enabled;
      if (enabled) {
        if (data.state) absorb(data.state);
        setStatus('synced');
        await push(); // send anything recorded on this device while offline
      }
    }
  } catch {
    /* offline or no server: stay local */
  }
  onLocalChange(() => {
    if (!enabled) return;
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(push, 1500);
  });
  const refresh = () => {
    if (document.visibilityState === 'visible' && Date.now() - lastPull > 20_000) pull();
  };
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('focus', refresh);
  window.addEventListener('online', () => pull());
}

export function syncNow() {
  return enabled ? push() : Promise.resolve();
}

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => status,
    () => 'local' as SyncStatus,
  );
}
