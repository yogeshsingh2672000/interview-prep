import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { Markdown } from '@/components/md/Markdown';
import { PageHeader, SectionTitle, PHASE_SOFT, PHASE_COLOR } from '@/components/ui';
import { TranslationBanner } from '@/components/ui/TranslationBanner';
import { TaskProgress } from '@/components/ui/progress';
import { WeekGrid } from '@/components/plan/WeekGrid';
import { getIndex, getPlanDoc } from '@/lib/content';
import { cn } from '@/lib/cn';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('plan');
  return { title: t('title') };
}

export default async function PlanPage({ params }: PageProps<'/[locale]/plan'>) {
  const { locale } = await params;
  const t = await getTranslations('plan');
  const tc = await getTranslations('common');
  const index = getIndex(locale);
  const plan = getPlanDoc(locale);
  const allTasks = index.weeks.flatMap((w) => w.tasks);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title={plan ? String(plan.meta.title) : t('title')} subtitle={plan?.meta.summary ? String(plan.meta.summary) : undefined}>
        <div className="mt-6 flex items-center gap-4">
          <TaskProgress ids={allTasks} variant="ring" size={64} />
          <TaskProgress ids={allTasks} variant="text" className="text-sm text-muted" />
        </div>
      </PageHeader>

      <section className="mb-10">
        <SectionTitle>{t('phases')}</SectionTitle>
        <div className="grid gap-3 md:grid-cols-5">
          {index.phases.map((p) => {
            const tasks = index.weeks.filter((w) => w.phase === p.phase).flatMap((w) => w.tasks);
            return (
              <Link key={p.slug} href={`/plan/phase/${p.phase}`} className={cn('rounded-2xl border p-4 transition hover:-translate-y-0.5', PHASE_SOFT[p.phase])}>
                <div className={cn('text-xs font-semibold uppercase tracking-wider', PHASE_COLOR[p.phase])}>{tc('phase', { n: p.phase })}</div>
                <div className="mt-1 font-semibold text-ink">{p.title}</div>
                <div className="mt-1 text-xs text-muted">{p.weeks.map((w) => tc('weekShort', { n: w })).join(' · ')}</div>
                <TaskProgress ids={tasks} className="mt-3" />
              </Link>
            );
          })}
        </div>
      </section>

      <section className="mb-12">
        <SectionTitle>{t('weeks')}</SectionTitle>
        <WeekGrid weeks={index.weeks} />
      </section>

      {plan && (
        <section className="rounded-3xl border border-line bg-surface/40 p-5 sm:p-8">
          <TranslationBanner fallback={plan.fallback} outdated={plan.outdated} />
          <Markdown tree={plan.body} />
        </section>
      )}
    </div>
  );
}
