import 'server-only';

import type { Metadata } from 'next';
import Image from 'next/image';
import { MotionPlate } from '@/components/yumi/motion-plate';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowLeftIcon, ArrowRightIcon, BookOpenIcon, ChevronDownIcon } from '@/components/ui/icons';
import { readCorpusLearningPlan } from '@/features/curriculum/corpus-learning-server';
import { buildIslandCatalog } from '@/features/curriculum/island-catalog';
import { corpusPreviewForRequest } from '@/features/curriculum/preview-corpus-request';
import type { AppLocale } from '@/i18n/routing';
import styles from './expedition.module.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Bislama · Tiếng Việt',
  robots: { index: false, follow: false, noarchive: true },
  referrer: 'no-referrer',
};

const copy = {
  vi: {
    back: 'Về bản đồ', practice: 'Đảo luyện tập', archive: 'Mở kho ngữ liệu',
    choose: 'Chọn một chủ đề', sections: 'Các điểm dừng',
    pace: 'Mỗi lượt có từ 1 đến 6 thẻ mới.',
    progress: 'Bạn luyện riêng trên trình duyệt này. Các lượt luyện không tính vào tiến độ khóa học.',
    preview: 'Bản xem trước trên máy này. Các bản dịch chưa được giáo viên duyệt.',
    topics: 'chủ đề', cards: 'thẻ', sessions: 'lượt', words: 'từ', sentences: 'câu',
    intro: {
      village: 'Chào người mới gặp, rồi kể chuyện gia đình bên mâm cơm.',
      travel: 'Hẹn giờ gặp bạn, hỏi đường ra chợ và tập hỏi giá.',
      nature: 'Từ khu vườn ra bờ biển, tập tả cây cối và thời tiết.',
    },
  },
  en: {
    back: 'Back to the map', practice: 'Practice island', archive: 'Open the language archive',
    choose: 'Choose a topic', sections: 'Stops on this island',
    pace: 'Each session has 1 to 6 new cards.',
    progress: 'Practice stays in this browser. It doesn’t count towards your course progress.',
    preview: 'Local preview. A teacher hasn’t reviewed these translations yet.',
    topics: 'topics', cards: 'cards', sessions: 'sessions', words: 'words', sentences: 'sentences',
    intro: {
      village: 'Greet someone new and talk about family over a meal.',
      travel: 'Set a time to meet, ask the way to the market and find out what things cost.',
      nature: 'Describe the plants and weather on a walk from the garden to the shore.',
    },
  },
};

type Unit = 'topics' | 'cards' | 'sessions' | 'words' | 'sentences';

// Match the named stop, not its visible position: empty sections can be omitted.
const plates = [
  ['Chào hỏi và làm quen', 'Meeting people', 'greetings'],
  ['Gia đình và mái ấm', 'Family and home', 'home'],
  ['Vào bếp', 'In the kitchen', 'kitchen'],
  ['Cảm xúc và cộng đồng', 'Feelings and community', 'community'],
  ['Học tập và công việc', 'School and work', 'notebook'],
  ['Tìm đường', 'Finding your way', 'directions'],
  ['Hỏi và nhờ giúp đỡ', 'Asking for help', 'help'],
  ['Hẹn giờ và lên kế hoạch', 'Making plans', 'plans'],
  ['Đi chợ', 'At the market', 'market'],
  ['Giữ liên lạc', 'Staying in touch', 'phone'],
  ['Bầu trời và cảnh vật', 'Skies and scenery', 'skies'],
  ['Quan sát và so sánh', 'Observing and comparing', 'observe'],
  ['Muông thú, vườn cây và biển', 'Animals, gardens and the sea', 'reef'],
  ['Vận động và vui chơi', 'Sports and play', 'play'],
  ['Trang phục, sức khỏe và an toàn', 'Clothing, health and safety', 'sunhat'],
] as const;

function ChapterPlate({ title }: { title: string }) {
  const plate = plates.find(([vi, en]) => title === vi || title === en);
  if (!plate) return null;
  return (
    <Image className={styles.plate} src={`/images/yumi-atlas/chapter-${plate[2]}.svg`}
      alt="" aria-hidden="true" width={128} height={80} unoptimized />
  );
}

