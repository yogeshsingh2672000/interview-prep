'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { usePlan } from '@/components/providers/PlanContext';
import { localDate, useHydrated } from '@/lib/progress/store';
import { planPosition } from '@/lib/schedule';
import { cn } from '@/lib/cn';

function usePos() {
  const { start, weeks } = usePlan();
  const hydrated = useHydrated();
  return hydrated ? planPosition(start, weeks, localDate()) : null;
}

/** Wraps a day card; highlights it when it's today. */
export function DayFrame({ week, day, children }: { week: number; day: string; children: ReactNode }) {
  const pos = usePos();
  const t = useTranslations('plan');
  const isToday = !!pos && pos.status === 'during' && pos.week === week && pos.day === day;
  return (
    <section id={`day-${day}`} className={cn('relative scroll-mt-20 rounded-3xl border p-5 sm:p-6', isToday ? 'border-brand/50 bg-brand/[0.06] shadow-[0_0_0_4px_rgba(139,124,246,0.08)]' : 'border-line bg-surface/60')}>
      {isToday && <span className="absolute -top-2.5 right-5 rounded-full bg-brand px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">{t('current')}</span>}
      {children}
    </section>
  );
}

/** "Now" badge on a week card. */
export function NowBadge({ week }: { week: number }) {
  const pos = usePos();
  const t = useTranslations('plan');
  if (!pos || pos.status !== 'during' || pos.week !== week) return null;
  return <span className="rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">{t('current')}</span>;
}

/** Scrolls the week page to today's card on first load. */
export function ScrollToToday({ week }: { week: number }) {
  const pos = usePos();
  if (pos && pos.status === 'during' && pos.week === week && typeof window !== 'undefined' && !window.location.hash) {
    queueMicrotask(() => document.getElementById(`day-${pos.day}`)?.scrollIntoView({ block: 'start' }));
  }
  return null;
}
