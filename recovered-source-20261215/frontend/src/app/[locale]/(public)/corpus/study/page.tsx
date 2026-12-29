import { createHash } from 'node:crypto';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CorpusStudySession } from '@/components/curriculum/corpus-study-session';
import { ArrowLeftIcon, ArrowRightIcon, ChevronDownIcon } from '@/components/ui/icons';
import { readCorpusLearningPlan } from '@/features/curriculum/corpus-learning-server';
import { buildIslandCatalog } from '@/features/curriculum/island-catalog';
import { corpusPreviewForRequest } from '@/features/curriculum/preview-corpus-request';
import type { AppLocale } from '@/i18n/routing';
import styles from './study.module.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Bislama · Tiếng Việt',
  robots: { index: false, follow: false, noarchive: true },
  referrer: 'no-referrer',
};

const copy = {
  vi: {
    archive: 'Kho ngữ liệu', heading: 'Học theo chủ đề', topic: 'Chủ đề', session: 'Lượt',
    next: 'Lượt tiếp', previous: 'Lượt trước', nextTopic: 'Chủ đề tiếp', previousTopic: 'Chủ đề trước',
    guide: 'Gợi ý hôm nay', pace: 'Ôn thẻ đến hạn trước, rồi học một lượt mới, tối đa 6 thẻ.',
    starter: 'Bắt đầu từ', choose: 'Chọn chủ đề', open: 'Mở chủ đề', jump: 'Đến lượt', go: 'Đi',
    words: 'từ', sentences: 'câu', topics: 'chủ đề', entries: 'mục', sessions: 'lượt',
    catalog: 'Danh sách chủ đề', order: 'Trong mỗi chủ đề, các từ và câu ngắn hơn được xếp trước.',
    context: 'Ngữ cảnh liên quan', connection: 'Các cặp có cụm từ trùng nhau ở cả hai ngôn ngữ. Nghĩa có thể khác tùy câu.',
    source: 'Bản xem trước trên máy này. Các bản dịch chưa được giáo viên duyệt.',
    read: 'Xem toàn bộ chủ đề', fallback: 'Không bật JavaScript? Tự kiểm tra bằng cách mở từng dòng.',
  },
  en: {
    archive: 'Language archive', heading: 'Study by topic', topic: 'Topic', session: 'Session',
    next: 'Next session', previous: 'Previous session', nextTopic: 'Next topic', previousTopic: 'Previous topic',
    guide: 'Today’s plan', pace: 'Review any due cards, then try one new session of up to 6 cards.',
    starter: 'Start with', choose: 'Choose a topic', open: 'Open topic', jump: 'Go to session', go: 'Go',
    words: 'words', sentences: 'sentences', topics: 'topics', entries: 'entries', sessions: 'sessions',
    catalog: 'Browse topics', order: 'Within each topic, shorter words and sentences come first.',
    context: 'Related usage', connection: 'The same wording appears in both languages. Its meaning can vary by context.',
    source: 'Local preview. These translations have not been reviewed by a teacher.',
    read: 'Browse this topic', fallback: 'Without JavaScript, reveal each translation in the archive.',
  },
};

type Params = { topic?: string | string[]; batch?: string | string[]; island?: string | string[] };

function positive(value: string | string[] | undefined) {
  if (value === undefined) return 1;
  if (typeof value !== 'string' || !/^[1-9]\d{0,4}$/.test(value)) notFound();
  return Number(value);
}

