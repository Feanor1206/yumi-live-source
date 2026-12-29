'use client';

import dynamic from 'next/dynamic';
import Image from 'next/image';
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Loading } from '@/components/status';
import { askYumi } from '@/features/assistant/actions';
import { isCoachQuery } from '@/features/assistant/coach';
import { useYumiCoach } from '@/features/assistant/hooks';
import type { SocraticDeckSource, SocraticSeed } from '@/features/assistant/socratic';
import type { AssistantMode, YumiPose } from '@/features/assistant/types';
import type { AppLocale } from '@/i18n/routing';
import { AskPanel, type AskTurn } from './ask-panel';
import type { TurnReply } from './ask-reply-card';

const CoachPanel = dynamic(() => import('./coach-panel'), { loading: () => <Loading /> });
const SocraticQuizPanel = dynamic(() => import('./socratic-quiz-panel'), { loading: () => <Loading /> });

const tabs: ReadonlyArray<{ id: AssistantMode; labelKey: 'tabAsk' | 'tabCoach' | 'tabQuiz' }> = [
  { id: 'ask', labelKey: 'tabAsk' },
  { id: 'coach', labelKey: 'tabCoach' },
  { id: 'quiz', labelKey: 'tabQuiz' },
];

export type AssistantWorkspaceProps = {
  locale: AppLocale;
  initialQuery?: string;
  initialMode?: AssistantMode;
  requestKey?: number;
  compact?: boolean;
  onPoseChange?: (pose: YumiPose | undefined) => void;
  onBeat?: (value: number) => void;
  onNavigate?: () => void;
  onModeChange?: (mode: AssistantMode) => void;
  onQuerySubmitted?: (query: string) => void;
};

