'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import type { SocraticSeed } from '@/features/assistant/socratic';
import { maxQuestionLength, type YumiPose } from '@/features/assistant/types';
import { useClipAudio } from '@/features/speech/use-clip-audio';
import type { AppLocale } from '@/i18n/routing';
import { ReplyCard, type TurnReply } from './ask-reply-card';

export type AskTurn = { id: number; question: string; reply: TurnReply };

export function AskPanel({
  locale,
  turns,
  pending,
  compact = false,
  onSubmitQuery,
  onQuizSeed,
  onOpenCoach,
  onPoseChange,
  onNavigate,
}: {
  locale: AppLocale;
  turns: readonly AskTurn[];
  pending: boolean;
  compact?: boolean;
  onSubmitQuery: (text: string, onClear: () => void) => void;
  onQuizSeed: (seed: SocraticSeed) => void;
  onOpenCoach: () => void;
  onPoseChange: (pose: YumiPose | undefined) => void;
  onNavigate?: () => void;
}) {
  const t = useTranslations('assistant');
  const pet = useTranslations('pet');
  const field = useRef<HTMLTextAreaElement>(null);
  const latestTurnRef = useRef<HTMLElement>(null);
  const pendingIndicatorRef = useRef<HTMLParagraphElement>(null);
  const [question, setQuestion] = useState('');
  const { playingUrl, toggle } = useClipAudio();

  const examples = [
    t('exampleWord'),
    t('exampleReview'),
    t('exampleMistakes'),
    t('exampleCompound'),
    t('exampleCoach'),
  ];

  useEffect(() => {
    if (playingUrl) onPoseChange('listen');
    else onPoseChange(undefined);
  }, [playingUrl, onPoseChange]);

  useEffect(() => {
    if (!compact) return;
    const target = pending ? pendingIndicatorRef.current : latestTurnRef.current;
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ block: 'nearest' });
    }
  }, [compact, turns.length, pending]);

  function runQuery(rawText: string) {
    const text = rawText.trim();
    if (!text || pending) return;
    onSubmitQuery(text, () => setQuestion(''));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    runQuery(question);
  }

  const transcript = (
    <div role="log" aria-label={t('conversation')} className="assistant-transcript">
      {turns.map((turn, index) => (
        <article
          className="assistant-turn"
          key={turn.id}
          ref={index === turns.length - 1 ? latestTurnRef : undefined}
        >
          <p className="assistant-question">{turn.question}</p>
          <ReplyCard
            reply={turn.reply}
            locale={locale}
            playingUrl={playingUrl}
            onToggleAudio={(url) => toggle(url)}
            onQuizSeed={onQuizSeed}
            onOpenCoach={onOpenCoach}
            onNavigate={onNavigate}
          />
        </article>
      ))}
    </div>
  );

  if (compact) {
    return (
      <div className="assistant-ask assistant-ask-compact">
        <div className="assistant-chat-scroll">
          {!turns.length && !pending && (
            <div className="assistant-chat-welcome">
              <p>{pet('chatWelcome')}</p>
              <div role="group" className="assistant-examples" aria-label={t('examples')}>
                {examples.map((example) => (
                  <Button
                    key={example}
                    type="button"
                    variant="secondary"
                    onClick={() => runQuery(example)}
                  >
                    {example}
                  </Button>
                ))}
              </div>
            </div>
          )}
          {transcript}
          {pending && (
            <p ref={pendingIndicatorRef} className="assistant-typing" role="status" aria-live="polite">
              {t('searching')}
            </p>
          )}
        </div>
        <form className="assistant-composer" onSubmit={submit}>
          <textarea
            ref={field}
            className="control"
            rows={1}
            required
            maxLength={maxQuestionLength}
            aria-label={t('question')}
            placeholder={pet('chatPlaceholder')}
            value={question}
            onChange={(event) => setQuestion(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === 'Enter' && (!event.shiftKey || event.ctrlKey || event.metaKey)) {
                event.preventDefault();
                runQuery(question);
              }
            }}
            readOnly={pending}
          />
          <Button type="submit" disabled={pending || !question.trim()}>
            {pending ? t('searching') : t('send')}
          </Button>
        </form>
      </div>
    );
  }

  return (
    <div className="stack-large">
      <form className="panel assistant-form" onSubmit={submit}>
        <label className="field">
          <span>{t('question')}</span>
          <textarea
            ref={field}
            className="control"
            rows={2}
            required
            maxLength={maxQuestionLength}
            placeholder={pet('chatPlaceholder')}
            value={question}
            onChange={(event) => setQuestion(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                event.preventDefault();
                runQuery(question);
              }
            }}
            readOnly={pending}
          />
        </label>
        <Button type="submit" disabled={pending || !question.trim()}>
          {pending ? t('searching') : t('send')}
        </Button>
      </form>
      {!turns.length && !pending && (
        <div role="group" className="assistant-examples-tray" aria-label={t('examples')}>
          <p className="assistant-examples-label">{t('examples')}</p>
          <div className="assistant-examples">
            {examples.map((example) => (
              <Button
                key={example}
                type="button"
                variant="secondary"
                onClick={() => {
                  setQuestion(example);
                  field.current?.focus();
                }}
              >
                {example}
              </Button>
            ))}
          </div>
        </div>
      )}
      {transcript}
    </div>
  );
}
