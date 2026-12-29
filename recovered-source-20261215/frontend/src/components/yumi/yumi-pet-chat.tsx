'use client';

import '@/app/[locale]/(public)/assistant/assistant.css';
import '@/app/styles/yumi-pet-chat.css';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { AppProviders } from '@/components/app-providers';
import { AssistantWorkspace } from '@/components/assistant/assistant-workspace';
import type { AssistantMode, YumiPose } from '@/features/assistant/types';
import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/routing';
import { YUMI_POSE_ART_MAP } from './yumi-character';

type YumiPetChatProps = {
  dialogId: string;
  locale: AppLocale;
  side: 'left' | 'right';
  initialQuery: string;
  initialMode: AssistantMode;
  requestKey: number;
  onBackToPet: () => void;
  onClose: () => void;
  onNavigate: () => void;
  onPoseChange: (pose: YumiPose | undefined) => void;
  onBeat: (value?: number) => void;
};

function buildAssistantHref(mode: AssistantMode, query: string): string {
  const params = new URLSearchParams();
  if (mode !== 'ask') {
    params.set('mode', mode);
  } else {
    const trimmed = query.trim();
    if (trimmed) params.set('q', trimmed);
  }
  const qs = params.toString();
  return qs ? `/assistant?${qs}` : '/assistant';
}

export function YumiPetChat({
  dialogId,
  locale,
  side,
  initialQuery,
  initialMode,
  requestKey,
  onBackToPet,
  onClose,
  onNavigate,
  onPoseChange,
  onBeat,
}: YumiPetChatProps) {
  const t = useTranslations('pet');
  const chatTitleId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [activeMode, setActiveMode] = useState<AssistantMode>(initialMode);
  const [latestQuery, setLatestQuery] = useState<string>(initialQuery);
  const [prevRequestKey, setPrevRequestKey] = useState(requestKey);

  if (requestKey !== prevRequestKey) {
    setPrevRequestKey(requestKey);
    setActiveMode(initialMode);
    setLatestQuery(initialQuery);
  }

  useEffect(() => {
    headingRef.current?.focus();
  }, [requestKey]);

  const fullPageHref = buildAssistantHref(activeMode, latestQuery);

  return (
    <div
      id={dialogId}
      role="dialog"
      aria-modal="false"
      aria-labelledby={chatTitleId}
      className="yumi-pet-chat"
      data-side={side}
    >
      <header className="yumi-pet-chat-head">
        <div className="yumi-pet-chat-brand">
          <span className="yumi-pet-chat-badge" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element -- Small cached Yumi portrait icon matching the floating mascot. */}
            <img
              src={YUMI_POSE_ART_MAP.wave}
              alt=""
              width={36}
              height={36}
              draggable={false}
              decoding="async"
              className="yumi-pet-chat-avatar"
            />
          </span>
          <div className="yumi-pet-chat-titles">
            <h2 ref={headingRef} id={chatTitleId} tabIndex={-1} className="yumi-pet-chat-title">
              {t('chatTitle')}
            </h2>
            <p className="yumi-pet-chat-subtitle">{t('chatSubtitle')}</p>
          </div>
        </div>

        <div className="yumi-pet-chat-controls">
          <button
            type="button"
            className="yumi-pet-chat-icon-btn"
            aria-label={t('backToPet')}
            title={t('backToPet')}
            onClick={onBackToPet}
          >
            <svg
              viewBox="0 0 20 20"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M12.5 5L7.5 10l5 5" />
            </svg>
          </button>

          <Link
            href={fullPageHref}
            prefetch={false}
            className="yumi-pet-chat-icon-btn"
            aria-label={t('expandAssistant')}
            title={t('expandAssistant')}
            onClick={onNavigate}
          >
            <svg
              viewBox="0 0 20 20"
              width="17"
              height="17"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M11.5 3.5h5v5" />
              <path d="M16.5 3.5l-6.5 6.5" />
              <path d="M9 4.5H5a1.5 1.5 0 0 0-1.5 1.5v9A1.5 1.5 0 0 0 5 16.5h9a1.5 1.5 0 0 0 1.5-1.5v-4" />
            </svg>
          </Link>

          <button
            type="button"
            className="yumi-pet-chat-icon-btn yumi-pet-chat-close"
            aria-label={t('closeChat')}
            title={t('closeChat')}
            onClick={onClose}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
      </header>

      <div className="yumi-pet-chat-body">
        <AppProviders>
          <AssistantWorkspace
            locale={locale}
            initialQuery={initialQuery}
            initialMode={initialMode}
            requestKey={requestKey}
            compact
            onPoseChange={onPoseChange}
            onBeat={onBeat}
            onNavigate={onNavigate}
            onModeChange={setActiveMode}
            onQuerySubmitted={setLatestQuery}
          />
        </AppProviders>
      </div>
    </div>
  );
}
