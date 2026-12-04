import { Suspense } from 'react';
import { PageSkeleton } from '@/components/ui/Skeleton';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getFormatter, getTranslations } from 'next-intl/server';
import { ArrowLeft, ArrowRight, Hammer, Mic } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Markdown } from '@/components/md/Markdown';
import { PageHeader, SectionTitle, PHASE_COLOR } from '@/components/ui';
import { TranslationBanner } from '@/components/ui/TranslationBanner';
import { TaskProgress } from '@/components/ui/progress';
import { DayFrame, ScrollToToday } from '@/components/plan/TodayMarks';
import { LessonCard } from '@/components/plan/LessonCard';
import { getIndex, getManifest, getWeekDoc } from '@/lib/content';
import { parseISODate, weekDates } from '@/lib/schedule';

export function generateStaticParams() {
  return getIndex('en').weeks.map((w) => ({ week: String(w.week) }));
}

export async function generateMetadata({ params }: PageProps<'/[locale]/plan/week/[week]'>): Promise<Metadata> {
  const { locale, week } = await params;
  const t = await getTranslations('common');
  const doc = getWeekDoc(locale, Number(week));
  return { title: doc ? `${t('week', { n: Number(week) })} · ${String(doc.meta.title)}` : 'Week' };
}

async function WeekPageContent({ params }: PageProps<'/[locale]/plan/week/[week]'>) {
  const { locale, week: weekParam } = await params;
  const week = Number(weekParam);
  const doc = getWeekDoc(locale, week);
  if (!doc) notFound();
  const t = await getTranslations('plan');
  const tc = await getTranslations('common');
  const tt = await getTranslations('today');
  const format = await getFormatter();
  const index = getIndex(locale);
  const entry = index.weeks.find((w) => w.week === week)!;
  const { plan } = getManifest();
  const { start, end } = weekDates(plan.start, week);
  const d = (iso: string) => format.dateTime(parseISODate(iso), { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const lessons = entry.lessons.map((slug) => index.lessons.find((l) => l.slug === slug)).filter(Boolean) as typeof index.lessons;
  const intro = doc.sections.find((s) => s.key === 'intro');
  const days = doc.sections.filter((s) => ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].includes(s.key));
  const done = doc.sections.find((s) => s.key === 'done');
  const phase = Number(doc.meta.phase);

  return (
    <div className="mx-auto max-w-4xl">
      <ScrollToToday week={week} />
      <PageHeader
        eyebrow={
          <>
            <Link href={`/plan/phase/${phase}`} className={`${PHASE_COLOR[phase]} hover:brightness-125`}>{tc('phase', { n: phase })}</Link>
            <span className="text-faint">·</span>
            <span>{tc('week', { n: week })}</span>
            <span className="text-faint">·</span>
            <span>{t('dates', { start: d(start), end: d(end) })}</span>
          </>
        }
        title={String(doc.meta.title)}
        subtitle={doc.meta.focus ? String(doc.meta.focus) : undefined}
      >
        <div className="mt-5 max-w-sm">
          <TaskProgress ids={entry.tasks} showText />
        </div>
      </PageHeader>

      <TranslationBanner fallback={doc.fallback} outdated={doc.outdated} />

      {intro && intro.body.children.length > 0 && <Markdown tree={intro.body} className="mb-8" />}

      {lessons.length > 0 && (
        <section className="mb-10">
          <SectionTitle>{t('lessons')}</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2">
            {lessons.map((l) => <LessonCard key={l.slug} lesson={l} href={`/learn/${l.slug}`} doneKey={`lesson:${l.slug}`} />)}
          </div>
        </section>
      )}

      <div className="space-y-5">
        {days.map((s) => (
          <DayFrame key={s.key} week={week} day={s.key}>
            <div className="mb-1 flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-lg font-semibold text-ink">
                {s.key === 'sat' && <Hammer className="size-4 text-p3" />}
                {s.key === 'sun' && <Mic className="size-4 text-p2" />}
                {tc(`days.${s.key}`)}
                {s.label && <span className="text-sm font-normal text-muted">· {s.label === 'Build' ? tt('build') : s.label === 'Mock' ? tt('mock') : s.label}</span>}
              </h2>
              <TaskProgress ids={s.tasks} variant="text" className="text-xs text-muted" />
            </div>
            <Markdown tree={s.body} className="max-w-none" />
          </DayFrame>
        ))}
      </div>

      {done && (
        <section className="mt-8 rounded-3xl border border-ok/25 bg-ok/[0.04] p-5 sm:p-6">
          <h2 className="mb-1 text-lg font-semibold text-ok">{t('doneWhen')}</h2>
          <Markdown tree={done.body} className="max-w-none" />
        </section>
      )}

      <nav className="mt-10 flex items-center justify-between gap-3">
        {week > 1 ? (
          <Link href={`/plan/week/${week - 1}`} className="inline-flex items-center gap-2 rounded-2xl border border-line bg-surface/70 px-4 py-2.5 text-sm text-ink-2 hover:text-ink"><ArrowLeft className="size-4" />{t('prevWeek')}</Link>
        ) : <span />}
        {week < plan.weeks && (
          <Link href={`/plan/week/${week + 1}`} className="inline-flex items-center gap-2 rounded-2xl border border-line bg-surface/70 px-4 py-2.5 text-sm text-ink-2 hover:text-ink">{t('nextWeek')}<ArrowRight className="size-4" /></Link>
        )}
      </nav>
    </div>
  );
}

// Params are read inside Suspense so client navigations show a skeleton instantly (every path is prerendered anyway).
export default function WeekPage(props: PageProps<'/[locale]/plan/week/[week]'>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <WeekPageContent {...props} />
    </Suspense>
  );
}
