import { Suspense } from 'react';
import { PageSkeleton } from '@/components/ui/Skeleton';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { Markdown } from '@/components/md/Markdown';
import { PageHeader, SectionTitle, PHASE_COLOR } from '@/components/ui';
import { TranslationBanner } from '@/components/ui/TranslationBanner';
import { WeekGrid } from '@/components/plan/WeekGrid';
import { getDoc, getIndex } from '@/lib/content';

export function generateStaticParams() {
  return getIndex('en').phases.map((p) => ({ phase: String(p.phase) }));
}

export async function generateMetadata({ params }: PageProps<'/[locale]/plan/phase/[phase]'>): Promise<Metadata> {
  const { locale, phase } = await params;
  const doc = getDoc(locale, 'phases', `p${Number(phase)}`);
  return { title: doc ? String(doc.meta.title) : 'Phase' };
}

async function PhasePageContent({ params }: PageProps<'/[locale]/plan/phase/[phase]'>) {
  const { locale, phase: p } = await params;
  const phase = Number(p);
  const doc = getDoc(locale, 'phases', `p${phase}`);
  if (!doc) notFound();
  const t = await getTranslations('plan');
  const tc = await getTranslations('common');
  const weeks = getIndex(locale).weeks.filter((w) => w.phase === phase);

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        eyebrow={<><Link href="/plan" className="hover:text-ink">{t('title')}</Link><span className="text-faint">·</span><span className={PHASE_COLOR[phase]}>{tc('phase', { n: phase })}</span></>}
        title={String(doc.meta.title)}
        subtitle={doc.meta.summary ? String(doc.meta.summary) : undefined}
      />
      <TranslationBanner fallback={doc.fallback} outdated={doc.outdated} />
      <section className="mb-10">
        <SectionTitle>{t('weeksInPhase')}</SectionTitle>
        <WeekGrid weeks={weeks} />
      </section>
      <Markdown tree={doc.body} />
    </div>
  );
}

// Params are read inside Suspense so client navigations show a skeleton instantly (every path is prerendered anyway).
export default function PhasePage(props: PageProps<'/[locale]/plan/phase/[phase]'>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PhasePageContent {...props} />
    </Suspense>
  );
}
