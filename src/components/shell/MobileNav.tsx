'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Menu, X } from 'lucide-react';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/cn';
import { NAV, isActive } from './nav';
import { Logo } from './Sidebar';
import { LocaleSwitch } from './LocaleSwitch';
import { DueBadge, StreakBadge } from './Badges';
import { SyncDot } from './SyncDot';

export function MobileTop() {
  const t = useTranslations('nav');
  const tApp = useTranslations('app');
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  // Close the sheet whenever the route changes.
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    if (open) setOpen(false);
  }
  useEffect(() => {
    document.documentElement.style.overflow = open ? 'hidden' : '';
  }, [open]);

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-line/60 bg-bg/80 px-4 py-2.5 backdrop-blur-xl lg:hidden">
        <Link href="/" className="flex items-center gap-2.5">
          <Logo className="size-8" />
          <span className="text-[15px] font-semibold tracking-tight">{tApp('name')}</span>
        </Link>
        <div className="flex items-center gap-2">
          <StreakBadge compact />
          <LocaleSwitch compact />
          <button type="button" onClick={() => setOpen(true)} className="grid size-9 place-items-center rounded-xl border border-line bg-surface text-ink-2" aria-label={t('menu')}>
            <Menu className="size-5" />
          </button>
        </div>
      </header>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <button type="button" className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setOpen(false)} aria-label={t('close')} />
          <div className="animate-rise absolute inset-x-3 top-3 rounded-3xl border border-line bg-surface p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm text-muted">{tApp('tagline')}</span>
              <button type="button" onClick={() => setOpen(false)} className="grid size-9 place-items-center rounded-xl bg-surface-2" aria-label={t('close')}>
                <X className="size-5" />
              </button>
            </div>
            <nav className="grid grid-cols-2 gap-2">
              {NAV.map(({ href, key, Icon }) => (
                <Link key={key} href={href} className={cn('flex items-center gap-3 rounded-2xl border px-4 py-3.5', isActive(pathname, href) ? 'border-brand/40 bg-brand/10 text-ink' : 'border-line bg-surface-2 text-ink-2')}>
                  <Icon className="size-5 text-brand-ink" />
                  <span className="flex-1">{t(key)}</span>
                  {key === 'review' && <DueBadge />}
                </Link>
              ))}
            </nav>
            <div className="mt-4 flex items-center justify-between px-1">
              <StreakBadge />
              <SyncDot withLabel />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function MobileBar() {
  const t = useTranslations('nav');
  const pathname = usePathname();
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line/60 bg-bg/85 backdrop-blur-xl lg:hidden">
      <div className="mx-auto grid max-w-lg grid-cols-5 px-2 pt-1.5">
        {NAV.filter((n) => n.mobile).map(({ href, key, Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link key={key} href={href} className={cn('relative flex flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] font-medium transition', active ? 'text-ink' : 'text-muted')}>
              <span className={cn('grid h-7 w-12 place-items-center rounded-full transition', active && 'bg-brand/20')}>
                <Icon className={cn('size-5', active && 'text-brand-ink')} />
              </span>
              {t(key)}
              {key === 'review' && (
                <span className="absolute right-2 top-0.5">
                  <DueBadge />
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