export default async function CorpusStudyPage({ params, searchParams }: {
  params: Promise<{ locale: AppLocale }>;
  searchParams: Promise<Params>;
}) {
  if (!await corpusPreviewForRequest()) notFound();
  const progressScope = createHash('sha256').update('yumi-review:' + process.env.YUMI_PREVIEW_CORPUS_SHA256).digest('hex').slice(0, 24);
  const [{ locale }, raw] = await Promise.all([params, searchParams]);
  const batch = positive(raw.batch);
  setRequestLocale(locale);
  const plan = await readCorpusLearningPlan();
  if (!plan) notFound();
  const { topics } = plan;
  const island = raw.island === undefined ? null
    : buildIslandCatalog(topics, locale).find((entry) => entry.slug === raw.island);
  if (raw.island !== undefined && !island) notFound();
  const sequence = island
    ? [...new Set(island.sections.flatMap((section) => section.topics.map((item) => item.topicNumber)))]
    : topics.map((_, index) => index + 1);
  const topic = raw.topic === undefined ? sequence[0] : positive(raw.topic);
  const place = sequence.indexOf(topic);
  if (place < 0) notFound();
  const active = topics[topic - 1];
  const topicTitles = new Map(island?.sections.flatMap((section) => section.topics.map((item) => [item.topicNumber, item.title] as const)));
  const topicTitle = (n: number) => topicTitles.get(n) ?? topics[n - 1].topic;
  const topicCount = sequence.length;
  const entryCount = island?.total ?? plan.stats.total;
  if (!active || batch > active.batches) notFound();
  const unit = plan.session(topic - 1, batch - 1);
  if (!unit || unit.fresh.length < 1 || unit.fresh.length > 6) notFound();

  const common = await getTranslations('common');
  const t = copy[locale];
  const format = new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US').format;
  const number = (n: number) => String(n).padStart(2, '0');
  const archive = `/${locale}/corpus`;
  const base = archive + '/study';
  const browse = archive + '?' + new URLSearchParams({ topic: active.topic });
  const location = (n: number, b = 1, language = locale) => {
    const query = new URLSearchParams({ topic: String(n), batch: String(b) });
    if (island) query.set('island', island.slug);
    return '/'+language+'/corpus/study?'+query.toString();
  };
  const previousTopic = sequence[place - 1];
  const followingTopic = sequence[place + 1];
  const prev = batch > 1 ? location(topic, batch - 1)
    : previousTopic ? location(previousTopic, topics[previousTopic - 1].batches) : null;
  const next = batch < active.batches ? location(topic, batch + 1)
    : followingTopic ? location(followingTopic) : null;
  const breakdown = [
    active.words && `${format(active.words)} ${locale === 'en' && active.words === 1 ? 'word' : t.words}`,
    active.sentences && `${format(active.sentences)} ${locale === 'en' && active.sentences === 1 ? 'sentence' : t.sentences}`,
  ].filter(Boolean).join(' · ');

  return (
    <>
      <a href="#main-content" className="skip-link">{common('skipToContent')}</a>
      <header className={styles.header}>
        <div className={`wrap ${styles.width} ${styles.bar}`}>
          <a href={island ? '/' + locale + island.href : archive} className={styles.back}>
            <ArrowLeftIcon />{island ? island.title : t.archive}
          </a>
          <nav className="locale-switch" aria-label={common('language')}>
            {(['vi', 'en'] as const).map((language) => (
              <a key={language} lang={language} hrefLang={language} href={location(topic, batch, language)}
                aria-current={language === locale || undefined} aria-label={language === 'vi' ? 'VI, tiếng Việt' : 'EN, English'}>
                {language.toUpperCase()}
              </a>
            ))}
          </nav>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} data-study="" data-topic={topic} data-batch={batch}
        data-batches={active.batches} data-size={unit.fresh.length} data-island-context={island?.slug} className={`wrap ${styles.main} ${styles.width}`}>
        <div className={styles.intro}>
          <p>{t.heading} <span aria-hidden="true">/</span> {number(place + 1)} · {number(topicCount)}</p>
          <h1>{topicTitle(topic)}</h1>
          <div className={styles.facts}>
            <strong>{t.session} {batch}/{active.batches}</strong>
            <span>{breakdown}</span>
            <a href="#study-directory">{t.catalog}<ChevronDownIcon /></a>
          </div>
        </div>
        <div className={styles.layout}>
          <div className={styles.workspace}>
            <noscript><a href={browse + '&mode=recall'} className={styles.fallback}>{t.fallback}</a></noscript>
            <div className={styles.interactive}>
              <CorpusStudySession locale={locale} unitId={unit.id} progressScope={progressScope} items={unit.fresh} />
            </div>
            {unit.context.length > 0 && (
              <details id="study-context" className={styles.context}>
                <summary>{t.context}<ChevronDownIcon /></summary>
                <p>{t.connection}</p>
                <ul>
                  {unit.context.slice(0, 2).map((item) => (
                    <li key={item.id}><p lang="bi">{item.bi}</p><p lang="vi">{item.vi}</p></li>
                  ))}
                </ul>
              </details>
            )}
            <nav id="study-pager" className={styles.pager} aria-label={t.session}>
              {prev && (
                <a rel="prev" href={prev}><ArrowLeftIcon />{batch > 1 ? t.previous : t.previousTopic}</a>
              )}
              {next && (
                <a rel="next" href={next}>{batch < active.batches ? t.next : t.nextTopic}<ArrowRightIcon /></a>
              )}
            </nav>
          </div>
          <aside className={styles.guide} aria-labelledby="study-guide">
            <div className={styles.recommendation}>
              <h2 id="study-guide">{t.guide}</h2>
              <p>{t.pace}</p>
              <a id="study-start" href={location(sequence[0])}>{t.starter}: {topicTitle(sequence[0])}</a>
            </div>
            <form id="study-topics" action={base} method="get" className={styles.topic}>
              {island && <input type="hidden" name="island" value={island.slug} />}
              <label htmlFor="study-topic">{t.choose}</label>
              <select className="control" id="study-topic" name="topic" defaultValue={topic}>
                {sequence.map((n, i) => (
                  <option key={topics[n - 1].id} value={n}>{number(i + 1)} · {topicTitle(n)}</option>
                ))}
              </select>
              <button type="submit">{t.open}</button>
            </form>
            <form id="study-batch" action={base} method="get" className={styles.batch}>
              <input type="hidden" name="topic" value={topic} />
              {island && <input type="hidden" name="island" value={island.slug} />}
              <label htmlFor="study-index">{t.jump}</label>
              <input id="study-index" type="number" name="batch" min={1} max={active.batches} defaultValue={batch}
                required inputMode="numeric" aria-describedby="study-limit" />
              <span id="study-limit">/ {active.batches}</span>
              <button type="submit">{t.go}</button>
            </form>
            <a href={browse} className={styles.browse}>{t.read} <ArrowRightIcon /></a>
          </aside>
        </div>
        <p id="study-source" className={styles.disclaimer}>{t.source}</p>
        <details id="study-directory" className={styles.directory}>
          <summary>
            <span>{t.catalog}</span>
            <span>{format(topicCount)} {t.topics} · {format(entryCount)} {t.entries}</span>
            <ChevronDownIcon />
          </summary>
          <p>{t.order}</p>
          <ol>
            {sequence.map((n, i) => (
              <li key={topics[n - 1].id}>
                <a aria-current={n === topic ? 'true' : undefined} href={location(n)}>
                  <span className={styles.index}>{number(i + 1)}</span>
                  <span>{topicTitle(n)}</span>
                  <span className={styles.count}>{topics[n - 1].batches} {topics[n - 1].batches === 1 && locale === 'en' ? 'session' : t.sessions}</span>
                </a>
              </li>
            ))}
          </ol>
        </details>
      </main>
    </>
  );
}
