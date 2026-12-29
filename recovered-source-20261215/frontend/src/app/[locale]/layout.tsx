import type { Metadata, Viewport } from 'next';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import '@/app/globals.css';
import '@/app/yumi-art.css';
import { YumiPetLoader } from '@/components/yumi/yumi-pet-loader';
import { routing } from '@/i18n/routing';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: { default: 'Yumi · Bislama Learn', template: '%s · Yumi' },
    description: locale === 'en'
      ? 'Learn Bislama or Vietnamese in short lessons. Look up words and practice what you’ve learned.'
      : 'Học tiếng Bislama hoặc tiếng Việt qua các bài ngắn. Tra từ và ôn những câu đã học.',
    icons: { icon: '/yumi-192.png', apple: '/yumi-192.png' },
  };
}

export const viewport: Viewport = { themeColor: '#f9f5ea' };

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({ children, params }: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  return (
    <html lang={locale}>
      <body>
        <NextIntlClientProvider>
          {children}
          <YumiPetLoader />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
