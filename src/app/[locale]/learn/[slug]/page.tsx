import { Suspense } from 'react';
import { PageSkeleton } from '@/components/ui/Skeleton';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { DocView } from '@/components/doc/DocView';
import { getDoc, getIndex } from '@/lib/content';
import { PHASE_COLOR } from '@/components/ui';

export function generateStaticParams() {
  return getIndex('en').lessons.map((l) => ({ slug: l.slug }));
}

export async function generateMetadata({ params }: PageProps<'/[locale]/learn/[slug]'>): Promise<Metadata> {
  const { locale, slug } = await params;
  const doc = getDoc(locale, 'lessons', slug);
  return { title: doc ? String(doc.meta.title) : 'Lesson' };
}

async function LessonPageContent({ params }: PageProps<'/[locale]/learn/[slug]'>) {
  const { locale, slug } = await params;
  const doc = getDoc(locale, 'lessons', slug);
  if (!doc) notFound();
  const t = await getTranslations('common');
  const index = getIndex(locale);
  const list = index.lessons;
  const i = list.findIndex((l) => l.slug === slug);
  const week = typeof doc.meta.week === 'number' ? doc.meta.week : null;
  const phase = week ? index.weeks.find((w) => w.week === week)?.phase ?? null : null;
  const ref = (e?: { slug: string; title: string }) => (e ? { href: `/learn/${e.slug}`, title: e.title } : null);

  return (
    <DocView
      doc={doc}
      progressKey={`lesson:${slug}`}
      prev={ref(list[i - 1])}
      next={ref(list[i + 1])}
      eyebrow={
        week ? (
          <>
            {phase !== null && <span className={PHASE_COLOR[phase]}>{t('phase', { n: phase })}</span>}
            <span className="text-faint">·</span>
            <Link href={`/plan/week/${week}`} className="hover:text-ink">{t('week', { n: week })}</Link>
          </>
        ) : undefined
      }
    />
  );
}

// Params are read inside Suspense so client navigations show a skeleton instantly (every path is prerendered anyway).
export default function LessonPage(props: PageProps<'/[locale]/learn/[slug]'>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <LessonPageContent {...props} />
    </Suspense>
  );
}
