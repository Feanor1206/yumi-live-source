'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import { BrandMark } from './ui/brand-mark';
import { Button } from './ui/button';
import { LocaleSwitch } from './ui/locale-switch';

export function SiteHeader({ actions }: { actions?: ReactNode }) {
  const t = useTranslations('common');

  return (
    <>
      <a href="#main-content" className="skip-link">{t('skipToContent')}</a>
      <header className="site-header">
        <div className="header-inner wrap between">
          <Link href="/" className="yumi-brand yumi-brand-light" prefetch={false}>
            <BrandMark subtitle={t('brandSubtitle')} />
          </Link>
          <div className="line">
            <LocaleSwitch className="locale-switch" />
            {actions ?? <Button variant="plain" asChild><Link href="/login" prefetch={false}>{t('login')}</Link></Button>}
          </div>
        </div>
      </header>
    </>
  );
}
