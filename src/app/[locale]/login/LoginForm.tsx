'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

export function LoginForm() {
  const t = useTranslations('login');
  const params = useSearchParams();
  const [password, setPassword] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(false);
    const res = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password }) });
    setBusy(false);
    if (res.ok) {
      const next = params.get('next');
      window.location.href = next && next.startsWith('/') && !next.startsWith('//') ? next : '/';
    } else setError(true);
  };

  return (
    <form onSubmit={submit} className="mt-6 space-y-3">
      <label className="block">
        <span className="mb-1.5 block text-sm text-ink-2">{t('password')}</span>
        <input
          type="password"
          autoFocus
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full rounded-2xl border border-line bg-bg-2 px-4 py-3 text-ink focus:border-brand/50 focus:outline-none"
        />
      </label>
      {error && <p className="text-sm text-bad">{t('wrong')}</p>}
      <button type="submit" disabled={busy || !password} className="w-full rounded-2xl bg-gradient-to-r from-brand to-fuchsia-500 py-3 font-semibold text-white shadow-lg shadow-brand/25 disabled:opacity-50">
        {t('submit')}
      </button>
    </form>
  );
}
