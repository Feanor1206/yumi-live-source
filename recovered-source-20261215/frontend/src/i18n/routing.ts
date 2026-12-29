import { defineRouting } from 'next-intl/routing';

export const routing = defineRouting({
  locales: ['vi', 'en'],
  defaultLocale: process.env.NEXT_PUBLIC_DEFAULT_LOCALE === 'en' ? 'en' : 'vi',
  localePrefix: 'always',
});

export type AppLocale = (typeof routing.locales)[number];
