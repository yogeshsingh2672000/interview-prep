'use client';

import { useTranslations } from 'next-intl';
import { Cloud, CloudOff, HardDrive, RefreshCw } from 'lucide-react';
import { useSyncStatus } from '@/lib/progress/sync';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/cn';

export function SyncDot({ withLabel = false }: { withLabel?: boolean }) {
  const status = useSyncStatus();
  const t = useTranslations('settings');
  const map = {
    local: { Icon: HardDrive, cls: 'text-muted', label: t('syncLocal') },
    syncing: { Icon: RefreshCw, cls: 'text-info animate-spin', label: t('syncing') },
    synced: { Icon: Cloud, cls: 'text-ok', label: t('synced') },
    error: { Icon: CloudOff, cls: 'text-warn', label: t('syncError') },
    offline: { Icon: CloudOff, cls: 'text-muted', label: t('syncOffline') },
  } as const;
  const { Icon, cls, label } = map[status];
  return (
    <Link href="/settings" title={label} className="flex items-center gap-2 rounded-xl px-2 py-2 text-xs text-muted hover:text-ink-2">
      <Icon className={cn('size-4', cls)} />
      {withLabel && <span className="max-w-40 truncate">{status === 'local' ? '' : label}</span>}
    </Link>
  );
}
