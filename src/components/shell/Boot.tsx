'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { startSync } from '@/lib/progress/sync';

/**
 * Runs once per tab:
 *  - starts progress sync (if cloud storage is configured)
 *  - remembers the device time zone, so "today" on the server matches your day
 *  - in development, refreshes the page when the markdown → JSON build changes (live content reload)
 */
export function Boot() {
  const router = useRouter();

  useEffect(() => {
    startSync();
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz && !document.cookie.includes(`tz=${encodeURIComponent(tz)}`)) {
        document.cookie = `tz=${encodeURIComponent(tz)}; path=/; max-age=31536000; samesite=lax`;
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'development') return;
    let last: string | null = null;
    const id = setInterval(async () => {
      try {
        const res = await fetch('/api/content-version', { cache: 'no-store' });
        const { version } = (await res.json()) as { version: string };
        if (last && version !== last) router.refresh();
        last = version;
      } catch {
        /* dev server restarting */
      }
    }, 1500);
    return () => clearInterval(id);
  }, [router]);

  return null;
}
