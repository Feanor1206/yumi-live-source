import Image from 'next/image';
import { getLocale, getTranslations } from 'next-intl/server';
import { ArrowRightIcon, SearchIcon } from '@/components/ui/icons';
import { Link } from '@/i18n/navigation';
import styles from './guest-discovery.module.css';

export async function GuestDiscovery() {
  const [locale, t, common, study] = await Promise.all([
    getLocale(), getTranslations('landing'), getTranslations('common'), getTranslations('study'),
  ]);
  const stops = [
    { href: '/dictionary', text: t('dictionary'), print: 'lexicon' },
    { href: '/play/shadowing', text: t('sayAlong'), print: 'echo' },
    { href: '/play', text: t('play'), print: 'match' },
    { href: '/assistant', text: common('assistant'), print: 'exchange' },
  ];

  return (
    <section className={`wrap ${styles.discovery}`} id="first-lesson" aria-labelledby="first-lesson-heading">
      <div className={styles.intro}>
        <p className={styles.kicker}>{t('studyPractice')}</p>
        <h2 id="first-lesson-heading">{t('try')}</h2>
        <p className={styles.description}>{t('studyPracticeIntro')}</p>
        <form className={styles.search} role="search" aria-label={common('searchDictionary')}
          method="get" action={`/${locale}/dictionary`}>
          <SearchIcon aria-hidden="true" />
          <input type="search" name="q" required maxLength={100} pattern=".*\S.*" enterKeyHint="search"
            placeholder={study('searchTerm')} aria-label={study('searchTerm')} />
          <button type="submit">{study('search')}</button>
        </form>
      </div>
      <ol className={styles.contents}>
        {stops.map(({ href, text, print }, i) => (
          <li key={href}>
            <Link href={href} prefetch={false}>
              <span className={styles.number} aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
              <span className={styles.destination}>{text}</span>
              <Image src={`/images/yumi-atlas/editorial-${print}.svg`} alt="" aria-hidden="true"
                width={144} height={96} loading="lazy" unoptimized className={styles.print} />
              <ArrowRightIcon aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
