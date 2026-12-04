import { Suspense } from 'react';
import { PageSkeleton } from '@/components/ui/Skeleton';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { BookOpen } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { PageHeader, SectionTitle } from '@/components/ui';
import { ProblemWorkspace } from '@/components/dsa/ProblemWorkspace';
import { ProblemList } from '@/components/dsa/ProblemList';
import { DIFF_COLOR } from '@/components/md/ProblemChip';
import { getIndex, getProblems } from '@/lib/content';
import { cn } from '@/lib/cn';

export function generateStaticParams() {
  return getProblems().map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<'/[locale]/dsa/problem/[slug]'>): Promise<Metadata> {
  const { slug } = await params;
  return { title: getProblems().find((p) => p.slug === slug)?.title ?? 'Problem' };
}

async function ProblemPageContent({ params }: PageProps<'/[locale]/dsa/problem/[slug]'>) {
  const { locale, slug } = await params;
  const all = getProblems();
  const problem = all.find((p) => p.slug === slug);
  if (!problem) notFound();
  const t = await getTranslations('dsa');
  const tc = await getTranslations('common');
  const pattern = getIndex(locale).dsa.find((d) => d.slug === problem.pattern);
  const same = all.filter((p) => p.pattern === problem.pattern && p.slug !== problem.slug);

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        eyebrow={
          <>
            <Link href="/dsa" className="hover:text-ink">{t('title')}</Link>
            <span className="text-faint">·</span>
            <span>{problem.day === 'stretch' ? t('stretch') : t('scheduled', { week: problem.week, day: tc(`daysShort.${problem.day}`) })}</span>
          </>
        }
        title={problem.title}
      >
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className={cn('rounded-lg border px-2 py-0.5 text-xs font-semibold', DIFF_COLOR[problem.difficulty])}>{tc(`difficulty.${problem.difficulty}`)}</span>
          {pattern && (
            <Link href={`/dsa/pattern/${pattern.slug}`} className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-2.5 py-0.5 text-xs font-medium text-ink-2 hover:border-brand/40 hover:text-ink">
              <BookOpen className="size-3.5" /> {t('pattern')}: {pattern.title}
            </Link>
          )}
        </div>
      </PageHeader>

      <ProblemWorkspace problem={problem} />

      {same.length > 0 && (
        <section className="mt-12">
          <SectionTitle>{t('samePattern')}</SectionTitle>
          <ProblemList problems={same} />
        </section>
      )}
    </div>
  );
}

// Params are read inside Suspense so client navigations show a skeleton instantly (every path is prerendered anyway).
export default function ProblemPage(props: PageProps<'/[locale]/dsa/problem/[slug]'>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProblemPageContent {...props} />
    </Suspense>
  );
}
