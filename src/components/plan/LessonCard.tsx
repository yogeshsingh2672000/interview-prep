import { getTranslations } from 'next-intl/server';
import { ChevronRight, Clock, HelpCircle, PlayCircle } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import type { IndexEntry } from '@/lib/types';
import { DoneTick } from '@/components/ui/progress';

export async function LessonCard({ lesson, href, doneKey }: { lesson: IndexEntry; href: string; doneKey: string }) {
  const t = await getTranslations('common');
  return (
    <Link href={href} className="group flex items-start gap-3 rounded-2xl border border-line bg-surface/70 p-4 transition hover:-translate-y-0.5 hover:border-brand/40 hover:bg-surface-2">
      <div className="min-w-0 flex-1">
        <div className="font-medium text-ink">{lesson.title}</div>
        {lesson.summary && <p className="mt-1 line-clamp-2 text-sm text-muted">{lesson.summary}</p>}
        <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
          {lesson.minutes ? <span className="inline-flex items-center gap-1"><Clock className="size-3.5" />{t('minutes', { n: lesson.minutes })}</span> : null}
          {lesson.videos ? <span className="inline-flex items-center gap-1"><PlayCircle className="size-3.5" />{t('videos', { n: lesson.videos })}</span> : null}
          {lesson.questions ? <span className="inline-flex items-center gap-1"><HelpCircle className="size-3.5" />{t('questions', { n: lesson.questions })}</span> : null}
        </div>
      </div>
      <DoneTick k={doneKey} className="mt-0.5" />
      <ChevronRight className="mt-0.5 size-4 shrink-0 text-faint transition group-hover:translate-x-0.5" />
    </Link>
  );
}
