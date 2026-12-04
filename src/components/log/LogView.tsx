'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Trash2 } from 'lucide-react';
import { activityByDate, countDone, localDate, setValue, useHydrated, useProgress } from '@/lib/progress/store';
import { cn } from '@/lib/cn';

interface WeekRow { week: number; title: string; start: string; tasks: string[] }
interface LogEntry { hours?: string; mock?: string; gap?: string; next?: string }

/** GitHub-style activity heatmap covering the plan window plus the weeks before it. */
export function Heatmap({ start, weeks }: { start: string; weeks: number }) {
  const s = useProgress();
  const hydrated = useHydrated();
  const t = useTranslations('log');
  const act = activityByDate(s);
  if (!hydrated) return <div className="h-32 animate-pulse rounded-xl bg-surface-2" />;
  const first = new Date(start + 'T12:00:00');
  first.setDate(first.getDate() - 14);
  const cols = weeks + 2;
  const grid = Array.from({ length: cols }, (_, c) =>
    Array.from({ length: 7 }, (_, r) => {
      const d = new Date(first);
      d.setDate(d.getDate() + c * 7 + r);
      const iso = localDate(d);
      return { iso, n: hydrated ? act.get(iso) ?? 0 : 0, future: iso > localDate() };
    }),
  );
  const shade = (n: number, future: boolean) => (future ? 'bg-surface/40' : n === 0 ? 'bg-surface-3' : n < 3 ? 'bg-brand/30' : n < 6 ? 'bg-brand/60' : 'bg-brand');
  return (
    <div className="overflow-x-auto">
      <div className="flex gap-1">
        {grid.map((col, i) => (
          <div key={i} className="flex flex-col gap-1">
            {col.map((cell) => <span key={cell.iso} title={`${cell.iso}: ${cell.n}`} className={cn('size-3.5 rounded-[4px]', shade(cell.n, cell.future))} />)}
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-1.5 text-[11px] text-muted">
        {t('less')}
        {[0, 1, 4, 7].map((n) => <span key={n} className={cn('size-3 rounded-[3px]', shade(n, false))} />)}
        {t('more')}
      </div>
    </div>
  );
}

export function WeeklyLog({ rows }: { rows: WeekRow[] }) {
  const t = useTranslations('log');
  const tc = useTranslations('common');
  const s = useProgress();
  const hydrated = useHydrated();
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="divide-y divide-line/70 overflow-hidden rounded-2xl border border-line bg-surface/60">
      {rows.map((r) => {
        const log = (s[`log:w${r.week}`]?.v as LogEntry | undefined) ?? {};
        const done = hydrated ? countDone(s, r.tasks) : 0;
        const isOpen = open === r.week;
        const update = (patch: LogEntry) => setValue(`log:w${r.week}`, { ...log, ...patch });
        return (
          <div key={r.week}>
            <button type="button" onClick={() => setOpen(isOpen ? null : r.week)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2">
              <span className="w-10 text-xs font-semibold text-muted">{tc('weekShort', { n: r.week })}</span>
              <span className="min-w-0 flex-1 truncate text-sm text-ink">{r.title}</span>
              <span className="text-xs tabular-nums text-muted">{t('tasks')} {done}/{r.tasks.length}</span>
              {log.hours && <span className="text-xs tabular-nums text-muted">· {log.hours}h</span>}
              {log.mock && <span className="text-xs tabular-nums text-brand-ink">· {log.mock}/10</span>}
            </button>
            {isOpen && (
              <div className="grid gap-3 px-4 pb-4 sm:grid-cols-2">
                <Field label={t('hours')} value={log.hours} onSave={(v) => update({ hours: v })} type="number" />
                <Field label={t('mock')} value={log.mock} onSave={(v) => update({ mock: v })} type="number" />
                <Field label={t('gap')} value={log.gap} onSave={(v) => update({ gap: v })} multiline />
                <Field label={t('next')} value={log.next} onSave={(v) => update({ next: v })} multiline />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Field({ label, value, onSave, type, multiline }: { label: string; value?: string; onSave: (v: string) => void; type?: string; multiline?: boolean }) {
  const [v, setV] = useState<string | null>(null);
  const cls = 'w-full rounded-xl border border-line bg-bg-2 px-3 py-2 text-sm text-ink focus:border-brand/50 focus:outline-none';
  const commit = () => {
    if (v !== null && v !== (value ?? '')) onSave(v);
  };
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-muted">{label}</span>
      {multiline ? (
        <textarea rows={3} className={cls} value={v ?? value ?? ''} onChange={(e) => setV(e.target.value)} onBlur={commit} />
      ) : (
        <input type={type} inputMode={type === 'number' ? 'decimal' : undefined} className={cls} value={v ?? value ?? ''} onChange={(e) => setV(e.target.value)} onBlur={commit} />
      )}
    </label>
  );
}

export function ExplainList() {
  const t = useTranslations('log');
  const s = useProgress();
  const items = Object.entries(s)
    .filter(([k, e]) => k.startsWith('explain:') && e.v)
    .map(([k, e]) => ({ k, ...(e.v as { date: string; text: string }) }))
    .sort((a, b) => b.k.localeCompare(a.k));
  if (!items.length) return <p className="text-sm text-muted">{t('noExplain')}</p>;
  return (
    <ul className="space-y-2">
      {items.map((x) => (
        <li key={x.k} className="group flex items-start gap-3 rounded-xl border border-line bg-surface/60 px-4 py-2.5">
          <span className="shrink-0 pt-0.5 text-xs tabular-nums text-muted">{x.date}</span>
          <span className="flex-1 text-sm text-ink-2">{x.text}</span>
          <button type="button" onClick={() => setValue(x.k, null)} className="text-faint opacity-0 transition group-hover:opacity-100 hover:text-bad" aria-label={t('delete')}>
            <Trash2 className="size-4" />
          </button>
        </li>
      ))}
    </ul>
  );
}
