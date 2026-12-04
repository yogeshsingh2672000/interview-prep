import { DAY_KEYS, type DayKey } from './types';

/** Calendar maths for the plan. Shared by server and client; all dates are local calendar dates (YYYY-MM-DD). */

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function toISODate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Today's date (YYYY-MM-DD) in an IANA time zone. */
export function todayIn(timeZone: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function addDays(iso: string, n: number): string {
  const d = parseISODate(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toISODate(d);
}

export function daysBetween(fromISO: string, toISO: string): number {
  return Math.round((parseISODate(toISO).getTime() - parseISODate(fromISO).getTime()) / 86_400_000);
}

export function dayKeyOf(iso: string): DayKey {
  const dow = parseISODate(iso).getUTCDay(); // 0 = Sunday
  return DAY_KEYS[(dow + 6) % 7];
}

export interface PlanPosition {
  status: 'before' | 'during' | 'after';
  /** 1-based plan day (1..weeks*7) while the plan runs */
  dayNumber: number;
  totalDays: number;
  week: number; // 1..weeks while running; 1 before; last week after
  day: DayKey;
  daysUntilStart: number;
}

export function planPosition(startISO: string, weeks: number, todayISO: string): PlanPosition {
  const totalDays = weeks * 7;
  const diff = daysBetween(startISO, todayISO);
  const day = dayKeyOf(todayISO);
  if (diff < 0) return { status: 'before', dayNumber: 0, totalDays, week: 1, day, daysUntilStart: -diff };
  if (diff >= totalDays) return { status: 'after', dayNumber: totalDays, totalDays, week: weeks, day, daysUntilStart: 0 };
  return { status: 'during', dayNumber: diff + 1, totalDays, week: Math.floor(diff / 7) + 1, day, daysUntilStart: 0 };
}

export function weekDates(startISO: string, week: number): { start: string; end: string } {
  const start = addDays(startISO, (week - 1) * 7);
  return { start, end: addDays(start, 6) };
}
