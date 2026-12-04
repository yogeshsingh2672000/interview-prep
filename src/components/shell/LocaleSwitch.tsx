'use client';

import { useTransition } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Languages } from 'lucide-react';
import { usePathname, useRouter } from '@/i18n/navigation';
import { cn } from '@/lib/cn';

/** One tap flips the whole site between English and Hindi, staying on the same page and scroll position. */
export function LocaleSwitch({ compact = false }: { compact?: boolean }) {
  const locale = useLocale();
  const t = useTranslations('common');
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  const next = locale === 'en' ? 'hi' : 'en';

  const flip = () => {
    const y = window.scrollY;
    const hash = window.location.hash;
    start(() => {
      router.replace(`${pathname}${hash}`, { locale: next, scroll: false });
      requestAnimationFrame(() => window.scrollTo({ top: y }));
    });
  };

  return (
    <button
      type="button"
      onClick={flip}
      disabled={pending}
      title={t('switchTo')}
      className={cn(
        'flex items-center gap-2 rounded-xl border border-line bg-surface text-sm text-ink-2 transition hover:border-brand/50 hover:text-ink disabled:opacity-60',
        compact ? 'h-9 px-2.5' : 'px-3 py-2',
      )}
    >
      <Languages className="size-4 text-brand-ink" />
      {compact ? <span className="font-semibold">{next === 'hi' ? 'हिं' : 'EN'}</span> : <span>{t('switchTo')}</span>}
    </button>
  );
}
