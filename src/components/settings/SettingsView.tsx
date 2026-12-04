'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Download, LogOut, RefreshCw, Trash2, Upload } from 'lucide-react';
import { absorb, getState, resetAll, type State } from '@/lib/progress/store';
import { syncNow, useSyncStatus } from '@/lib/progress/sync';
import { cn } from '@/lib/cn';

export function SyncPanel() {
  const t = useTranslations('settings');
  const status = useSyncStatus();
  const text = { local: t('syncLocal'), syncing: t('syncing'), synced: t('synced'), error: t('syncError'), offline: t('syncOffline') }[status];
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className={cn('text-sm', status === 'synced' ? 'text-ok' : status === 'error' ? 'text-warn' : 'text-ink-2')}>{text}</p>
      {status !== 'local' && (
        <button type="button" onClick={() => syncNow()} className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink-2 hover:text-ink">
          <RefreshCw className="size-4" /> {t('syncNow')}
        </button>
      )}
    </div>
  );
}

export function BackupPanel() {
  const t = useTranslations('settings');
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const exportIt = () => {
    const blob = new Blob([JSON.stringify(getState(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `prep-os-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const importIt = async (f: File) => {
    try {
      absorb(JSON.parse(await f.text()) as State);
      setMsg(t('imported'));
    } catch {
      setMsg('Invalid file');
    }
  };
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={exportIt} className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink-2 hover:text-ink">
        <Download className="size-4" /> {t('export')}
      </button>
      <button type="button" onClick={() => file.current?.click()} className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink-2 hover:text-ink">
        <Upload className="size-4" /> {t('import')}
      </button>
      <input ref={file} type="file" accept="application/json" className="hidden" onChange={(e) => e.target.files?.[0] && importIt(e.target.files[0])} />
      <button
        type="button"
        onClick={() => { if (confirm(t('resetConfirm'))) resetAll(); }}
        className="inline-flex items-center gap-2 rounded-xl border border-bad/30 bg-bad/5 px-3 py-2 text-sm text-bad hover:bg-bad/10"
      >
        <Trash2 className="size-4" /> {t('reset')}
      </button>
      {msg && <span className="self-center text-sm text-ok">{msg}</span>}
    </div>
  );
}

export function LogoutButton() {
  const t = useTranslations('settings');
  return (
    <button
      type="button"
      onClick={async () => {
        await fetch('/api/login', { method: 'DELETE' });
        // full reload on purpose: drops all client state after logging out
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.href = '/';
      }}
      className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink-2 hover:text-ink"
    >
      <LogOut className="size-4" /> {t('logout')}
    </button>
  );
}
