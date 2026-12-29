import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { BrandMark } from '@/components/ui/brand-mark';
import { ArrowLeftIcon, ArrowRightIcon, ChevronDownIcon, SearchIcon } from '@/components/ui/icons';
import { readPreviewCorpus } from '@/features/curriculum/preview-corpus';
import { corpusPreviewForRequest } from '@/features/curriculum/preview-corpus-request';
import type { AppLocale } from '@/i18n/routing';
import styles from './corpus.module.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Bislama · Tiếng Việt',
  robots: { index: false, follow: false, noarchive: true },
  referrer: 'no-referrer',
};

const text = {
  vi: {
    preview: 'Xem trước trên máy này', title: 'Kho ngữ liệu',
    source: 'Từ và câu lấy từ bộ dữ liệu gốc. Các bản dịch trong bản xem trước chưa được giáo viên duyệt.',
    study: 'Học theo chủ đề',
    kinds: 'Loại ngữ liệu', all: 'Tất cả', word: 'Từ', sentence: 'Câu',
    search: 'Tra cứu', term: 'Từ hoặc cụm từ', language: 'Tìm trong', both: 'Cả hai ngôn ngữ',
    topic: 'Chủ đề', topicHint: 'Nhập đúng tên chủ đề', reset: 'Xóa bộ lọc',
    entries: 'Kết quả', empty: 'Không tìm thấy mục nào.', retry: 'Thử cụm từ ngắn hơn hoặc bỏ bộ lọc chủ đề.',
    recall: 'Tự kiểm tra', browse: 'Đọc song ngữ', reverse: 'Đổi chiều',
    reveal: 'Xem nghĩa', conceal: 'Ẩn nghĩa', practice: 'Nhớ lại bản dịch rồi mở từng dòng để đối chiếu.',
    page: 'Trang', go: 'Đến trang', pages: 'Phân trang', previous: 'Trang trước', next: 'Trang sau', top: 'Về đầu trang',
  },
  en: {
    preview: 'Local preview', title: 'Language archive',
    source: 'Words and sentences from the source dataset. The translations in this preview have not been reviewed by a teacher.',
    study: 'Study by topic',
    kinds: 'Entry type', all: 'All', word: 'Words', sentence: 'Sentences',
    search: 'Search', term: 'Word or phrase', language: 'Search in', both: 'Both languages',
    topic: 'Topic', topicHint: 'Exact topic name', reset: 'Clear filters',
    entries: 'Results', empty: 'No matching entries.', retry: 'Try a shorter phrase or remove the topic filter.',
    recall: 'Test yourself', browse: 'Read both languages', reverse: 'Swap languages',
    reveal: 'Show translation', conceal: 'Hide translation', practice: 'Recall the translation, then open each line to check.',
    page: 'Page', go: 'Go to page', pages: 'Pagination', previous: 'Previous page', next: 'Next page', top: 'Back to top',
  },
};

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined) {
  if (Array.isArray(value)) notFound();
  return value;
}

