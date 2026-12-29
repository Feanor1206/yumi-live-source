'use client';

import type { FormEvent, RefObject } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { VolumeIcon } from '@/components/ui/icons';
import type { ConfidenceLevel, RecallCard, RecallDirection, RecallSource } from '@/features/play/recall';

const directions: ReadonlyArray<{ value: RecallDirection; key: 'dirProductive' | 'dirReceptive' | 'dirMixed' }> = [
  { value: 'productive', key: 'dirProductive' },
  { value: 'receptive', key: 'dirReceptive' },
  { value: 'mixed', key: 'dirMixed' },
];

const roundSizes = [6, 10] as const;
export type RoundSize = (typeof roundSizes)[number];

const confidenceOptions: ReadonlyArray<{ value: ConfidenceLevel; key: 'confidenceSure' | 'confidenceShaky' | 'confidenceGuessing'; shortcut: string }> = [
  { value: 'sure', key: 'confidenceSure', shortcut: 'Alt+1' },
  { value: 'shaky', key: 'confidenceShaky', shortcut: 'Alt+2' },
  { value: 'guessing', key: 'confidenceGuessing', shortcut: 'Alt+3' },
];

export function RecallSourceBadge({ source }: { source: RecallSource }) {
  const t = useTranslations('recall');
  const play = useTranslations('play');
  const label = source === 'gap' ? t('sourceGap')
    : source === 'leeches' ? t('sourceLeeches')
    : source === 'saved' ? t('sourceSaved')
    : source === 'weak' ? t('sourceLearned')
    : source === 'compounds' ? play('compoundNav')
    : t('sourceStarter');
  return <span className="chip">{label}</span>;
}

export function RecallSetupView({
  savedCount,
  direction,
  roundSize,
  resolvedSource,
  onDirectionChange,
  onRoundSizeChange,
  onStart,
}: {
  savedCount?: number;
  direction: RecallDirection;
  roundSize: RoundSize;
  resolvedSource: RecallSource;
  onDirectionChange: (value: RecallDirection) => void;
  onRoundSizeChange: (value: RoundSize) => void;
  onStart: () => void;
}) {
  const t = useTranslations('recall');
  return <div className="panel stack-large">
    <fieldset className="recall-options">
      <legend>{t('direction')}</legend>
      {directions.map(({ value, key }) => <label key={value}>
        <input type="radio" name="recall-direction" value={value} checked={direction === value} onChange={() => onDirectionChange(value)} />
        {t(key)}
      </label>)}
    </fieldset>
    {savedCount !== undefined && savedCount <= 6
      ? <p>{t('savedRoundSize', { count: savedCount })}</p>
      : <fieldset className="recall-options">
        <legend>{t('roundSize')}</legend>
        {roundSizes.map((size) => <label key={size}>
          <input type="radio" name="recall-size" value={size} checked={roundSize === size} onChange={() => onRoundSizeChange(size)} />
          {t('cardsCount', { count: Math.min(size, savedCount ?? size) })}
        </label>)}
      </fieldset>}
    <div className="between">
      <RecallSourceBadge source={resolvedSource} />
      <Button type="button" onClick={onStart}>{t('start')}</Button>
    </div>
    <p className="small muted">{t('localNote')}</p>
  </div>;
}

export function RecallPromptCard({ card, playingUrl, onToggleAudio }: {
  card: RecallCard;
  playingUrl: string | null;
  onToggleAudio: (url?: string) => void;
}) {
  const common = useTranslations('common');
  const player = useTranslations('player');
  return <div className="recall-prompt-card">
    <div className="recall-prompt-copy">
      <span className="small muted">{common(card.promptLang)}</span>
      <p className="recall-prompt-text" lang={card.promptLang}>{card.prompt}</p>
    </div>
    {card.audioUrl && (
      <button type="button" className="recall-audio-btn"
        aria-label={player('listen')}
        aria-pressed={playingUrl === card.audioUrl}
        onClick={() => onToggleAudio(card.audioUrl)}>
        <VolumeIcon width={20} height={20} />
      </button>
    )}
  </div>;
}

export function RecallAnswerForm({
  card,
  typed,
  confidence,
  hintTier,
  inputRef,
  onTypedChange,
  onConfidenceChange,
  onHint,
  onSubmit,
}: {
  card: RecallCard;
  typed: string;
  confidence: ConfidenceLevel;
  hintTier: number;
  inputRef: RefObject<HTMLInputElement | null>;
  onTypedChange: (value: string) => void;
  onConfidenceChange: (value: ConfidenceLevel) => void;
  onHint: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const t = useTranslations('recall');
  const common = useTranslations('common');
  return <form className="stack" onSubmit={onSubmit}>
    <label className="field">
      <span>{t('answerLabel')} ({common(card.answerLang)})</span>
      <input ref={inputRef} className="control" lang={card.answerLang} value={typed}
        onChange={(event) => onTypedChange(event.currentTarget.value)} />
    </label>
    <fieldset className="recall-confidence">
      <legend>{t('confidenceLabel')}</legend>
      {confidenceOptions.map(({ value, key, shortcut }) => <label key={value}>
        <input type="radio" name="recall-confidence" value={value} checked={confidence === value}
          onChange={() => onConfidenceChange(value)} />
        <span>{t(key)}</span>
        <span className="recall-shortcut" aria-hidden="true">{shortcut}</span>
      </label>)}
    </fieldset>
    <p className="small muted">{t('confidenceShortcut')}</p>
    <div className="line">
      <Button type="submit" disabled={!typed.trim()}>{t('check')}</Button>
      {hintTier < 3 && (
        <Button type="button" variant="secondary" onClick={onHint}>
          {t('hint', { tier: hintTier + 1 })}
        </Button>
      )}
    </div>
  </form>;
}
