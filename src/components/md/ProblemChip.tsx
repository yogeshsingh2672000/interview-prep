'use client';

import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import { useValue, type ProblemStatus } from '@/lib/progress/store';
import { cn } from '@/lib/cn';

export const DIFF_COLOR: Record<string, string> = {
  Easy: 'text-ok bg-ok/10 border-ok/25',
  Medium: 'text-warn bg-warn/10 border-warn/25',
  Hard: 'text-bad bg-bad/10 border-bad/25',
};

export const STATUS_DOT: Record<ProblemStatus | 'todo', string> = {
  todo: 'bg-line-2',
  attempted: 'bg-info',
  solved: 'bg-ok',
  help: 'bg-warn',
  redo: 'bg-flame',
};

/** Inline link to a DSA problem page, showing its difficulty and your status. */
export function ProblemChip({ slug, difficulty, children }: { slug: string; difficulty?: string; children: ReactNode }) {
  const status = useValue<ProblemStatus>(`problem:${slug}`) ?? 'todo';
  return (
    <Link href={`/dsa/problem/${slug}`} className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-2 py-0.5 align-baseline text-[0.95em] font-medium text-ink no-underline transition hover:border-brand/50 hover:bg-surface-3">
      <span className={cn('size-2 rounded-full', STATUS_DOT[status])} aria-hidden />
      {children}
      {difficulty && <span className={cn('rounded border px-1 text-[0.7em] font-semibold uppercase tracking-wide', DIFF_COLOR[difficulty])}>{difficulty[0]}</span>}
    </Link>
  );
}
