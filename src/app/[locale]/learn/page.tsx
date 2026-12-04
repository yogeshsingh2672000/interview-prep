import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { PageHeader, PHASE_COLOR } from '@/components/ui';
import { TaskProgress } from '@/components/ui/progress';
import { LessonCard } from '@/components/plan/LessonCard';
import { LessonsProgress } from '@/components/plan/LessonsProgress';
import { getIndex } from '@/lib/content';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('learn');
  return { title: t('title') };
}

export default async function LearnPage({ params }: PageProps<'/[locale]/learn'>) {
  const { locale } = await params;
  const t = await getTranslations('learn');
  const tc = await getTranslations('common');
  const index = getIndex(locale);
  const weekPhase = new Map(index.weeks.map((w) => [w.week, w.phase]));

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title={t('title')} subtitle={t('subtitle')}>
        <LessonsProgress slugs={index.lessons.map((l) => l.slug)} />
      </PageHeader>

      <div className="space-y-12">
        {index.phases.map((p) => {
          const weeks = index.weeks.filter((w) => w.phase === p.phase);
          const lessonsByWeek = weeks
            .map((w) => ({ w, lessons: index.lessons.filter((l) => l.week === w.week) }))
            .filter((g) => g.lessons.length > 0);
          if (!lessonsByWeek.length) return null;
          return (
            <section key={p.slug}>
              <div className="mb-4 flex items-baseline gap-3">
                <span className={`text-xs font-semibold uppercase tracking-wider ${PHASE_COLOR[p.phase]}`}>{tc('phase', { n: p.phase })}</span>
                <Link href={`/plan/phase/${p.phase}`} className="text-xl font-semibold tracking-tight text-ink hover:text-brand-ink">{p.title}</Link>
              </div>
              <div className="space-y-6">
                {lessonsByWeek.map(({ w, lessons }) => (
                  <div key={w.week}>
                    <div className="mb-2 flex items-center gap-3">
                      <Link href={`/plan/week/${w.week}`} className="text-sm font-medium text-ink-2 hover:text-ink">{tc('week', { n: w.week })} · {w.title}</Link>
                      <TaskProgress ids={w.tasks} className="w-24" />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {lessons.map((l) => <LessonCard key={l.slug} lesson={l} href={`/learn/${l.slug}`} doneKey={`lesson:${l.slug}`} />)}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
        {index.lessons.some((l) => !l.week || !weekPhase.has(l.week)) && (
          <section>
            <h2 className="mb-4 text-xl font-semibold">{t('general')}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {index.lessons.filter((l) => !l.week || !weekPhase.has(l.week)).map((l) => <LessonCard key={l.slug} lesson={l} href={`/learn/${l.slug}`} doneKey={`lesson:${l.slug}`} />)}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
