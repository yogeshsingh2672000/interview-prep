import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ChevronRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { PageHeader, SectionTitle } from '@/components/ui';
import { DoneTick } from '@/components/ui/progress';
import { DsaStats, ProblemList } from '@/components/dsa/ProblemList';
import { getDoc, getIndex, getProblems } from '@/lib/content';
import { Markdown } from '@/components/md/Markdown';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('dsa');
  return { title: t('title') };
}

export default async function DsaPage({ params }: PageProps<'/[locale]/dsa'>) {
  const { locale } = await params;
  const t = await getTranslations('dsa');
  const tc = await getTranslations('common');
  const patterns = getIndex(locale).dsa;
  const problems = getProblems();
  const method = getDoc(locale, 'guides', 'dsa-method');

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <DsaStats problems={problems} />

      <section className="mt-10">
        <SectionTitle>{t('patterns')}</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          {patterns.map((p) => (
            <Link key={p.slug} href={`/dsa/pattern/${p.slug}`} className="group flex items-center gap-3 rounded-2xl border border-line bg-surface/70 px-4 py-3.5 transition hover:border-brand/40 hover:bg-surface-2">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface-3 text-xs font-bold text-brand-ink">{p.week ? tc('weekShort', { n: p.week }) : '·'}</span>
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium text-ink">{p.title}</div>
                <div className="truncate text-xs text-muted">{p.summary}</div>
              </div>
              <DoneTick k={`pattern:${p.slug}`} />
              <ChevronRight className="size-4 text-faint transition group-hover:translate-x-0.5" />
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-10">
        <SectionTitle>{t('allProblems')}</SectionTitle>
        <ProblemList problems={problems} groupByWeek filterable />
      </section>

      {method && (
        <section className="mt-12 rounded-3xl border border-line bg-surface/50 p-5 sm:p-7">
          <h2 className="mb-2 text-lg font-semibold">{String(method.meta.title)}</h2>
          <Markdown tree={method.body} />
        </section>
      )}
    </div>
  );
}
