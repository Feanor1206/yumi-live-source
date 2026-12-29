'use client';

import Image from 'next/image';
import { MotionPlate } from '@/components/yumi/motion-plate';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { HibiscusIcon } from '@/components/ui/icons';
import { YumiArtHeader, YumiProp } from '@/components/yumi/art';
import { useCurrentUser } from '@/features/auth/hooks';
import { collectPairs, flipCard, hideMismatch, startRound, type Pair, type Round } from '@/features/play/memory';
import { useMyWords } from '@/features/study/hooks';
import { emitYumiReaction } from '@/features/yumi/pet-events';
import { Link } from '@/i18n/navigation';
import { Landfall, TideMark } from '@/player/tide-mark';
import art from './activities.module.css';
import tide from './memory-tide.module.css';

const activities = [
  ['recall', 'recallNav', 'Nhìn gợi ý, nhớ lại từ.', 'Recall a word from a clue.'],
  ['shadowing', 'shadowingNav', 'Nghe rồi nhắc lại.', 'Listen and repeat.'],
  ['builder', 'builderNav', 'Xếp các từ thành câu.', 'Put words in order.'],
  ['dictation', 'dictationNav', 'Viết lại điều bạn nghe.', 'Write what you hear.'],
  ['phrasebook', 'phrasebookNav', 'Tìm câu theo tình huống.', 'Find a phrase by situation.'],
  ['compounds', 'compoundNav', 'Ghép từ, khám phá nghĩa.', 'Combine words to form new ones.'],
] as const;

