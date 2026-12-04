import type { Metadata } from 'next';
import { getFormatter, getTranslations } from 'next-intl/server';
import { Card, PageHeader } from '@/components/ui';
import { BackupPanel, LogoutButton, SyncPanel } from '@/components/settings/SettingsView';
import { LocaleSwitch } from '@/components/shell/LocaleSwitch';
import { getManifest } from '@/lib/content';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('settings');
  return { title: t('title') };
}

export default async function SettingsPage() {
  const t = await getTranslations('settings');
  const tc = await getTranslations('common');
  const format = await getFormatter();
  const m = getManifest();
  const tr = m.translation.hi ?? { missing: [], outdated: [] };
  const passwordOn = Boolean(process.env.SITE_PASSWORD);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader title={t('title')} />
      <Card>
        <h2 className="mb-3 font-semibold">{t('sync')}</h2>
        <SyncPanel />
      </Card>
      <Card>
        <h2 className="mb-3 font-semibold">{tc('language')}</h2>
        <LocaleSwitch />
        <p className="mt-3 text-sm text-muted">
          {t('translation')}: {t('translationStatus', { missing: tr.missing.length, outdated: tr.outdated.length })}
        </p>
      </Card>
      <Card>
        <h2 className="mb-3 font-semibold">{t('backup')}</h2>
        <BackupPanel />
      </Card>
      <Card>
        <h2 className="mb-2 font-semibold">{t('install')}</h2>
        <p className="text-sm text-ink-2">{t('installHint')}</p>
      </Card>
      <Card>
        <h2 className="mb-2 font-semibold">{t('content')}</h2>
        <p className="text-sm text-muted">{t('contentBuilt', { when: format.dateTime(new Date(m.generatedAt), { dateStyle: 'medium', timeStyle: 'short' }) })}</p>
        {passwordOn && <div className="mt-4"><LogoutButton /></div>}
      </Card>
    </div>
  );
}
