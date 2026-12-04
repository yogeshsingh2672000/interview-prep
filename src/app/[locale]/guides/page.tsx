import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ChevronRight, FileText } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { PageHeader } from '@/components/ui';
import { getIndex } from '@/lib/content';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('guides');
  return { title: t('title') };
}

const ORDER = ['resume-review', 'project-defense', 'behavioral', 'flagship-rag', 'dsa-method', 'progress-log'];

export default async function GuidesPage({ params }: PageProps<'/[locale]/guides'>) {
  const { locale } = await params;
  const t = await getTranslations('guides');
  const guides = [...getIndex(locale).guides].sort((a, b) => {
    const ia = ORDER.indexOf(a.slug);
    const ib = ORDER.indexOf(b.slug);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <div className="space-y-3">
        {guides.map((g) => (
          <Link key={g.slug} href={`/guides/${g.slug}`} className="group flex items-center gap-4 rounded-2xl border border-line bg-surface/70 p-4 transition hover:-translate-y-0.5 hover:border-brand/40 hover:bg-surface-2">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-3 text-brand-ink"><FileText className="size-5" /></span>
            <div className="min-w-0 flex-1">
              <div className="font-medium text-ink">{g.title}</div>
              {g.summary && <div className="mt-0.5 text-sm text-muted">{g.summary}</div>}
            </div>
            <ChevronRight className="size-4 text-faint transition group-hover:translate-x-0.5" />
          </Link>
        ))}
      </div>
    </div>
  );
}
