'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { PartyPopper, RotateCcw, Check } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { usePlan } from '@/components/providers/PlanContext';
import { isCardDue, localDate, reviewCard, useHydrated, useProgress, type CardState } from '@/lib/progress/store';
import { cn } from '@/lib/cn';
import { deckFor, useCurrentWeek } from './useDue';

export interface FlashCard {
  id: string;
  q: string;
  title: string;
  href: string;
  answer: ReactNode;
}

/**
 * Spaced repetition (Leitner boxes 1–5: review again in 1, 2, 4, 8, 16 days). "I knew it" moves a card up a box,
 * "Again" sends it back to box 1. Your deck is every lesson up to the current plan week, plus anything you've
 * marked complete.
 */
export function Flashcards({ cards }: { cards: FlashCard[] }) {
  const t = useTranslations('review');
  const s = useProgress();
  const hydrated = useHydrated();
  const { cards: meta } = usePlan();
  const week = useCurrentWeek();
  const [scope, setScope] = useState<'plan' | 'all'>('plan');
  const [revealed, setRevealed] = useState(false);
  const [doneToday, setDoneToday] = useState(0);
  const [ahead, setAhead] = useState(false);

  const today = hydrated ? localDate() : '';
  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const deck = hydrated ? deckFor(meta, s, week, scope === 'all') : [];
  const due = deck.filter((c) => isCardDue(s[`card:${c.id}`]?.v as CardState | undefined, today));
  const queue = (ahead && due.length === 0 ? [...deck].sort((a, b) => String((s[`card:${a.id}`]?.v as CardState | undefined)?.due ?? '').localeCompare(String((s[`card:${b.id}`]?.v as CardState | undefined)?.due ?? ''))) : due)
    .map((c) => byId.get(c.id))
    .filter(Boolean) as FlashCard[];
  const current = queue[0];
  const cstate = current ? (s[`card:${current.id}`]?.v as CardState | undefined) : undefined;

  const answer = (knew: boolean) => {
    if (!current) return;
    reviewCard(current.id, cstate, knew);
    setRevealed(false);
    setDoneToday((n) => n + 1);
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-ink-2">
          <span className="font-semibold text-ink">{t('due', { n: due.length })}</span>
          {doneToday > 0 && <span className="ml-2 text-muted">· {t('progress', { done: doneToday })}</span>}
        </div>
        <div className="flex rounded-xl border border-line bg-surface p-1 text-sm">
          {(['plan', 'all'] as const).map((k) => (
            <button key={k} type="button" onClick={() => setScope(k)} className={cn('rounded-lg px-3 py-1 transition', scope === k ? 'bg-surface-3 text-ink' : 'text-muted hover:text-ink-2')}>
              {k === 'plan' ? t('scopeStarted') : t('scopeAll')}
            </button>
          ))}
        </div>
      </div>

      {!hydrated ? (
        <div className="h-72 animate-pulse rounded-3xl bg-surface" />
      ) : current ? (
        <div key={current.id} className="animate-rise">
          <div className="relative overflow-hidden rounded-3xl border border-line bg-gradient-to-b from-surface-2 to-surface p-6 shadow-[0_30px_80px_-40px_rgba(139,124,246,0.35)] sm:p-8">
            <div className="mb-4 flex items-center justify-between gap-3 text-xs text-muted">
              <Link href={current.href} className="truncate hover:text-ink">{t('from', { title: current.title })}</Link>
              <span className="shrink-0 rounded-full border border-line px-2 py-0.5">{t('box', { n: cstate?.box ?? 0 })}</span>
            </div>
            <p className="text-balance text-xl font-semibold leading-snug text-ink sm:text-2xl">{current.q}</p>
            {revealed ? (
              <div className="reading prose prose-invert mt-6 max-w-none border-t border-line pt-5">{current.answer}</div>
            ) : (
              <button type="button" onClick={() => setRevealed(true)} className="mt-8 w-full rounded-2xl border border-dashed border-line-2 py-4 text-ink-2 transition hover:border-brand/50 hover:text-ink">
                {t('showAnswer')}
              </button>
            )}
          </div>
          {revealed && (
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button type="button" onClick={() => answer(false)} className="flex items-center justify-center gap-2 rounded-2xl border border-flame/40 bg-flame/10 py-3.5 font-semibold text-flame transition hover:bg-flame/15">
                <RotateCcw className="size-4" /> {t('again')}
              </button>
              <button type="button" onClick={() => answer(true)} className="flex items-center justify-center gap-2 rounded-2xl border border-ok/40 bg-ok/10 py-3.5 font-semibold text-ok transition hover:bg-ok/15">
                <Check className="size-4" /> {t('knewIt')}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid place-items-center rounded-3xl border border-line bg-surface/60 px-6 py-16 text-center">
          <PartyPopper className="mb-4 size-10 text-brand-ink" />
          <p className="max-w-sm text-ink-2">{t('caughtUp')}</p>
          {deck.length > 0 && (
            <button type="button" onClick={() => setAhead(true)} className="mt-6 rounded-xl border border-line bg-surface-2 px-4 py-2 text-sm text-ink-2 hover:text-ink">
              {t('studyAhead')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