export default async function CorpusPage({ params, searchParams }: {
  params: Promise<{ locale: AppLocale }>;
  searchParams: Promise<SearchParams>;
}) {
  if (!await corpusPreviewForRequest()) notFound();
  const [{ locale }, raw] = await Promise.all([params, searchParams]);
  setRequestLocale(locale);
  const data = await readPreviewCorpus({
    q: single(raw.q), kind: single(raw.kind), topic: single(raw.topic),
    lang: single(raw.lang), page: single(raw.page),
  });
  if (!data) notFound();

  const { entries, query, totals, topics, total, page, pageSize, pages } = data;
  const common = await getTranslations('common');
  const t = text[locale];
  const kindName = {
    word: locale === 'vi' ? t.word : 'Word',
    sentence: locale === 'vi' ? t.sentence : 'Sentence',
  };
  const number = new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US').format;
  const base = `/${locale}/corpus`;
  const mode = single(raw.mode) || '';
  if (mode && mode !== 'recall' && mode !== 'reverse') notFound();
  const prompt = mode === 'reverse' ? 'vi' : 'bi';
  const answer = prompt === 'bi' ? 'vi' : 'bi';
  const offset = (page - 1) * pageSize;
  const filters = { ...query, mode };

  // Drop unknown query parameters and reset the page when a filter changes.
  function href(changes: Partial<typeof filters> = {}, destination = 1, language = locale) {
    const values = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...filters, ...changes })) {
      if (value) values.set(key, value);
    }
    if (destination > 1) values.set('page', String(destination));
    const search = values.toString();
    return `/${language}/corpus${search ? '?' + search : ''}`;
  }

  return (
    <>
      <a href="#main-content" className="skip-link">{common('skipToContent')}</a>
      <header className="site-header">
        <div className={`header-inner wrap between ${styles.width}`}>
          <a className="yumi-brand yumi-brand-light" href={`/${locale}`}>
            <BrandMark subtitle={common('brandSubtitle')} />
          </a>
          <nav className="locale-switch" aria-label={common('language')}>
            {(['vi', 'en'] as const).map((language) => (
              <a key={language} lang={language} hrefLang={language} href={href({}, page, language)}
                aria-current={language === locale || undefined}
                aria-label={language === 'vi' ? 'VI, tiếng Việt' : 'EN, English'}>
                {language.toUpperCase()}
              </a>
            ))}
          </nav>
        </div>
      </header>
      <main id="main-content" data-corpus="" tabIndex={-1} className={`wrap ${styles.width} ${styles.main}`}>
        <div className={styles.intro}>
          <div>
            <p className={styles.eyebrow}>Bislama <span aria-hidden="true">/</span> Tiếng Việt</p>
            <h1>{t.title}</h1>
            <a className={styles.study} id="corpus-study" href={base + '/study'}>{t.study} <ArrowRightIcon /></a>
          </div>
          <p id="corpus-status" className={styles.status}><strong>{t.preview}</strong>{t.source}</p>
        </div>

        <nav id="corpus-kinds" className={styles.tabs} aria-label={t.kinds}>
          {(['all', 'word', 'sentence'] as const).map((key) => {
            const kind = key === 'all' ? '' : key;
            return (
              <a key={key} data-kind={key} data-count={totals[key]}
                aria-current={kind === query.kind ? 'page' : undefined} href={href({ kind })}>
                {t[key]} <span>{number(totals[key])}</span>
              </a>
            );
          })}
        </nav>
        <form id="corpus-search" role="search" aria-label={t.search} method="get" action={base} className={styles.search}>
          {query.kind && <input type="hidden" name="kind" value={query.kind} />}
          {mode && <input type="hidden" name="mode" value={mode} />}
          <label className={styles.term}>
            {t.term}
            <input name="q" type="search" enterKeyHint="search" maxLength={120} defaultValue={query.q} />
          </label>
          <label>
            {t.language}
            <select className="control" name="lang" defaultValue={query.lang}>
              <option value="">{t.both}</option>
              <option value="bi">{common('bi')}</option>
              <option value="vi">{common('vi')}</option>
            </select>
          </label>
          <label>
            {t.topic}
            <input name="topic" list="corpus-topics" maxLength={120} placeholder={t.topicHint} defaultValue={query.topic} />
          </label>
          <datalist id="corpus-topics">
            {topics.slice(0, 60).map(({ topic }) => <option key={topic} value={topic} />)}
          </datalist>
          <button type="submit"><SearchIcon />{t.search}</button>
          <a id="corpus-reset" href={base} className={styles.reset}>{t.reset}</a>
        </form>

        <section id="corpus-results" tabIndex={-1} className={styles.results} aria-labelledby="corpus-count"
          data-total={total} data-page={page} data-page-size={pageSize} data-pages={pages}>
          <div className={styles.toolbar}>
            <h2 id="corpus-count">
              {t.entries} <span>{total ? `${number(offset + 1)}–${number(offset + entries.length)} / ${number(total)}` : 0}</span>
            </h2>
            <div className={styles.actions}>
              {pages > 1 && <a href="#corpus-pager">{t.page} {page}/{pages} <ChevronDownIcon /></a>}
              {mode && <a href={href({ mode: mode === 'reverse' ? 'recall' : 'reverse' }, page) + '#corpus-results'}>{t.reverse}</a>}
              {total > 0 && (
                <a id="corpus-recall" className={styles.switch} href={href({ mode: mode ? '' : 'recall' }, page) + '#corpus-results'}>
                  {mode ? t.browse : t.recall}
                </a>
              )}
            </div>
          </div>
          {mode && total > 0 && <p className={styles.hint}>{common(prompt)} → {common(answer)}. {t.practice}</p>}
          {total === 0 ? (
            <div className={styles.empty}>
              <Image src="/images/yumi-atlas/state-archive-search.svg" width={136} height={100} unoptimized alt="" />
              <div>
                <p>{t.empty}</p>
                <p>{t.retry}</p>
                <a href={base}>{t.reset}</a>
              </div>
            </div>
          ) : (
            <ol id="corpus-entries" start={offset + 1} className={styles.entries}>
              {entries.map((entry, i) => (
                <li key={entry.id} data-kind={entry.kind}>
                  <div className={styles.meta}>
                    <span className={styles.ordinal}>{String(offset + i + 1).padStart(2, '0')}</span>
                    <span>{kindName[entry.kind]}</span>
                    {entry.topic && (
                      <a href={href({ topic: entry.topic })} aria-label={`${t.topic}: ${entry.topic}`}>{entry.topic}</a>
                    )}
                  </div>
                  {mode ? (
                    <details className={styles.recall}>
                      <summary>
                        <span className={styles.primary} lang={prompt}>{entry[prompt]}</span>
                        <span className={styles.cue}>
                          <span>{t.reveal}</span><span>{t.conceal}</span><ChevronDownIcon />
                        </span>
                      </summary>
                      <p className={styles.translation} lang={answer}>{entry[answer]}</p>
                    </details>
                  ) : (
                    <>
                      <p className={styles.primary} lang="bi">{entry.bi}</p>
                      <p className={styles.translation} lang="vi">{entry.vi}</p>
                    </>
                  )}
                </li>
              ))}
            </ol>
          )}
          <footer className={styles.foot}>
            {pages > 1 && (
              <nav id="corpus-pager" className={styles.pager} tabIndex={-1} aria-label={t.pages}>
                {page > 1 && (
                  <a rel="prev" aria-label={t.previous} title={t.previous} href={href({}, page - 1) + '#corpus-results'}>
                    <ArrowLeftIcon />
                  </a>
                )}
                <form method="get" action={base + '#corpus-results'}>
                  {Object.entries(filters).map(([key, value]) => value && <input key={key} type="hidden" name={key} value={value} />)}
                  <label htmlFor="corpus-page">{t.page}</label>
                  <input id="corpus-page" name="page" type="number" inputMode="numeric" min={1} max={pages}
                    defaultValue={page} required aria-describedby="corpus-pages" />
                  <span id="corpus-pages">/ {pages}</span>
                  <button type="submit">{t.go}</button>
                </form>
                {page < pages && (
                  <a rel="next" aria-label={t.next} title={t.next} href={href({}, page + 1) + '#corpus-results'}>
                    <ArrowRightIcon />
                  </a>
                )}
              </nav>
            )}
            <a href="#main-content">{t.top}</a>
          </footer>
        </section>
      </main>
    </>
  );
}
