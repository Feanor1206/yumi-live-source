'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';

export function LocaleSwitch({ className }: { className: string }) {
  const locale = useLocale();
  const path = usePathname();
  const t = useTranslations('common');

  return (
    <nav className={className} aria-label={t('language')}>
      <Link href={path} locale="vi" hrefLang="vi" lang="vi" aria-current={locale === 'vi' || undefined} aria-label="VI, tiếng Việt" prefetch={false}>VI</Link>
      <Link href={path} locale="en" hrefLang="en" lang="en" aria-current={locale === 'en' || undefined} aria-label="EN, English" prefetch={false}>EN</Link>
    </nav>
  );
}
