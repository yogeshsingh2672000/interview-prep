import { Suspense } from 'react';
import { cookies } from 'next/headers';
import { io } from 'next/cache';
import { getTranslations } from 'next-intl/server';
import { ArrowRight, CalendarClock, Hammer, Mic, PartyPopper } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Markdown } from '@/components/md/Markdown';
import { PHASE_COLOR, SectionTitle } from '@/components/ui';
import { TaskProgress } from '@/components/ui/progress';
import { LessonCard } from '@/components/plan/LessonCard';
import { DayComplete, DayRing, DueCard, ExplainItBack, StreakCard } from '@/components/today/TodayWidgets';
import { getIndex, getManifest, getWeekDoc } from '@/lib/content';
import { planPosition, todayIn } from '@/lib/schedule';
import type { DayKey } from '@/lib/types';

export default function TodayPage({ params }: PageProps<'/[locale]'>) {
  return (
    <div className="mx-auto max-w-6xl">
      <Suspense fallback={<TodaySkeleton />}>
        <Today params={params} />
      </Suspense>
    </div>
  );
}

function TodaySkeleton() {
  return (
    <div className="animate-pulse space-y-6">
      <div className="h-10 w-72 rounded-xl bg-surface" />
      <div className="h-64 rounded-3xl bg-surface" />
    </div>
  );
}

async function Today({ params }: { params: PageProps<'/[locale]'>['params'] }) {
  const { locale } = await params;
  const jar = await cookies();
  await io(); // "today" is read at request time, from the visitor's clock and time zone
  const tz = decodeURIComponent(jar.get('tz')?.value ?? 'Asia/Kolkata');
  let zone = tz;
  let todayISO: string;
  try {
    todayISO = todayIn(zone);
  } catch {
    zone = 'Asia/Kolkata';
    todayISO = todayIn(zone);
  }
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: 'numeric', hourCycle: 'h23' }).format(new Date()));

  const t = await getTranslations('today');
  const tc = await getTranslations('common');
  const { plan } = getManifest();
  const index = getIndex(locale);
  const pos = planPosition(plan.start, plan.weeks, todayISO);
  const week = pos.status === 'before' ? 1 : pos.week;
  const day: DayKey = pos.status === 'before' ? 'mon' : pos.day;
  const entry = index.weeks.find((w) => w.week === week)!;
  const doc = getWeekDoc(locale, week);
  const section = doc?.sections.find((s) => s.key === day);
  const greeting = hour < 12 ? t('morning') : hour < 17 ? t('afternoon') : t('evening');
  const lessons = entry.lessons.map((slug) => index.lessons.find((l) => l.slug === slug)).filter(Boolean) as typeof index.lessons;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-6">
        <header className="animate-rise">
          <div className="text-sm text-muted">{greeting}</div>
          {pos.status === 'during' && (
            <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">
              {t('dayOf', { n: pos.dayNumber, total: pos.totalDays })}
            </h1>
          )}
          {pos.status === 'before' && (
            <>
              <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">{t('startsIn', { n: pos.daysUntilStart })}</h1>
              <p className="mt-2 text-ink-2">{t('startsMonday')}</p>
            </>
          )}
          {pos.status === 'after' && (
            <h1 className="mt-1 flex items-center gap-3 text-3xl font-semibold tracking-tight sm:text-4xl"><PartyPopper className="size-8 text-brand-ink" />{t('planDone')}</h1>
          )}
        </header>

        {pos.status !== 'after' && section && (
          <section className="animate-rise rounded-3xl border border-line bg-gradient-to-b from-surface-2/80 to-surface/60 p-5 shadow-[0_30px_80px_-50px_rgba(139,124,246,0.45)] sm:p-7">
            <div className="flex items-start gap-5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className={PHASE_COLOR[entry.phase]}>{tc('phase', { n: entry.phase })}</span>
                  <span className="text-faint">·</span>
                  <Link href={`/plan/week/${week}`} className="text-muted hover:text-ink">{tc('week', { n: week })} · {entry.title}</Link>
                </div>
                <h2 className="mt-2 flex items-center gap-2 text-2xl font-semibold tracking-tight text-ink">
                  {day === 'sat' && <Hammer className="size-5 text-p3" />}
                  {day === 'sun' && <Mic className="size-5 text-p2" />}
                  {pos.status === 'before' ? t('headStart') : `${t('todaysPlan')} · ${tc(`days.${day}`)}`}
                </h2>
                {entry.focus && <p className="mt-1 text-sm text-muted">{entry.focus}</p>}
              </div>
              <div className="hidden sm:block"><DayRing ids={section.tasks} /></div>
            </div>
            <div className="mt-5 border-t border-line/70 pt-4">
              <Markdown tree={section.body} className="max-w-none text-[1.02rem]" />
            </div>
            <DayComplete ids={section.tasks} />
          </section>
        )}

        {lessons.length > 0 && (
          <section>
            <SectionTitle action={<Link href={`/plan/week/${week}`} className="inline-flex items-center gap-1 text-sm text-brand-ink hover:text-ink">{t('openWeek')}<ArrowRight className="size-4" /></Link>}>
              {t('lessonsThisWeek')}
            </SectionTitle>
            <div className="grid gap-3 sm:grid-cols-2">
              {lessons.map((l) => <LessonCard key={l.slug} lesson={l} href={`/learn/${l.slug}`} doneKey={`lesson:${l.slug}`} />)}
            </div>
          </section>
        )}
      </div>

      <aside className="space-y-4">
        <StreakCard />
        <DueCard />
        <div className="rounded-3xl border border-line bg-surface/70 p-5">
          <div className="flex items-center gap-2 font-semibold text-ink"><CalendarClock className="size-4 text-brand-ink" />{t('thisWeek')}</div>
          <p className="mt-1 text-sm text-muted">{tc('week', { n: week })} · {entry.title}</p>
          <TaskProgress ids={entry.tasks} showText className="mt-3" />
          <div className="mt-4 border-t border-line/70 pt-4">
            <div className="text-xs text-muted">{t('progress')}</div>
            <TaskProgress ids={index.weeks.flatMap((w) => w.tasks)} showText className="mt-2" />
          </div>
        </div>
        <ExplainItBack />
      </aside>
    </div>
  );
}
