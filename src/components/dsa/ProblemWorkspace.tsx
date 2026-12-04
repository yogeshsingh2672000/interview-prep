'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ExternalLink, Lock, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import type { Problem } from '@/lib/types';
import { setValue, useValue, type ProblemStatus } from '@/lib/progress/store';
import { cn } from '@/lib/cn';
import { VideoEmbed } from '@/components/md/VideoEmbed';
import { STATUS_DOT } from '@/components/md/ProblemChip';

const LIMIT = 25 * 60;

function fmt(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * The practice loop for one problem: open LeetCode, run the 25-minute timer, then unlock NeetCode's solution
 * video here, set your status and keep notes. The timer survives reloads (its start time is saved locally).
 */
export function ProblemWorkspace({ problem }: { problem: Problem }) {
  const t = useTranslations('dsa');
  const tm = useTranslations('md');
  const status = useValue<ProblemStatus>(`problem:${problem.slug}`);
  const unlocked = useValue<boolean>(`unlock:${problem.slug}`) === true;
  const savedNote = useValue<string>(`pnote:${problem.slug}`) ?? '';
  const [note, setNote] = useState<string | null>(null);

  // timer: persisted per problem in sessionStorage so a refresh doesn't lose it
  const tkey = `timer:${problem.slug}`;
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const startedAt = useRef<number | null>(null);
  const base = useRef(0);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(tkey);
      if (raw) {
        const { base: b, startedAt: st } = JSON.parse(raw) as { base: number; startedAt: number | null };
        base.current = b;
        startedAt.current = st;
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setRunning(st !== null);
        setElapsed(b + (st ? Math.floor((Date.now() - st) / 1000) : 0));
      }
    } catch {
      /* ignore */
    }
  }, [tkey]);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const e = base.current + Math.floor((Date.now() - (startedAt.current ?? Date.now())) / 1000);
      setElapsed(e);
      if (e >= LIMIT) {
        setRunning(false);
        base.current = LIMIT;
        startedAt.current = null;
        sessionStorage.setItem(tkey, JSON.stringify({ base: LIMIT, startedAt: null }));
        if (status === undefined) setValue(`problem:${problem.slug}`, 'attempted');
        setValue(`unlock:${problem.slug}`, true);
        if ('vibrate' in navigator) navigator.vibrate?.(200);
      }
    }, 500);
    return () => clearInterval(id);
  }, [running, tkey, problem.slug, status]);

  const persist = () => sessionStorage.setItem(tkey, JSON.stringify({ base: base.current, startedAt: startedAt.current }));
  const start = () => {
    startedAt.current = Date.now();
    setRunning(true);
    persist();
    if (!status) setValue(`problem:${problem.slug}`, 'attempted');
  };
  const pause = () => {
    base.current = elapsed;
    startedAt.current = null;
    setRunning(false);
    persist();
  };
  const reset = () => {
    base.current = 0;
    startedAt.current = null;
    setElapsed(0);
    setRunning(false);
    sessionStorage.removeItem(tkey);
  };

  const remaining = Math.max(0, LIMIT - elapsed);
  const pct = Math.min(1, elapsed / LIMIT);
  const statuses: ProblemStatus[] = ['solved', 'help', 'redo'];

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-6">
        {/* Step 1 + 2: LeetCode and timer */}
        <div className="rounded-3xl border border-line bg-surface/70 p-5 sm:p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="relative grid size-28 shrink-0 place-items-center self-center">
              <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
                <circle cx="50" cy="50" r="44" fill="none" stroke="var(--color-surface-3)" strokeWidth="7" />
                <circle
                  cx="50" cy="50" r="44" fill="none" strokeWidth="7" strokeLinecap="round"
                  stroke={remaining === 0 ? 'var(--color-ok)' : 'var(--color-brand)'}
                  strokeDasharray={2 * Math.PI * 44}
                  strokeDashoffset={2 * Math.PI * 44 * (1 - pct)}
                  style={{ transition: 'stroke-dashoffset 500ms linear' }}
                />
              </svg>
              <div className="text-center">
                <div className="font-mono text-2xl font-semibold tabular-nums text-ink">{fmt(remaining)}</div>
                <div className="text-[11px] text-muted">{t('timer')}</div>
              </div>
            </div>
            <div className="flex flex-1 flex-col gap-3">
              <a
                href={problem.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => { if (!running && elapsed === 0) start(); }}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-3 font-semibold text-black shadow-lg shadow-orange-500/20 transition hover:brightness-110"
              >
                {t('openLeetcode')} <ExternalLink className="size-4" />
              </a>
              <div className="flex gap-2">
                {!running ? (
                  <button type="button" onClick={start} disabled={remaining === 0} className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-line bg-surface-2 px-4 py-2.5 text-sm font-medium text-ink transition hover:border-brand/50 disabled:opacity-50">
                    {elapsed === 0 ? <Timer className="size-4" /> : <Play className="size-4" />}
                    {elapsed === 0 ? t('startTimer') : t('resume')}
                  </button>
                ) : (
                  <button type="button" onClick={pause} className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-line bg-surface-2 px-4 py-2.5 text-sm font-medium text-ink">
                    <Pause className="size-4" /> {t('pause')}
                  </button>
                )}
                <button type="button" onClick={reset} className="grid size-11 place-items-center rounded-2xl border border-line bg-surface-2 text-muted hover:text-ink" aria-label={t('reset')}>
                  <RotateCcw className="size-4" />
                </button>
              </div>
            </div>
          </div>
          {remaining === 0 && <p className="mt-4 rounded-xl bg-ok/10 px-3 py-2 text-sm text-ok">{t('timeUp')}</p>}
        </div>

        {/* Step 3: solution video, locked until the attempt */}
        <div>
          <div className="mb-2 text-sm font-semibold text-ink-2">{t('solutionVideo')}</div>
          {unlocked ? (
            <VideoEmbed id={problem.video} title={problem.title} playLabel={tm('playVideo')} />
          ) : (
            <div className="relative grid aspect-video place-items-center overflow-hidden rounded-2xl border border-dashed border-line-2 bg-surface/60 p-6 text-center">
              <div className="max-w-sm">
                <Lock className="mx-auto mb-3 size-8 text-muted" />
                <p className="text-ink-2">{t('videoLocked')}</p>
                <button type="button" onClick={() => setValue(`unlock:${problem.slug}`, true)} className="mt-4 rounded-xl border border-line bg-surface-2 px-4 py-2 text-sm text-ink-2 transition hover:border-brand/50 hover:text-ink">
                  {t('unlockNow')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Step 4: status + notes */}
      <div className="space-y-5">
        <div className="rounded-3xl border border-line bg-surface/70 p-5">
          <div className="mb-3 text-sm font-semibold text-ink-2">{t('statusHint')}</div>
          <div className="grid gap-2">
            {statuses.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setValue(`problem:${problem.slug}`, status === st ? 'attempted' : st)}
                className={cn('flex items-center gap-3 rounded-2xl border px-4 py-3 text-left text-sm font-medium transition', status === st ? 'border-brand/50 bg-brand/10 text-ink' : 'border-line bg-surface-2 text-ink-2 hover:border-line-2')}
              >
                <span className={cn('size-2.5 rounded-full', STATUS_DOT[st])} />
                {t(`status.${st}`)}
              </button>
            ))}
          </div>
        </div>
        <div className="rounded-3xl border border-line bg-surface/70 p-5">
          <label htmlFor="pnote" className="mb-2 block text-sm font-semibold text-ink-2">{t('notes')}</label>
          <textarea
            id="pnote"
            rows={6}
            value={note ?? savedNote}
            onChange={(e) => setNote(e.target.value)}
            onBlur={() => { if (note !== null && note !== savedNote) setValue(`pnote:${problem.slug}`, note); }}
            placeholder={t('notesPlaceholder')}
            className="w-full resize-y rounded-2xl border border-line bg-bg-2 px-3 py-2.5 text-sm text-ink placeholder:text-faint focus:border-brand/50 focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}