export function AssistantWorkspace({
  locale,
  initialQuery = '',
  initialMode = 'ask',
  requestKey = 0,
  compact = false,
  onPoseChange,
  onBeat,
  onNavigate,
  onModeChange,
  onQuerySubmitted,
}: AssistantWorkspaceProps) {
  const t = useTranslations('assistant');
  const idPrefix = useId();
  const coach = useYumiCoach();
  const [mode, setMode] = useState<AssistantMode>(initialMode);
  const [prevRequestKey, setPrevRequestKey] = useState(requestKey);
  const [panelPose, setPanelPose] = useState<YumiPose | undefined>(undefined);
  const [turns, setTurns] = useState<AskTurn[]>([]);
  const [pendingGen, setPendingGen] = useState<number | null>(null);
  const [handledRequestKey, setHandledRequestKey] = useState<number | null>(null);
  const [quizSource, setQuizSource] = useState<SocraticDeckSource>('starter');
  const [quizSeed, setQuizSeed] = useState<SocraticSeed | null>(null);
  const [quizKey, setQuizKey] = useState(0);

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const mountedRef = useRef(true);
  const nextTurnIdRef = useRef(0);
  const beatCounterRef = useRef(0);
  const requestGenRef = useRef(0);
  const handledRequestRef = useRef<number | null>(null);
  const latestRef = useRef({
    coachPlan: coach.plan,
    onPoseChange,
    onBeat,
    onModeChange,
    onQuerySubmitted,
  });

  if (requestKey !== prevRequestKey) {
    setPrevRequestKey(requestKey);
    setMode(initialMode);
    setPanelPose(undefined);
    setPendingGen(null);
  }

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    latestRef.current = {
      coachPlan: coach.plan,
      onPoseChange,
      onBeat,
      onModeChange,
      onQuerySubmitted,
    };
  });

  const activePose: YumiPose | undefined = panelPose ?? (mode === 'coach' ? coach.plan.pose : undefined);

  useEffect(() => {
    latestRef.current.onPoseChange?.(activePose);
  }, [activePose]);

  useEffect(() => {
    latestRef.current.onModeChange?.(mode);
  }, [mode]);

  const emitBeat = useCallback(() => {
    beatCounterRef.current += 1;
    latestRef.current.onBeat?.(beatCounterRef.current);
  }, []);

  const appendTurn = useCallback((questionText: string, reply: TurnReply) => {
    nextTurnIdRef.current += 1;
    const id = nextTurnIdRef.current;
    setTurns((previous) => [...previous, { id, question: questionText, reply }]);
    emitBeat();
  }, [emitBeat]);

  const trimmedInitialQuery = initialQuery.trim();
  const hasPendingInitialQuery = Boolean(trimmedInitialQuery) && handledRequestKey !== requestKey;
  const waitingForCoach = hasPendingInitialQuery && isCoachQuery(trimmedInitialQuery) && coach.isLoading;
  const askPending = pendingGen !== null || hasPendingInitialQuery;

  const handleSubmitQuery = useCallback((rawText: string, onClear: () => void) => {
    const text = rawText.trim();
    if (!text || askPending) return;

    latestRef.current.onQuerySubmitted?.(text);

    if (isCoachQuery(text)) {
      appendTurn(text, { status: 'coach', plan: latestRef.current.coachPlan });
      onClear();
      return;
    }

    const gen = ++requestGenRef.current;
    setPendingGen(gen);
    void askYumi(text, locale)
      .catch(() => ({ status: 'unavailable' } as const))
      .then((reply) => {
        if (!mountedRef.current || requestGenRef.current !== gen) return;
        setPendingGen((current) => (current === gen ? null : current));
        appendTurn(text, reply);
        if (reply.status !== 'unavailable') onClear();
      });
  }, [appendTurn, askPending, locale]);

  useEffect(() => {
    const gen = ++requestGenRef.current;
    if (!trimmedInitialQuery) {
      handledRequestRef.current = requestKey;
      return () => {
        requestGenRef.current += 1;
      };
    }

    if (handledRequestRef.current === requestKey || waitingForCoach) {
      return () => {
        requestGenRef.current += 1;
      };
    }

    let cancelled = false;
    latestRef.current.onQuerySubmitted?.(trimmedInitialQuery);

    const pendingReply: Promise<TurnReply> = isCoachQuery(trimmedInitialQuery)
      ? Promise.resolve({ status: 'coach', plan: latestRef.current.coachPlan })
      : askYumi(trimmedInitialQuery, locale).catch(() => ({ status: 'unavailable' } as const));

    void pendingReply.then((reply) => {
      if (cancelled || !mountedRef.current || requestGenRef.current !== gen) return;
      handledRequestRef.current = requestKey;
      setHandledRequestKey(requestKey);
      appendTurn(trimmedInitialQuery, reply);
    });

    return () => {
      cancelled = true;
      requestGenRef.current += 1;
    };
  }, [requestKey, trimmedInitialQuery, waitingForCoach, locale, appendTurn]);

  const handlePoseChange = useCallback((pose: YumiPose | undefined) => {
    setPanelPose(pose);
  }, []);

  function selectTab(next: AssistantMode) {
    setMode(next);
    setPanelPose(undefined);
  }

  function startQuizFromSeed(seed: SocraticSeed) {
    setQuizSeed(seed);
    setQuizSource(seed.kind === 'compound' ? 'compounds' : 'starter');
    setQuizKey((value) => value + 1);
    setMode('quiz');
    setPanelPose(undefined);
  }

  function startQuizFromCoach(source: SocraticDeckSource) {
    setQuizSeed(null);
    setQuizSource(source);
    setQuizKey((value) => value + 1);
    setMode('quiz');
    setPanelPose(undefined);
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabs.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    selectTab(tabs[nextIndex].id);
    tabRefs.current[nextIndex]?.focus();
  }

  return (
    <div className={compact ? 'assistant-workspace assistant-workspace-compact' : 'assistant-workspace stack-large'}>
      <div className="assistant-tabs" role="tablist" aria-label={t('modes')}>
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            ref={(element) => { tabRefs.current[index] = element; }}
            id={`${idPrefix}-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={mode === tab.id}
            aria-controls={`${idPrefix}-panel-${tab.id}`}
            tabIndex={mode === tab.id ? 0 : -1}
            onClick={() => selectTab(tab.id)}
            onKeyDown={(event) => handleTabKeyDown(event, index)}
          >
            {!compact && <Image className="assistant-mode-plate" src={`/images/yumi-atlas/assistant-${tab.id}.svg`}
              width={34} height={34} unoptimized alt="" />}
            {t(tab.labelKey)}
          </button>
        ))}
      </div>

      <div
        key={mode}
        id={`${idPrefix}-panel-${mode}`}
        role="tabpanel"
        aria-labelledby={`${idPrefix}-tab-${mode}`}
        className={compact ? 'assistant-panel assistant-panel-compact' : 'assistant-panel'}
      >
        {mode === 'ask' && (
          <AskPanel
            locale={locale}
            turns={turns}
            pending={askPending}
            compact={compact}
            onSubmitQuery={handleSubmitQuery}
            onQuizSeed={startQuizFromSeed}
            onOpenCoach={() => selectTab('coach')}
            onPoseChange={handlePoseChange}
            onNavigate={onNavigate}
          />
        )}
        {mode === 'coach' && (
          <CoachPanel
            plan={coach.plan}
            isLoading={coach.isLoading}
            isSignedIn={coach.isSignedIn}
            onStartQuiz={startQuizFromCoach}
            onNavigate={onNavigate}
          />
        )}
        {mode === 'quiz' && (
          <SocraticQuizPanel
            key={quizKey}
            locale={locale}
            learnerLang={coach.direction.learnerLang}
            targetLang={coach.direction.targetLang}
            weakestWords={coach.weakestWords}
            concepts={coach.concepts}
            initialSource={quizSource}
            seed={quizSeed}
            compact={compact}
            onClearSeed={() => setQuizSeed(null)}
            onPoseChange={handlePoseChange}
            onBeat={emitBeat}
            onNavigate={onNavigate}
          />
        )}
      </div>
    </div>
  );
}