export default async function ExpeditionPage({ params }: {
  params: Promise<{ locale: AppLocale; island: string }>;
}) {
  if (!await corpusPreviewForRequest()) notFound();
  const { locale, island: slug } = await params;
  if ((locale !== 'vi' && locale !== 'en') ||
      (slug !== 'village' && slug !== 'travel' && slug !== 'nature')) notFound();

  setRequestLocale(locale);
  const plan = await readCorpusLearningPlan();
  if (!plan) notFound();
  const island = buildIslandCatalog(plan.topics, locale).find((place) => place.slug === slug);
  if (!island || !island.sections.length) notFound();

  const common = await getTranslations('common');
  const t = copy[locale];
  const format = new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US').format;
  const count = (n: number, unit: Unit) =>
    `${format(n)} ${locale === 'en' && n === 1 ? unit.slice(0, -1) : t[unit]}`;
  const topicCount = island.sections.reduce((sum, section) => sum + section.topics.length, 0);
  const stop = (i: number) => `stop-${i + 1}`;
  const number = (i: number) => String(i + 1).padStart(2, '0');

  const stops = (
    <ol className={styles.stops}>
      {island.sections.map((section, i) => (
        <li key={stop(i)}>
          <a href={`#${stop(i)}`}>
            <span aria-hidden="true">{number(i)}</span>{section.title}
          </a>
        </li>
      ))}
    </ol>
  );

  return (
    <>
      <a href="#main-content" className="skip-link">{common('skipToContent')}</a>
      <header className={styles.header}>
        <div className={`wrap ${styles.width} ${styles.bar}`}>
          <a className={styles.back} href={`/${locale}/learn#island-journey-heading`}><ArrowLeftIcon />{t.back}</a>
          <nav className="locale-switch" aria-label={common('language')}>
            {(['vi', 'en'] as const).map((language) => (
              <a key={language} lang={language} hrefLang={language}
                href={`/${language}/corpus/expedition/${island.slug}`}
                aria-current={language === locale || undefined}
                aria-label={language === 'vi' ? 'VI, tiếng Việt' : 'EN, English'}>
                {language.toUpperCase()}
              </a>
            ))}
          </nav>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className={`wrap ${styles.width} ${styles.main}`}
        data-island={island.slug} data-topics={topicCount} data-cards={island.total} data-batches={island.batches}>
        <div className={styles.intro}>
          <div className={styles.cove} data-voyage-art="" aria-hidden="true">
            <MotionPlate className={styles.landscape} src={`/images/yumi-atlas/${island.slug}.svg`}
              width={720} height={420} loading="eager" />
            <svg className={styles.surf} viewBox="0 0 900 152" preserveAspectRatio="none"
              width="900" height="152" aria-hidden="true" focusable="false">
              <g className={styles.trough}>
                <path fill="var(--deep)" d="M0 58C165 133 296-17 446 39S716 115 900 5v147H0Z" />
                <path fill="var(--foam)" d="M0 46c173 84 303-119 467-4C294-35 170 157 0 56Zm129 36 71-19-23 13Zm450-9q167 39 321-74v10Q750 135 579 73Z" />
              </g>
              <g className={styles.crest}>
                <path fill="var(--shallows)" d="M0 51c169-74 357 111 494 44S731 37 900 84v68H0Z" />
                <path fill="var(--foam)" d="M0 63Q89 6 286 89 119 37 0 79Zm397 45c106-6 153-106 361-54-217-31-244 81-361 54Zm81 14 65-29-27 21Z" />
                <path fill="var(--deep)" d="M0 72q62-12 147 1l-84-1 31 11Zm554 17q135-62 335 8-217-49-335-8Z" />
              </g>
            </svg>
          </div>
          <div className={styles.heading}>
            <p>{t.practice}</p>
            <h1>{island.title}</h1>
          </div>
          <p className={styles.description}>{t.intro[island.slug]}</p>
          <p className={styles.totals}>
            {[count(topicCount, 'topics'), count(island.total, 'cards'), count(island.batches, 'sessions')].join(' · ')}
          </p>
        </div>

        <div className={styles.layout}>
          <aside className={styles.guide} aria-label={t.choose}>
            <div className={styles.note}>
              <p><strong>{t.pace}</strong> {t.progress}</p>
            </div>
            <nav aria-label={t.sections}>
              <div className={styles.wideStops}>
                <p>{t.sections}</p>
                {stops}
              </div>
              <details className={styles.smallStops}>
                <summary>{t.sections}<ChevronDownIcon /></summary>
                {stops}
              </details>
            </nav>
          </aside>
          <div className={styles.directory}>
            <h2>{t.choose}</h2>
            {island.sections.map((section, i) => (
              <section key={stop(i)} aria-labelledby={stop(i)} className={styles.group}>
                <h3 id={stop(i)} tabIndex={-1}>
                  <span aria-hidden="true">{number(i)}</span>{section.title}
                  <ChapterPlate title={section.title} />
                </h3>
                <ul>
                  {section.topics.map((topic) => (
                    <li key={topic.topicNumber}>
                      <a className={styles.topic} data-island-topic={topic.topicNumber}
                        href={`/${locale}${topic.href}&island=${island.slug}`}>
                        <span className={styles.name}>{topic.title}</span>
                        <span className={styles.breakdown}>
                          {[
                            topic.words ? count(topic.words, 'words') : null,
                            topic.sentences ? count(topic.sentences, 'sentences') : null,
                          ].filter(Boolean).join(' · ')}
                        </span>
                        <span className={styles.sessions}>{count(topic.batches, 'sessions')}</span>
                        <ArrowRightIcon />
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
        <footer className={styles.footer}>
          <p>{t.preview}</p>
          <a href={`/${locale}/corpus`}><BookOpenIcon />{t.archive}</a>
        </footer>
      </main>
    </>
  );
}
