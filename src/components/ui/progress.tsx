'use client';

import { useTranslations } from 'next-intl';
import { Check, CircleCheck } from 'lucide-react';
import { countDone, isDone, setValue, useHydrated, useProgress } from '@/lib/progress/store';
import { cn } from '@/lib/cn';
import { Bar, Ring } from './index';

/** Progress bar/ring for a set of checklist task ids. */
export function TaskProgress({ ids, variant = 'bar', size = 56, className, showText = false }: { ids: string[]; variant?: 'bar' | 'ring' | 'text'; size?: number; className?: string; showText?: boolean }) {
  const s = useProgress();
  const hydrated = useHydrated();
  const t = useTranslations('common');
  const done = hydrated ? countDone(s, ids) : 0;
  const v = ids.length ? done / ids.length : 0;
  if (variant === 'text') return <span className={className}>{t('of', { done, total: ids.length })}</span>;
  if (variant === 'ring')
    return (
      <Ring value={v} size={size} className={className}>
        <span className="text-xs font-semibold text-ink">{Math.round(v * 100)}%</span>
      </Ring>
    );
  return (
    <div className={className}>
      <Bar value={v} />
      {showText && <div className="mt-1.5 text-xs text-muted">{t('of', { done, total: ids.length })}</div>}
    </div>
  );
}

/** Tiny "done" tick for list rows (lessons, patterns, guides). */
export function DoneTick({ k, className }: { k: string; className?: string }) {
  const s = useProgress();
  const hydrated = useHydrated();
  if (!hydrated || !isDone(s, k)) return null;
  return <CircleCheck className={cn('size-5 shrink-0 text-ok', className)} aria-label="done" />;
}

/** "I've learnt this" button at the end of a lesson. */
export function CompleteButton({ k, label, doneLabel }: { k: string; label: string; doneLabel: string }) {
  const s = useProgress();
  const done = isDone(s, k);
  return (
    <button
      type="button"
      onClick={() => setValue(k, !done)}
      className={cn(
        'inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-[15px] font-semibold transition',
        done ? 'border border-ok/40 bg-ok/10 text-ok' : 'bg-gradient-to-r from-brand to-fuchsia-500 text-white shadow-lg shadow-brand/25 hover:brightness-110',
      )}
    >
      {done ? <CircleCheck className="tick-done size-5" /> : <Check className="size-5" />}
      {done ? doneLabel : label}
    </button>
  );
}
