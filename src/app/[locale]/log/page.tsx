import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PageHeader, SectionTitle } from '@/components/ui';
import { ExplainList, Heatmap, WeeklyLog } from '@/components/log/LogView';
import { Markdown } from '@/components/md/Markdown';
import { getDoc, getIndex, getManifest } from '@/lib/content';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('log');
  return { title: t('title') };
}

export default async function LogPage({ params }: PageProps<'/[locale]/log'>) {
  const { locale } = await params;
  const t = await getTranslations('log');
  const { plan } = getManifest();
  const weeks = getIndex(locale).weeks.map((w) => ({ week: w.week, title: w.title, start: w.start, tasks: w.tasks }));
  const guide = getDoc(locale, 'guides', 'progress-log');

  return (
    <div className="mx-auto max-w-4xl space-y-10">
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <section>
        <SectionTitle>{t('activity')}</SectionTitle>
        <div className="rounded-3xl border border-line bg-surface/60 p-5">
          <Heatmap start={plan.start} weeks={plan.weeks} />
        </div>
      </section>
      <section>
        <SectionTitle>{t('weekly')}</SectionTitle>
        <WeeklyLog rows={weeks} />
      </section>
      <section>
        <SectionTitle>{t('explain')}</SectionTitle>
        <ExplainList />
      </section>
      {guide && (
        <section className="rounded-3xl border border-line bg-surface/40 p-5 sm:p-7">
          <Markdown tree={guide.body} />
        </section>
      )}
    </div>
  );
}
