'use client';

import { usePlan, type CardMeta } from '@/components/providers/PlanContext';
import { isCardDue, isDone, localDate, useHydrated, useProgress, type CardState, type State } from '@/lib/progress/store';
import { planPosition } from '@/lib/schedule';

/** The plan week you're in today, by this device's calendar (1 before the start; the last week after the end). */
export function useCurrentWeek(): number {
  const { start, weeks } = usePlan();
  const hydrated = useHydrated();
  if (!hydrated) return 1;
  return planPosition(start, weeks, localDate()).week;
}

/** Cards in your deck: lessons scheduled up to the current week, plus any lesson you've marked complete. */
export function deckFor(cards: CardMeta[], s: State, week: number, all = false): CardMeta[] {
  if (all) return cards;
  return cards.filter((c) => (c.week !== null && c.week <= week) || isDone(s, `${c.type === 'dsa' ? 'pattern' : c.type === 'guides' ? 'guide' : 'lesson'}:${c.slug}`));
}

export function useDueCount(): number {
  const { cards } = usePlan();
  const s = useProgress();
  const week = useCurrentWeek();
  const hydrated = useHydrated();
  if (!hydrated) return 0;
  const today = localDate();
  return deckFor(cards, s, week).filter((c) => isCardDue(s[`card:${c.id}`]?.v as CardState | undefined, today)).length;
}
