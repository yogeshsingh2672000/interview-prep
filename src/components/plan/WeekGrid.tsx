import { getFormatter, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import type { WeekEntry } from '@/lib/types';
import { TaskProgress } from '@/components/ui/progress';
import { NowBadge } from './TodayMarks';
import { PHASE_BG } from '@/components/ui';
import { parseISODate } from '@/lib/schedule';

export async function WeekGrid({ weeks }: { weeks: WeekEntry[] }) {
  const tc = await getTranslations('common');
  const format = await getFormatter();
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {weeks.map((w) => (
        <Link key={w.week} href={`/plan/week/${w.week}`} className="group relative overflow-hidden rounded-2xl border border-line bg-surface/70 p-4 transition hover:-translate-y-0.5 hover:border-line-2 hover:bg-surface-2">
          <span className={`absolute inset-y-0 left-0 w-1 ${PHASE_BG[w.phase]}`} />
          <div className="flex items-center justify-between gap-2 pl-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">{tc('week', { n: w.week })}</span>
            <NowBadge week={w.week} />
          </div>
          <div className="mt-1 pl-1.5 font-medium text-ink">{w.title}</div>
          <div className="mt-0.5 pl-1.5 text-xs text-muted">{format.dateTime(parseISODate(w.start), { day: 'numeric', month: 'short', timeZone: 'UTC' })}</div>
          <TaskProgress ids={w.tasks} className="mt-3 pl-1.5" />
        </Link>
      ))}
    </div>
  );
}