function ActivityShelf() {
  const t = useTranslations('play');
  const vi = useLocale() === 'vi';
  return (
    <section className={art.shelf} aria-labelledby="other-activities">
      <h2 id="other-activities">{vi ? 'Luyện thêm' : 'More ways to practise'}</h2>
      <ul>
        {activities.map(([slug, label, hintVi, hintEn]) => (
          <li key={slug}>
            <Link href={`/play/${slug}`} prefetch={false} className={art.choice}>
              <Image alt="" aria-hidden="true" unoptimized width={240} height={160}
                src={`/images/yumi-atlas/activity-${slug}.svg`} />
              <span><strong>{t(label)}</strong><small>{vi ? hintVi : hintEn}</small></span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

const sizes = [4, 6] as const;
type Size = (typeof sizes)[number];
type ActiveGame = { round: Round; size: Size; deck: 'learned' | 'starter'; recordKey: string; previousBest: number | null };

function readBest(key: string, minimum: number) {
  try {
    const score = Number(localStorage.getItem(key));
    return Number.isSafeInteger(score) && score >= minimum ? score : null;
  } catch {
    return null;
  }
}

export function MemoryGame({ starter }: { starter: Pair[] }) {
  const t = useTranslations('play');
  const common = useTranslations('common');
  const user = useCurrentUser().data;
  const words = useMyWords(user?.active_course_id ?? null, 'weakest');
  const learned = useMemo(
    () => collectPairs(words.data?.pages.flatMap(({ concepts }) => concepts.map(
      ({ concept_id, expressions }) => ({ id: concept_id, expressions }),
    )) ?? []),
    [words.data],
  );
  const [size, setSize] = useState<Size>(4);
  const [active, setActive] = useState<ActiveGame | null>(null);
  const played = useRef(false);
  const startButton = useRef<HTMLButtonElement>(null);
  const firstCard = useRef<HTMLButtonElement>(null);
  const resultTitle = useRef<HTMLHeadingElement>(null);
  const lastReacted = useRef<{ cards: Round['cards'] | undefined; moves: number }>({ cards: undefined, moves: 0 });

  const deck = learned.length >= size ? 'learned' : 'starter';
  const round = active?.round;
  const cards = round?.cards;
  const open = round?.open;
  const finished = !!active && active.round.matched.length === active.size;
  const newRecord = finished && (active.previousBest === null || active.round.moves < active.previousBest);
  const best = newRecord ? active.round.moves : active?.previousBest;

  useEffect(() => {
    if (open?.length !== 2) return;
    const timer = window.setTimeout(() => setActive((game) => {
      if (!game || game.round.open !== open) return game;
      return { ...game, round: hideMismatch(game.round, open) };
    }), 950);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (cards) firstCard.current?.focus({ preventScroll: true });
    else if (played.current) startButton.current?.focus({ preventScroll: true });
  }, [cards]);

  useEffect(() => {
    if (!finished || !active) return;
    resultTitle.current?.focus({ preventScroll: true });
    const stored = readBest(active.recordKey, active.size);
    if (stored !== null && stored <= active.round.moves) return;
    try { localStorage.setItem(active.recordKey, String(active.round.moves)); } catch { /* Private browsing can disable storage. */ }
  }, [active, finished]);

  useEffect(() => {
    if (!round || !round.feedback || round.moves === 0) return;
    if (lastReacted.current.cards === round.cards && lastReacted.current.moves === round.moves) return;
    lastReacted.current = { cards: round.cards, moves: round.moves };
    emitYumiReaction(round.feedback === 'match' ? 'celebrate' : 'encourage');
  }, [round]);

  function play() {
    const recordKey = `yumi.memory.best.v1.${user?.id ?? 'guest'}.${deck}.${size}`;
    played.current = true;
    setActive({ round: startRound(deck === 'learned' ? learned : starter, size), size, deck, recordKey, previousBest: readBest(recordKey, size) });
  }

  function flip(id: string) {
    setActive((game) => {
      if (!game) return game;
      const next = flipCard(game.round, id);
      return next === game.round ? game : { ...game, round: next };
    });
  }

  return <section className="memory-shell stack-large" aria-labelledby="memory-title">
    {!active ? (
      <header className={art.hero}>
        <h1 id="memory-title">{t('title')}</h1>
        <p>{t('instructions')}</p>
        <MotionPlate width={320} height={200} loading="eager"
          src="/images/yumi-atlas/activity-memory.svg" />
      </header>
    ) : (
      <YumiArtHeader headingId="memory-title" title={t('title')} detail={t('instructions')} motif="cards"
        beat={round && round.matched.length ? round.matched.length : undefined} />
    )}

    {!active || !round ? <div className="memory-setup stack">
      <fieldset className="memory-size"><legend>{t('chooseSize')}</legend>
        {sizes.map((option) => <label key={option}>
          <input type="radio" name="memory-size" value={option} checked={option === size} onChange={() => setSize(option)} />
          {t('size', { count: option })}
        </label>)}
      </fieldset>
      <div className="between">
        <p className="small muted">{t(deck)}</p>
        <Button ref={startButton} type="button" onClick={play}>{t('start')}</Button>
      </div>
    </div> : <div className="memory-table stack">
      <div className="between memory-score">
        <div className="line">
          <strong>{t('moves', { count: round.moves })}</strong>
          {best !== null && best !== undefined && <span className="muted">{t('best', { count: best })}</span>}
        </div>
        <Button type="button" variant="plain" onClick={() => setActive(null)}>{t('restart')}</Button>
      </div>
      <div className="memory-progress">
        <span>{t('progress', { matched: round.matched.length, total: active.size })}</span>
        <progress className="progress-meter" aria-label={t('progress', { matched: round.matched.length, total: active.size })}
          value={round.matched.length} max={active.size} />
      </div>
      <ul className={`memory-board ${tide.board}`} data-pairs={active.size} aria-label={t(active.deck)}>
        {round.cards.map((card, index) => {
          const matched = round.matched.includes(card.pairId);
          const revealed = matched || round.open.includes(card.id);
          const state = matched ? 'matched' : revealed ? 'open' : 'hidden';
          return <li key={card.id}>
            <button ref={index === 0 ? firstCard : undefined} type="button" className="memory-card"
              aria-label={revealed ? undefined : t('hidden', { number: index + 1 })}
              aria-disabled={revealed || round.open.length === 2} data-state={state}
              data-ebb={(state === 'open' && round.open.length === 2) || undefined} onClick={() => flip(card.id)}>
              <span className="memory-card-inner">
                <span className="memory-face memory-back" aria-hidden="true"><HibiscusIcon /></span>
                <span className="memory-face memory-front" aria-hidden={!revealed}>
                  <span className="memory-language">{common(card.lang)}</span>
                  <strong lang={card.lang}>{card.text}</strong>
                  {matched && <><TideMark verdict="correct" paired /><span className="sr-only">{t('paired')}</span></>}
                </span>
              </span>
            </button>
          </li>;
        })}
      </ul>
      {finished ? <div className="memory-result between yumi-inline-feedback">
        <YumiProp prop="stamp" loading="eager" />
        <div><h2 ref={resultTitle} tabIndex={-1}>{t('complete')}</h2>
          {newRecord && <p>{t('record')}</p>}
          <Landfall />
        </div>
        <Button type="button" onClick={play}>{t('again')}</Button>
      </div> : <p className="memory-feedback" role="status">{round.feedback && t(round.feedback)}</p>}
    </div>}
    {!active && <ActivityShelf />}
  </section>;
}
