'use client';

import { useTranslations } from 'next-intl';
import { Flame } from 'lucide-react';
import { streak, useHydrated, useProgress } from '@/lib/progress/store';
import { cn } from '@/lib/cn';
import { useDueCount } from '@/components/review/useDue';

export function StreakBadge({ compact = false }: { compact?: boolean }) {
  const s = useProgress();
  const hydrated = useHydrated();
  const t = useTranslations('today');
  const st = hydrated ? streak(s) : { current: 0, best: 0, activeToday: false };
  const n = hydrated ? st.current : 0;
  const lit = hydrated && st.activeToday;
  if (compact) {
    return (
      <span className={cn('flex h-9 items-center gap-1 rounded-xl border px-2.5 text-sm font-semibold', lit ? 'border-flame/40 bg-flame/10 text-flame' : 'border-line bg-surface text-muted')}>
        <Flame className={cn('size-4', lit && 'fill-flame/40')} />
        {n}
      </span>
    );
  }
  return (
    <div className={cn('flex items-center gap-2.5 rounded-2xl border px-3 py-2.5', lit ? 'border-flame/35 bg-flame/[0.08]' : 'border-line bg-surface')}>
      <Flame className={cn('size-5', lit ? 'fill-flame/40 text-flame' : 'text-muted')} />
      <div className="leading-tight">
        <div className={cn('text-sm font-semibold', lit ? 'text-flame' : 'text-ink-2')}>{t('streak', { n })}</div>
        {hydrated && st.best > 0 && <div className="text-xs text-muted">{t('best', { n: st.best })}</div>}
      </div>
    </div>
  );
}

export function DueBadge() {
  const due = useDueCount();
  if (!due) return null;
  return <span className="rounded-full bg-brand px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">{due > 99 ? '99+' : due}</span>;
}
