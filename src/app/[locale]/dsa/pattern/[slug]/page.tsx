import { Suspense } from 'react';
import { PageSkeleton } from '@/components/ui/Skeleton';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { DocView } from '@/components/doc/DocView';
import { ProblemList } from '@/components/dsa/ProblemList';
import { SectionTitle } from '@/components/ui';
import { getDoc, getIndex, getProblems } from '@/lib/content';

export function generateStaticParams() {
  return getIndex('en').dsa.map((l) => ({ slug: l.slug }));
}

export async function generateMetadata({ params }: PageProps<'/[locale]/dsa/pattern/[slug]'>): Promise<Metadata> {
  const { locale, slug } = await params;
  const doc = getDoc(locale, 'dsa', slug);
  return { title: doc ? String(doc.meta.title) : 'Pattern' };
}

async function PatternPageContent({ params }: PageProps<'/[locale]/dsa/pattern/[slug]'>) {
  const { locale, slug } = await params;
  const doc = getDoc(locale, 'dsa', slug);
  if (!doc) notFound();
  const t = await getTranslations('dsa');
  const list = getIndex(locale).dsa;
  const i = list.findIndex((l) => l.slug === slug);
  const ref = (e?: { slug: string; title: string }) => (e ? { href: `/dsa/pattern/${e.slug}`, title: e.title } : null);
  const problems = getProblems().filter((p) => p.pattern === slug);

  return (
    <DocView
      doc={doc}
      progressKey={`pattern:${slug}`}
      prev={ref(list[i - 1])}
      next={ref(list[i + 1])}
      eyebrow={<Link href="/dsa" className="hover:text-ink">{t('title')} · {t('patterns')}</Link>}
      footer={
        problems.length > 0 ? (
          <section className="mt-12">
            <SectionTitle>{t('problems')}</SectionTitle>
            <ProblemList problems={problems} />
          </section>
        ) : null
      }
    />
  );
}

// Params are read inside Suspense so client navigations show a skeleton instantly (every path is prerendered anyway).
export default function PatternPage(props: PageProps<'/[locale]/dsa/pattern/[slug]'>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PatternPageContent {...props} />
    </Suspense>
  );
}
