'use client';

import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/cn';
import { NAV, isActive } from './nav';
import { LocaleSwitch } from './LocaleSwitch';
import { StreakBadge, DueBadge } from './Badges';
import { SyncDot } from './SyncDot';

export function Sidebar() {
  const t = useTranslations('nav');
  const tApp = useTranslations('app');
  const pathname = usePathname();
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line/60 px-4 py-6 lg:flex">
      <Link href="/" className="mb-8 flex items-center gap-3 px-2">
        <Logo />
        <div>
          <div className="text-[15px] font-semibold tracking-tight text-ink">{tApp('name')}</div>
          <div className="text-xs text-muted">{tApp('tagline')}</div>
        </div>
      </Link>

      <div className="mb-6 px-2">
        <StreakBadge />
      </div>

      <nav className="flex flex-col gap-1">
        {NAV.map(({ href, key, Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={key}
              href={href}
              className={cn(
                'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] transition',
                active ? 'bg-surface-2 text-ink shadow-[inset_0_0_0_1px_var(--color-line)]' : 'text-ink-2 hover:bg-surface hover:text-ink',
              )}
            >
              <Icon className={cn('size-[18px]', active ? 'text-brand-ink' : 'text-muted group-hover:text-ink-2')} />
              <span className="flex-1">{t(key)}</span>
              {key === 'review' && <DueBadge />}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto flex items-center justify-between gap-2 px-2">
        <LocaleSwitch />
        <SyncDot />
      </div>
    </aside>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('grid size-9 place-items-center rounded-xl bg-gradient-to-br from-brand to-fuchsia-500 text-sm font-black text-white shadow-lg shadow-brand/20', className)}>
      P
    </span>
  );
}
