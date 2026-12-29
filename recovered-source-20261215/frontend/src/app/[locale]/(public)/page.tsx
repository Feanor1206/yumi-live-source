import { getTranslations, setRequestLocale } from 'next-intl/server';
import { SiteHeader } from '@/components/site-header';
import { GuestDiscovery } from '@/components/landing/guest-discovery';
import { HeroEngraving } from '@/components/landing/hero-engraving';
import { TannaCoast } from '@/components/landing/tanna-coast';
import { WordNotebook } from '@/components/landing/word-notebook';
import { Button } from '@/components/ui/button';
import { ArrowRightIcon } from '@/components/ui/icons';
import { getLandingNotebookEntries } from '@/features/content/samples';
import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/routing';
import './study-home.css';

export default async function Landing({ params }: { params: Promise<{ locale: AppLocale }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('landing');
  const opening = t('titleStart');
  const language = t('entryBislama');
  // Keep the original translated string intact if a locale changes the word order.
  const lead = opening.endsWith(` ${language}`) ? opening.slice(0, -language.length).trimEnd() : null;
  // Build the notebook on the server so the browser only receives the visible word pairs.
  const cards = getLandingNotebookEntries().map((entry) => ({
    ...entry, lookup: t('entryLookup', { word: entry.bi }),
  }));

  return (
    <>
      <div className="type-site-header"><SiteHeader /></div>
      <main id="main-content" tabIndex={-1} className="study-home">
        <section className="type-hero" aria-labelledby="landing-title" data-enter="">
          <div className="wrap type-inner" data-has-book={cards.length > 0}>
            <div className="type-intro">
              <p className="type-course">
                <svg viewBox="0 0 35 16" width="35" height="16" aria-hidden="true" focusable="false">
                  <path d="M1 8c7 0 8-6 12-6s5 12 9 12 4-6 12-6M1 8c7 0 8 6 12 6s5-12 9-12 4 6 12 6" />
                </svg>
                {t('studyIndex')}
              </p>
              <h1 id="landing-title" className="type-title">
                {lead ? (
                  <><span className="type-title-lead">{lead}</span>{' '}<em className="type-title-language">{language}</em></>
                ) : <span>{opening}</span>}{' '}
                <span className="type-title-end">{t('titleEnd')}</span>
              </h1>
              <p className="study-summary">{t(cards.length ? 'studySummary' : 'lessonIntro')}</p>
              <div className="type-actions">
                <Button asChild>
                  <Link href="/register" prefetch={false} className="type-start">
                    {t('start')}<ArrowRightIcon aria-hidden="true" />
                  </Link>
                </Button>
                <a href="#first-lesson" className="type-jump">
                  {t('how')}<ArrowRightIcon aria-hidden="true" />
                </a>
              </div>
            </div>
            <TannaCoast locale={locale} />
            {cards.length > 0 && (
              <div className="hero-volume">
                <HeroEngraving />
                <WordNotebook cards={cards} labels={{
                  bi: t('entryBislama'), vi: t('entryVietnamese'), title: t('notebook.title'),
                  recall: t('notebook.recall'), reveal: t('notebook.reveal'),
                  hide: t('notebook.hide'), previous: t('notebook.previous'), next: t('notebook.next'),
                }} />
              </div>
            )}
          </div>
        </section>

        <GuestDiscovery />
      </main>
    </>
  );
}
