import { Suspense } from 'react';
import { PageSkeleton } from '@/components/ui/Skeleton';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { DocView } from '@/components/doc/DocView';
import { getDoc, getIndex } from '@/lib/content';

export function generateStaticParams() {
  return getIndex('en').guides.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: PageProps<'/[locale]/guides/[slug]'>): Promise<Metadata> {
  const { locale, slug } = await params;
  const doc = getDoc(locale, 'guides', slug);
  return { title: doc ? String(doc.meta.title) : 'Guide' };
}

async function GuidePageContent({ params }: PageProps<'/[locale]/guides/[slug]'>) {
  const { locale, slug } = await params;
  const doc = getDoc(locale, 'guides', slug);
  if (!doc) notFound();
  const t = await getTranslations('guides');
  return <DocView doc={doc} eyebrow={<Link href="/guides" className="hover:text-ink">{t('title')}</Link>} />;
}

// Params are read inside Suspense so client navigations show a skeleton instantly (every path is prerendered anyway).
export default function GuidePage(props: PageProps<'/[locale]/guides/[slug]'>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <GuidePageContent {...props} />
    </Suspense>
  );
}
