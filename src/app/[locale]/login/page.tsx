import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { LoginForm } from './LoginForm';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('login');
  return { title: t('title') };
}

export default async function LoginPage() {
  const t = await getTranslations('login');
  return (
    <div className="grid min-h-[70dvh] place-items-center">
      <div className="w-full max-w-sm rounded-3xl border border-line bg-surface/80 p-7 shadow-2xl">
        <div className="mb-6 grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-brand to-fuchsia-500 text-lg font-black text-white">P</div>
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="mt-1 text-sm text-muted">{t('subtitle')}</p>
        <Suspense>
          <LoginForm />
        </Suspense>
      </div>
    </div>
  );
}
