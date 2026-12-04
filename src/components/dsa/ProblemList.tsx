'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ChevronRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import type { Problem } from '@/lib/types';
import { useHydrated, useProgress, type ProblemStatus } from '@/lib/progress/store';
import { cn } from '@/lib/cn';
import { DIFF_COLOR, STATUS_DOT } from '@/components/md/ProblemChip';

type Filter = 'all' | 'todo' | 'redo' | 'help' | 'solved';

export function ProblemList({ problems, groupByWeek = false, filterable = false }: { problems: Problem[]; groupByWeek?: boolean; filterable?: boolean }) {
  const t = useTranslations('dsa');
  const tc = useTranslations('common');
  const s = useProgress();
  const hydrated = useHydrated();
  const [filter, setFilter] = useState<Filter>('all');
  const statusOf = (slug: string) => (hydrated ? ((s[`problem:${slug}`]?.v as ProblemStatus | undefined) ?? 'todo') : 'todo');

  const shown = problems.filter((p) => {
    if (filter === 'all') return true;
    const st = statusOf(p.slug);
    if (filter === 'todo') return st === 'todo' || st === 'attempted';
    return st === filter;
  });

  const groups = useMemo(() => {
    if (!groupByWeek) return [{ key: 'all', title: '', items: shown }];
    const m = new Map<string, Problem[]>();
    for (const p of shown) {
      const key = p.day === 'stretch' ? `stretch` : `w${p.week}`;
      m.set(key, [...(m.get(key) ?? []), p]);
    }
    const weekKeys = [...m.keys()].filter((k) => k !== 'stretch').sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
    const out = weekKeys.map((k) => ({ key: k, title: tc('week', { n: Number(k.slice(1)) }), items: m.get(k)! }));
    if (m.has('stretch')) out.push({ key: 'stretch', title: t('stretch'), items: m.get('stretch')! });
    return out;
  }, [shown, groupByWeek, t, tc]);

  const filters: Filter[] = ['all', 'todo', 'redo', 'help', 'solved'];

  return (
    <div>
      {filterable && (
        <div className="mb-4 flex flex-wrap gap-2">
          {filters.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={cn('rounded-full border px-3 py-1 text-sm transition', filter === f ? 'border-brand/50 bg-brand/15 text-ink' : 'border-line bg-surface text-muted hover:text-ink-2')}
            >
              {f === 'all' ? t('filterAll') : t(`status.${f}`)}
            </button>
          ))}
        </div>
      )}
      <div className="space-y-6">
        {groups.map((g) => (
          <div key={g.key}>
            {g.title && <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">{g.title}</div>}
            <ul className="divide-y divide-line/70 overflow-hidden rounded-2xl border border-line bg-surface/60">
              {g.items.map((p) => {
                const st = statusOf(p.slug);
                return (
                  <li key={p.slug}>
                    <Link href={`/dsa/problem/${p.slug}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-surface-2">
                      <span className={cn('size-2.5 shrink-0 rounded-full', STATUS_DOT[st])} title={t(`status.${st}`)} />
                      <span className="min-w-0 flex-1 truncate font-medium text-ink">{p.title}</span>
                      <span className="hidden text-xs text-muted sm:inline">{p.day === 'stretch' ? t('stretch') : t('scheduled', { week: p.week, day: tc(`daysShort.${p.day}`) })}</span>
                      <span className={cn('rounded-md border px-1.5 py-0.5 text-[11px] font-semibold', DIFF_COLOR[p.difficulty])}>{tc(`difficulty.${p.difficulty}`)}</span>
                      <ChevronRight className="size-4 text-faint" />
                    </Link>
                  </li>
                );
              })}
              {g.items.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted">—</li>}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DsaStats({ problems }: { problems: Problem[] }) {
  const t = useTranslations('dsa');
  const s = useProgress();
  const hydrated = useHydrated();
  const scheduled = problems.filter((p) => p.day !== 'stretch');
  let solved = 0;
  let redo = 0;
  let help = 0;
  if (hydrated) {
    for (const p of problems) {
      const st = s[`problem:${p.slug}`]?.v;
      if (st === 'solved') solved++;
      if (st === 'redo') redo++;
      if (st === 'help') help++;
    }
  }
  const items = [
    { label: t('status.solved'), n: solved, cls: 'text-ok' },
    { label: t('status.help'), n: help, cls: 'text-warn' },
    { label: t('status.redo'), n: redo, cls: 'text-flame' },
    { label: t('problems'), n: scheduled.length, cls: 'text-ink' },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map((i) => (
        <div key={i.label} className="rounded-2xl border border-line bg-surface/70 px-4 py-3">
          <div className={cn('text-2xl font-semibold tabular-nums', i.cls)}>{i.n}</div>
          <div className="text-xs text-muted">{i.label}</div>
        </div>
      ))}
    </div>
  );
}
