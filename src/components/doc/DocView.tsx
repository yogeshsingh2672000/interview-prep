import type { ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';
import { ArrowLeft, ArrowRight, Clock, HelpCircle, PlayCircle } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import type { Doc } from '@/lib/types';
import { Markdown } from '@/components/md/Markdown';
import { PageHeader, Pill } from '@/components/ui';
import { TranslationBanner } from '@/components/ui/TranslationBanner';
import { ReadingProgress, Toc } from '@/components/ui/Toc';
import { CompleteButton } from '@/components/ui/progress';

export interface NavRef { href: string; title: string }

/** The reading layout used by lessons, DSA patterns and guides. */
export async function DocView({
  doc,
  eyebrow,
  progressKey,
  prev,
  next,
  footer,
}: {
  doc: Doc;
  eyebrow?: ReactNode;
  progressKey?: string;
  prev?: NavRef | null;
  next?: NavRef | null;
  footer?: ReactNode;
}) {
  const t = await getTranslations('common');
  const tl = await getTranslations('learn');
  const minutes = typeof doc.meta.minutes === 'number' ? doc.meta.minutes : null;

  return (
    <>
      <ReadingProgress />
      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_15rem] xl:gap-12">
        <article className="min-w-0">
          <PageHeader
            eyebrow={eyebrow}
            title={String(doc.meta.title ?? doc.slug)}
            subtitle={doc.meta.summary ? String(doc.meta.summary) : undefined}
          >
            <div className="mt-4 flex flex-wrap gap-2">
              {minutes && (
                <Pill>
                  <Clock className="size-3.5" /> {t('minutes', { n: minutes })}
                </Pill>
              )}
              {doc.videos.length > 0 && (
                <Pill>
                  <PlayCircle className="size-3.5" /> {t('videos', { n: doc.videos.length })}
                </Pill>
              )}
              {doc.questionCount > 0 && (
                <Pill>
                  <HelpCircle className="size-3.5" /> {t('questions', { n: doc.questionCount })}
                </Pill>
              )}
            </div>
          </PageHeader>

          <TranslationBanner fallback={doc.fallback} outdated={doc.outdated} />

          {doc.toc.length > 2 && (
            <details className="mb-6 rounded-2xl border border-line bg-surface/60 px-4 py-3 xl:hidden">
              <summary className="cursor-pointer text-sm font-medium text-ink-2">{t('onThisPage')}</summary>
              <ul className="mt-2 space-y-1.5 text-sm">
                {doc.toc.filter((i) => i.depth === 2).map((i) => (
                  <li key={i.id}>
                    <a href={`#${i.id}`} className="text-muted hover:text-ink">{i.text}</a>
                  </li>
                ))}
              </ul>
            </details>
          )}

          <Markdown tree={doc.body} />

          {footer}

          {progressKey && (
            <div className="mt-12 flex flex-col items-start gap-3 border-t border-line pt-8">
              <CompleteButton k={progressKey} label={tl('markLesson')} doneLabel={tl('complete')} />
              {doc.questionCount > 0 && <p className="text-sm text-muted">{tl('checkCount', { n: doc.questionCount })}</p>}
            </div>
          )}

          {(prev || next) && (
            <nav className="mt-10 grid gap-3 sm:grid-cols-2">
              {prev ? (
                <Link href={prev.href} className="group rounded-2xl border border-line bg-surface/60 p-4 transition hover:border-line-2">
                  <div className="flex items-center gap-1.5 text-xs text-muted"><ArrowLeft className="size-3.5" />{tl('prevLesson')}</div>
                  <div className="mt-1 font-medium text-ink-2 group-hover:text-ink">{prev.title}</div>
                </Link>
              ) : <span />}
              {next && (
                <Link href={next.href} className="group rounded-2xl border border-line bg-surface/60 p-4 text-right transition hover:border-brand/40">
                  <div className="flex items-center justify-end gap-1.5 text-xs text-muted">{tl('nextLesson')}<ArrowRight className="size-3.5" /></div>
                  <div className="mt-1 font-medium text-ink-2 group-hover:text-ink">{next.title}</div>
                </Link>
              )}
            </nav>
          )}
        </article>

        <aside className="hidden xl:block">
          <div className="sticky top-8 max-h-[calc(100dvh-4rem)] overflow-y-auto pb-8">
            <Toc items={doc.toc} title={t('onThisPage')} />
          </div>
        </aside>
      </div>
    </>
  );
}
