'use client';

import { useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent } from 'react';
import { ArrowLeftIcon, ArrowRightIcon } from '@/components/ui/icons';
import { WordScore } from './word-score';
import styles from './word-notebook.module.css';

type Card = { bi: string; vi: string; lookup: string };
type Labels = {
  bi: string; vi: string; title: string; recall: string; reveal: string;
  hide: string; previous: string; next: string;
};

const subscribeToHydration = () => () => {};
const folio = (value: number) => String(value).padStart(2, '0');

export function WordNotebook({ cards, labels }: { cards: Card[]; labels: Labels }) {
  const interactive = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const [index, setIndex] = useState(0);
  const [recall, setRecall] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const leaf = useRef<HTMLDivElement>(null);
  const returnToReveal = useRef(false);
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null);
  const multiple = cards.length > 1;
  const card = cards[index];

  // WordScore keys the definition by word. Retain keyboard focus when that button remounts.
  useLayoutEffect(() => {
    if (returnToReveal.current) {
      leaf.current?.querySelector<HTMLButtonElement>('button[aria-expanded]')?.focus({ preventScroll: true });
      returnToReveal.current = false;
    }
  }, [index]);

  if (!card) return null;

  function turn(destination: number) {
    setIndex((destination + cards.length) % cards.length);
    setRevealed(false);
  }

  function navigate(event: KeyboardEvent<HTMLElement>) {
    if (!multiple || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return;
    let destination: number;
    switch (event.key) {
      case 'ArrowLeft': destination = index - 1; break;
      case 'ArrowRight': destination = index + 1; break;
      case 'Home': destination = 0; break;
      case 'End': destination = cards.length - 1; break;
      default: return;
    }
    event.preventDefault();
    if (destination === index) return;
    returnToReveal.current = event.target instanceof HTMLButtonElement && event.target.hasAttribute('aria-expanded');
    turn(destination);
  }

  function startSwipe(event: PointerEvent<HTMLDivElement>) {
    swipe.current = null;
    if (!multiple || !event.isPrimary || event.pointerType !== 'touch') return;
    if (event.target instanceof Element && event.target.closest('a, button')) return;
    swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }

  function endSwipe(event: PointerEvent<HTMLDivElement>) {
    const start = swipe.current;
    swipe.current = null;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    if (Math.abs(dx) >= 48 && Math.abs(dx) > 1.6 * Math.abs(event.clientY - start.y)) {
      turn(index + (dx < 0 ? 1 : -1));
    }
  }

  return (
    <section className={styles.book} aria-label={labels.title} onKeyDown={navigate}>
      <div className={styles.cover} data-multiple={multiple}>
        <span className={styles.spine} aria-hidden="true">{labels.title}</span>
        <span className={styles.ribbon} aria-hidden="true" />
        <div className={styles.top}>
          <button type="button" className={styles.mode} disabled={!interactive} aria-pressed={recall}
            onClick={() => { setRecall(!recall); setRevealed(false); }}>
            <span className={styles.indicator} aria-hidden="true" />
            {labels.recall}
          </button>
          <div className={styles.folio} aria-hidden="true">
            <span className={styles.ticks}>
              {cards.map((entry, i) => <i key={entry.bi} data-current={i === index} />)}
            </span>
            <span>{folio(index + 1)} <span className={styles.slash}>/</span> {folio(cards.length)}</span>
          </div>
        </div>
        <div className={styles.leaf} ref={leaf} onPointerDown={startSwipe} onPointerUp={endSwipe}
          onPointerCancel={() => { swipe.current = null; }}>
          <WordScore words={card} languages={{ bi: labels.bi, vi: labels.vi }} lookup={card.lookup}
            recall={recall} revealed={revealed} onReveal={() => setRevealed(!revealed)}
            revealLabel={labels.reveal} hideLabel={labels.hide} />
        </div>
        {multiple && (
          <div className={styles.turns}>
            <button type="button" disabled={!interactive} aria-label={labels.previous} title={labels.previous}
              aria-keyshortcuts="ArrowLeft" onClick={() => turn(index - 1)}>
              <ArrowLeftIcon aria-hidden="true" />
            </button>
            <button type="button" disabled={!interactive} aria-label={labels.next} title={labels.next}
              aria-keyshortcuts="ArrowRight" onClick={() => turn(index + 1)}>
              <ArrowRightIcon aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      <p className={styles.announce} role="status" aria-atomic="true">
        {index + 1}/{cards.length}: <span lang="bi">{card.bi}</span>
        {(!recall || revealed) && <> · <span lang="vi">{card.vi}</span></>}
      </p>
    </section>
  );
}
