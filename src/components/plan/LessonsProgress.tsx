'use client';

import { useTranslations } from 'next-intl';
import { isDone, useHydrated, useProgress } from '@/lib/progress/store';
import { Bar } from '@/components/ui';

export function LessonsProgress({ slugs, prefix = 'lesson' }: { slugs: string[]; prefix?: string }) {
  const s = useProgress();
  const hydrated = useHydrated();
  const t = useTranslations('common');
  const done = hydrated ? slugs.filter((x) => isDone(s, `${prefix}:${x}`)).length : 0;
  return (
    <div className="mt-5 max-w-sm">
      <Bar value={slugs.length ? done / slugs.length : 0} />
      <div className="mt-1.5 text-xs text-muted">{t('of', { done, total: slugs.length })}</div>
    </div>
  );
}
