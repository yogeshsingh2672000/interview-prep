'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowRight, Flame, Repeat, Sparkles } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { activityByDate, countDone, localDate, setValue, streak, useHydrated, useProgress } from '@/lib/progress/store';
import { useDueCount } from '@/components/review/useDue';
import { Ring } from '@/components/ui';
import { cn } from '@/lib/cn';

export function DayRing({ ids }: { ids: string[] }) {
  const s = useProgress();
  const hydrated = useHydrated();
  const done = hydrated ? countDone(s, ids) : 0;
  const v = ids.length ? done / ids.length : 0;
  return (
    <Ring value={v} size={92} stroke={8}>
      <div>
        <div className="text-xl font-bold tabular-nums text-ink">{done}/{ids.length}</div>
      </div>
    </Ring>
  );
}

/** A small burst of confetti and a message when every task of the day is ticked. */
export function DayComplete({ ids }: { ids: string[] }) {
  const s = useProgress();
  const hydrated = useHydrated();
  const t = useTranslations('today');
  const all = hydrated && ids.length > 0 && countDone(s, ids) === ids.length;
  const bits = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => {
        const a = (i / 22) * Math.PI * 2;
        const r = 60 + (i % 5) * 18;
        return { dx: `${Math.cos(a) * r}px`, dy: `${Math.sin(a) * r}px`, c: ['#8b7cf6', '#34d399', '#fbbf24', '#fb7185', '#38bdf8'][i % 5], d: (i % 4) * 40 };
      }),
    [],
  );
  if (!all) return null;
  return (
    <div className="relative mt-5 flex items-center gap-3 overflow-visible rounded-2xl border border-ok/30 bg-ok/10 px-4 py-3 text-sm font-medium text-ok">
      <span className="relative grid size-8 place-items-center">
        <Sparkles className="size-5" />
        {bits.map((b, i) => (
          <span
            key={i}
            className="pointer-events-none absolute left-1/2 top-1/2 size-1.5 rounded-full"
            style={{ background: b.c, ['--dx' as string]: b.dx, ['--dy' as string]: b.dy, animation: `burst 900ms ease-out ${b.d}ms forwards` }}
          />
        ))}
      </span>
      {t('allDone')}
    </div>
  );
}

export function StreakCard() {
  const s = useProgress();
  const hydrated = useHydrated();
  const t = useTranslations('today');
  const tc = useTranslations('common');
  const st = hydrated ? streak(s) : { current: 0, best: 0, activeToday: false };
  const act = activityByDate(s);
  // Dates come from this device's clock, so they're only computed in the browser.
  const days = !hydrated ? Array.from({ length: 7 }, (_, i) => ({ iso: String(i), n: 0, label: '' })) : Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const iso = localDate(d);
    const dk = (['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const)[d.getDay()];
    return { iso, n: hydrated ? act.get(iso) ?? 0 : 0, label: tc(`daysShort.${dk}`) };
  });
  const lit = hydrated && st.activeToday;
  return (
    <div className={cn('rounded-3xl border p-5', lit ? 'border-flame/30 bg-gradient-to-br from-flame/[0.12] to-transparent' : 'border-line bg-surface/70')}>
      <div className="flex items-center gap-3">
        <Flame className={cn('size-9', lit ? 'fill-flame/40 text-flame' : 'text-faint')} />
        <div>
          <div className="text-2xl font-bold tabular-nums text-ink">{hydrated ? st.current : 0}</div>
          <div className="text-xs text-muted">{t('streak', { n: hydrated ? st.current : 0 })}{hydrated && st.best > 0 ? ` · ${t('best', { n: st.best })}` : ''}</div>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-7 gap-1.5">
        {days.map((d) => (
          <div key={d.iso} className="flex flex-col items-center gap-1">
            <span className={cn('h-8 w-full rounded-lg', d.n === 0 ? 'bg-surface-3' : d.n < 3 ? 'bg-flame/30' : d.n < 6 ? 'bg-flame/60' : 'bg-flame')} />
            <span className="text-[10px] text-muted">{d.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DueCard() {
  const due = useDueCount();
  const t = useTranslations('today');
  return (
    <Link href="/review" className={cn('group flex items-center gap-4 rounded-3xl border p-5 transition hover:-translate-y-0.5', due ? 'border-brand/35 bg-brand/[0.08]' : 'border-line bg-surface/70')}>
      <span className="grid size-11 place-items-center rounded-2xl bg-brand/20 text-brand-ink"><Repeat className="size-5" /></span>
      <div className="flex-1">
        <div className="font-semibold text-ink">{t('dueCards', { n: due })}</div>
        {due > 0 && <div className="text-sm text-brand-ink">{t('reviewNow')}</div>}
      </div>
      <ArrowRight className="size-4 text-muted transition group-hover:translate-x-0.5" />
    </Link>
  );
}

export function ExplainItBack() {
  const t = useTranslations('today');
  const s = useProgress();
  const [text, setText] = useState('');
  const [saved, setSaved] = useState(false);
  const hydrated = useHydrated();
  const today = hydrated ? localDate() : '';
  const todays = Object.entries(s)
    .filter(([k, e]) => k.startsWith('explain:') && e.v && (e.v as { date: string }).date === today)
    .map(([k, e]) => ({ k, text: (e.v as { text: string }).text }));
  const save = () => {
    const v = text.trim();
    if (!v) return;
    setValue(`explain:${Date.now()}`, { date: today, text: v });
    setText('');
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };
  return (
    <div className="rounded-3xl border border-line bg-surface/70 p-5">
      <div className="font-semibold text-ink">{t('explainTitle')}</div>
      <p className="mt-1 text-sm text-muted">{t('explainPrompt')}</p>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t('explainPlaceholder')}
          className="min-w-0 flex-1 rounded-xl border border-line bg-bg-2 px-3 py-2 text-sm text-ink placeholder:text-faint focus:border-brand/50 focus:outline-none"
        />
        <button type="submit" className="rounded-xl bg-surface-3 px-3 py-2 text-sm font-medium text-ink hover:bg-line">{saved ? t('saved') : t('save')}</button>
      </form>
      {todays.length > 0 && (
        <ul className="mt-3 space-y-1.5 text-sm text-ink-2">
          {todays.map((x) => <li key={x.k} className="rounded-lg bg-surface-2 px-3 py-1.5">{x.text}</li>)}
        </ul>
      )}
    </div>
  );
}
