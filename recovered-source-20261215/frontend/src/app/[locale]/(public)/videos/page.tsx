import { setRequestLocale } from 'next-intl/server';
import { AppProviders } from '@/components/app-providers';
import { AppShell } from '@/components/auth/app-shell';
import { VideosPage } from '@/components/videos/videos-page';
import type { AppLocale } from '@/i18n/routing';
import './videos.css';

export default async function PublicVideosPage({ params }: {
  params: Promise<{ locale: AppLocale }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const resolvedLocale: AppLocale = locale === 'en' ? 'en' : 'vi';

  return (
    <AppProviders>
      <AppShell allowGuests>
        <VideosPage locale={resolvedLocale} />
      </AppShell>
    </AppProviders>
  );
}
