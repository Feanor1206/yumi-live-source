'use client';

import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { YumiChatLink } from '@/components/yumi/yumi-chat-link';
import type { Concept } from '@/features/study/hooks';

export function ConceptView({ concept, coverLang = null, showAskYumi = false, actions }: {
  concept: Concept;
  coverLang?: 'bi' | 'vi' | null;
  showAskYumi?: boolean;
  actions?: ReactNode;
}) {
  const player = useTranslations('player');
  const common = useTranslations('common');
  const study = useTranslations('study');
  const primary = concept.expressions.filter((expression) => expression.is_primary);
  const [revealed, setRevealed] = useState(false);
  const askTerm = primary.find((expression) => expression.lang === 'bi')?.text ?? primary[0]?.text ?? '';
  const hasActions = Boolean((showAskYumi && askTerm) || actions);

  return <div className={hasActions ? 'concept-view concept-view-split' : 'concept-view'}>
    <div className="concept-terms">
      {primary.map((expression, index) => {
        const covered = coverLang !== null && expression.lang === coverLang;
        const hidden = covered && !revealed;
        return <div className="between concept-row" key={expression.expression_id}>
          <div className="concept-entry">
            <span className="concept-lang-pill">{common(expression.lang)}</span>
            {!hidden && (
              index === 0
                ? <strong className="concept-headword" lang={expression.lang}>{expression.text}</strong>
                : <span className="concept-translation" lang={expression.lang}>{expression.text}</span>
            )}
            {covered && (
              <button
                key="cover-toggle"
                type="button"
                className={hidden ? 'concept-cover-btn' : 'concept-action-chip concept-cover-toggle'}
                aria-expanded={revealed}
                onClick={() => setRevealed((prev) => !prev)}
              >
                {hidden ? study('tapToReveal') : study('hideAgain')}
              </button>
            )}
          </div>
          {expression.audio[0] && (
            <audio
              controls
              preload="none"
              aria-label={hidden ? player('listen') : `${player('listen')} ${expression.text}`}
              src={expression.audio[0].url}
            />
          )}
        </div>;
      })}
    </div>
    {hasActions && <div className="concept-actions">
      {showAskYumi && askTerm && (
        <YumiChatLink
          href={`/assistant?q=${encodeURIComponent(askTerm)}`}
          query={askTerm}
          mode="ask"
          className="concept-action-chip"
          aria-label={`${common('askYumi')}: ${askTerm}`}
        >
          {common('askYumi')}
        </YumiChatLink>
      )}
      {actions}
    </div>}
  </div>;
}
