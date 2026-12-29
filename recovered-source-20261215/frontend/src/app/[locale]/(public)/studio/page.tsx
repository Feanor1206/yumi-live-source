import { getTranslations, setRequestLocale } from 'next-intl/server';
import { SiteHeader } from '@/components/site-header';
import { Button } from '@/components/ui/button';
import { ArrowRightIcon } from '@/components/ui/icons';
import { YumiScene } from '@/components/yumi/art';
import { LandingStage } from '@/components/landing/landing-stage';
import { VenomAccent } from '@/components/landing/venom-accent';
import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/routing';
import '@/app/landing.css';
import '@/components/landing/studio.css';

export const metadata = { robots: { index: false, follow: false } };

export default async function Studio({ params }: { params: Promise<{ locale: AppLocale }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('landing');

  return (
    <>
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="landing-page">
        <section className="landing-hero" aria-labelledby="landing-title">
          <LandingStage>
            <YumiScene motif="welcome" className="landing-art" eager />
          </LandingStage>
          <div className="wrap landing-content">
            <div className="landing-copy">
              <h1 id="landing-title">{t('titleStart')}{' '}<span>{t('titleEnd')}</span></h1>
              <p>{t('summary')}</p>
              <div className="landing-actions">
                <Button asChild>
                  <Link href="/register" prefetch={false} className="landing-venom-cta">
                    <VenomAccent />
                    <span>{t('start')}</span><ArrowRightIcon aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
