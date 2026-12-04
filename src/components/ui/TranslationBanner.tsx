import { getTranslations } from 'next-intl/server';
import { Languages } from 'lucide-react';

export async function TranslationBanner({ fallback, outdated }: { fallback?: boolean; outdated?: boolean }) {
  if (!fallback && !outdated) return null;
  const t = await getTranslations('common');
  return (
    <div className="mb-6 flex items-start gap-3 rounded-2xl border border-info/25 bg-info/[0.06] px-4 py-3 text-sm text-ink-2">
      <Languages className="mt-0.5 size-4 shrink-0 text-info" />
      <span>{fallback ? t('notTranslated') : t('outdated')}</span>
    </div>
  );
}
