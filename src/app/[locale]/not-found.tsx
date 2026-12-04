import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';

export default async function NotFound() {
  const t = await getTranslations('notFound');
  return (
    <div className="grid min-h-[60dvh] place-items-center text-center">
      <div>
        <div className="text-6xl font-black text-surface-3">404</div>
        <h1 className="mt-2 text-2xl font-semibold">{t('title')}</h1>
        <Link href="/" className="mt-6 inline-block rounded-2xl border border-line bg-surface-2 px-4 py-2.5 text-sm text-ink-2 hover:text-ink">{t('back')}</Link>
      </div>
    </div>
  );
}
