'use client';

import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import { playChime } from '@/features/audio/tactile-chimes';
import {
  evaluateDailyQuests,
  markDailyQuestsCelebrated,
  readDailyQuestsState,
  subscribeDailyQuests,
  type DailyQuestId,
  type DailyQuestsDayState,
} from '@/features/learn/daily-quests';
import { emitYumiReaction } from '@/features/yumi/pet-events';
import { Link } from '@/i18n/navigation';
import { CheckIcon, SparklesIcon } from '@/components/ui/icons';

const SERVER_SNAPSHOT = '';

const questLabelKey: Record<DailyQuestId, 'questXp' | 'questRecall' | 'questAudio'> = {
  xp: 'questXp',
  recall: 'questRecall',
  audio: 'questAudio',
};

function serializeState(state: DailyQuestsDayState): string {
  return `${state.day}|${state.recall}|${state.audio}|${state.speaking}|${state.celebrated ? 1 : 0}`;
}

function parseSnapshot(snapshot: string, fallbackDay: string): DailyQuestsDayState {
  if (!snapshot) return { day: fallbackDay, recall: 0, audio: 0, speaking: 0, updatedAt: 0 };
  const [day, recall, audio, speaking, celebrated] = snapshot.split('|');
  return {
    day: day || fallbackDay,
    recall: Number(recall) || 0,
    audio: Number(audio) || 0,
    speaking: Number(speaking) || 0,
    updatedAt: 0,
    ...(celebrated === '1' ? { celebrated: true } : {}),
  };
}

export function DailyQuestsCard({
  userId,
  todayIso,
  xpToday,
  dailyGoalXp,
}: {
  userId?: string | null;
  todayIso?: string;
  xpToday: number;
  dailyGoalXp: number;
}) {
  const t = useTranslations('quests');
  const snapshot = useSyncExternalStore(
    subscribeDailyQuests,
    () => serializeState(readDailyQuestsState(userId, todayIso || undefined)),
    () => SERVER_SNAPSHOT,
  );
  const hydrated = snapshot !== SERVER_SNAPSHOT;
  const state = useMemo(() => parseSnapshot(snapshot, todayIso || ''), [snapshot, todayIso]);
  const summary = evaluateDailyQuests({ xpToday, dailyGoalXp, state });
  const celebratedDayRef = useRef<string | null>(null);

  useEffect(() => {
    if (!hydrated || !summary.allCompleted || state.celebrated) return;
    if (celebratedDayRef.current === state.day) return;
    celebratedDayRef.current = state.day;
    markDailyQuestsCelebrated(userId, todayIso || undefined);
    emitYumiReaction('celebrate');
    playChime('questComplete');
  }, [hydrated, state.celebrated, state.day, summary.allCompleted, todayIso, userId]);

  return (
    <section
      className="yumi-card yumi-quests-card"
      aria-labelledby="daily-quests-heading"
      data-complete={summary.allCompleted ? 'true' : 'false'}
    >
      <div className="yumi-quests-head">
        <span className="yumi-quests-title-row">
          <SparklesIcon className="yumi-quests-icon" />
          <h2 id="daily-quests-heading" className="yumi-card-title">{t('title')}</h2>
        </span>
        <span className={summary.allCompleted ? 'yumi-badge-done mono-value' : 'yumi-quests-badge mono-value'}>
          {t('completedBadge', { done: summary.completedCount, total: summary.totalCount })}
        </span>
      </div>

      <ul className="yumi-quests-list">
        {summary.quests.map((quest) => {
          const label = t(questLabelKey[quest.id]);
          const countText = `${quest.current}/${quest.target}`;
          const content = (
            <>
              <span className="yumi-quest-row-top">
                <span
                  className={quest.completed ? 'yumi-quest-check yumi-quest-check-done' : 'yumi-quest-check'}
                  aria-hidden="true"
                >
                  {quest.completed && <CheckIcon className="yumi-quest-check-icon" />}
                </span>
                <span className="yumi-quest-label">{label}</span>
                <span className="yumi-quest-count mono-value">{countText}</span>
              </span>
              <span className="yumi-quest-track" aria-hidden="true">
                <span
                  className={quest.completed ? 'yumi-quest-fill yumi-quest-fill-done' : 'yumi-quest-fill'}
                  style={{ transform: `scaleX(${quest.ratio})` }}
                />
              </span>
            </>
          );

          return (
            <li key={quest.id} className="yumi-quest-item" data-done={quest.completed ? 'true' : 'false'}>
              {quest.href.startsWith('#') ? (
                <a href={quest.href} className="yumi-quest-link">{content}</a>
              ) : (
                <Link href={quest.href} prefetch={false} className="yumi-quest-link">{content}</Link>
              )}
            </li>
          );
        })}
      </ul>

      {summary.allCompleted && (
        <p role="status" className="yumi-quests-celebrate">
          {t('allDone')}
        </p>
      )}
    </section>
  );
}
