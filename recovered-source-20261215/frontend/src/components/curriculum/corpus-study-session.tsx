'use client';

import Image from 'next/image';
import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { CORPUS_PROGRESS_KEY, dueCorpusIds, gradeCorpusItem, parseCorpusProgress, trainingDay } from '@/features/curriculum/corpus-progress';
import styles from './corpus-study-session.module.css';

type Item = Readonly<{ id: string; kind: 'word' | 'sentence'; bi: string; vi: string; topic: string }>;
type Props = { locale: 'vi' | 'en'; unitId: string; progressScope: string; items: readonly Item[] };

const CHANGE_EVENT = 'yumi:corpus-progress';
const memory = new Map<string, string>();
const memoryOnly = new Set<string>();
const serverSnapshot = () => '{}';

function snapshot(key: string): string {
  if (memoryOnly.has(key)) return memory.get(key) ?? '{}';
  try { return localStorage.getItem(key) ?? '{}'; } catch { return memory.get(key) ?? '{}'; }
}

function subscribe(update: () => void) {
  window.addEventListener(CHANGE_EVENT, update);
  window.addEventListener('storage', update);
  return () => {
    window.removeEventListener(CHANGE_EVENT, update);
    window.removeEventListener('storage', update);
  };
}

function save(key: string, next: string) {
  memory.set(key, next);
  try { localStorage.setItem(key, next); memoryOnly.delete(key); } catch { memoryOnly.add(key); }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function localDay() {
  const now = new Date();
  return trainingDay(now.getTime() - now.getTimezoneOffset() * 60_000);
}

export function CorpusStudySession(props: Props) {
  return <Session key={props.unitId} {...props} />;
}

function Session({ locale, items, progressScope }: Props) {
  const vi = locale === 'vi';
  const storageKey = CORPUS_PROGRESS_KEY + '.' + progressScope;
  const currentSnapshot = useCallback(() => snapshot(storageKey), [storageKey]);
  const currentMemoryOnly = useCallback(() => memoryOnly.has(storageKey), [storageKey]);
  const json = useSyncExternalStore(subscribe, currentSnapshot, serverSnapshot);
  const volatile = useSyncExternalStore(subscribe, currentMemoryOnly, () => false);
  const progress = useMemo(() => parseCorpusProgress(json), [json]);
  const due = dueCorpusIds(progress, localDay());
  const [review, setReview] = useState<readonly Item[] | null>(null);
  const [position, setPosition] = useState<number | null>(null);
  const [shownId, setShownId] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const deck = review ?? items;
  const unseenIndex = items.findIndex((item) => !Object.hasOwn(progress, item.id));
  const index = position ?? (unseenIndex < 0 ? deck.length : unseenIndex);
  const current = deck[index];
  const visible = !!current && shownId === current.id;
  const completed = review || position !== null ? Math.min(index, deck.length)
    : items.filter((item) => Object.hasOwn(progress, item.id)).length;
  const prompt = useRef<HTMLParagraphElement>(null);
  const firstGrade = useRef<HTMLButtonElement>(null);
  const focusPrompt = () => requestAnimationFrame(() => prompt.current?.focus());

  function grade(answer: 'again' | 'remembered') {
    if (!current || !visible) return;
    const currentProgress = parseCorpusProgress(currentSnapshot());
    save(storageKey, JSON.stringify(gradeCorpusItem(currentProgress, current.id, answer, localDay())));
    setShownId(null);
    if (review || position !== null) setPosition(index + 1);
    focusPrompt();
  }

  async function startReview() {
    if (!due.length || pending) return;
    setPending(true);
    setError(false);
    try {
      const params = new URLSearchParams();
      for (const id of due) params.append('id', id);
      const response = await fetch('/' + locale + '/corpus/review?' + params, { cache: 'no-store' });
      if (!response.ok) throw new Error('Review unavailable');
      const result = await response.json() as { items: Item[] };
      if (!Array.isArray(result.items)) throw new Error('Invalid review');
      const received = new Set(result.items.map((item) => item.id));
      const absent = new Set(due.filter((id) => !received.has(id)));
      if (absent.size) {
        // Only discard old aliases after verifying the new corpus. A failed request tells us nothing.
        const saved = parseCorpusProgress(currentSnapshot());
        save(storageKey, JSON.stringify(Object.fromEntries(Object.entries(saved).filter(([id]) => !absent.has(id)))));
      }
      if (result.items.length === 0) return;
      setReview(result.items);
      setPosition(0);
      setShownId(null);
      focusPrompt();
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  function returnToLesson() {
    setReview(null);
    setShownId(null);
    setPosition(null);
    setError(false);
    focusPrompt();
  }

  return <section className={styles.session} aria-label={vi ? 'Phiên tự học' : 'Study session'}>
    <header className={styles.header}>
      <div>
        <p className={styles.kicker}>{review ? (vi ? 'Ôn đến hạn' : 'Due review') : (vi ? 'Tự nhớ trước khi lật' : 'Recall before revealing')}</p>
        <p className={styles.progress} role="status">{completed}/{deck.length} {vi ? 'thẻ đã làm' : 'cards completed'}</p>
      </div>
      {review
        ? <Button variant="secondary" onClick={returnToLesson}>{vi ? 'Về lượt học' : 'Back to study'}</Button>
        : <Button variant="secondary" disabled={due.length === 0 || pending} onClick={() => void startReview()}>
            {vi ? 'Ôn đến hạn' : 'Review due cards'} ({due.length})
          </Button>}
    </header>
    {error && <p role="alert">{vi ? 'Chưa tải được thẻ cần ôn. Anh/chị có thể thử lại.' : 'Could not load due cards. Try again.'}</p>}
    {current ? <div className={styles.card} key={current.id}>
      <p className={styles.kicker}>{current.kind === 'word' ? (vi ? 'Từ vựng' : 'Vocabulary') : (vi ? 'Câu ví dụ' : 'Example sentence')}</p>
      <p className={styles.prompt} lang="bi" tabIndex={-1} ref={prompt}>{current.bi}</p>
      <div className={styles.answer} aria-live="polite">
        {visible ? <p lang="vi">{current.vi}</p>
          : <p>{vi ? 'Thử nhớ nghĩa tiếng Việt rồi lật thẻ.' : 'Recall the Vietnamese meaning, then reveal it.'}</p>}
      </div>
      {visible ? <div className={styles.actions}>
        <button type="button" className="button button-secondary" ref={firstGrade} onClick={() => grade('again')}>{vi ? 'Chưa nhớ' : 'Not yet'}</button>
        <Button onClick={() => grade('remembered')}>{vi ? 'Đã nhớ' : 'Remembered'}</Button>
      </div> : <Button onClick={() => { setShownId(current.id); requestAnimationFrame(() => firstGrade.current?.focus()); }}>{vi ? 'Xem nghĩa' : 'Reveal meaning'}</Button>}
    </div> : <div className={styles.card}>
      <Image className={styles.completionStamp} src="/images/yumi-atlas/state-session-stamp.svg" width={136} height={100} unoptimized alt="" />
      <p className={styles.prompt} tabIndex={-1} ref={prompt}>{vi ? 'Xong lượt này.' : 'Session complete.'}</p>
      <p>{vi ? 'Thẻ chưa nhớ sẽ được ôn lại ngày mai. Thẻ đã nhớ được giãn dần.' : 'Missed cards return tomorrow. Remembered cards are spaced out.'}</p>
      {!review && <Button variant="secondary" onClick={() => { setPosition(0); focusPrompt(); }}>
        {vi ? 'Luyện lại lượt này' : 'Practise this session again'}
      </Button>}
    </div>}
    <p className={styles.note}>{volatile
      ? (vi ? 'Trình duyệt không lưu được tiến độ. Lịch ôn chỉ giữ trong tab này.' : 'Progress could not be saved. This tab keeps it until you close or reload it.')
      : vi
      ? 'Lịch ôn lưu trong trình duyệt này, không đồng bộ tài khoản.'
      : 'Review history is saved in this browser, not synced to an account.'}</p>
  </section>;
}
