'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import { subscribeDailyQuests } from '@/features/learn/daily-quests';
import {
  buildFsrsForecast,
  buildSkillBalance,
  readLocalSpeakingPracticeCount,
  type ForecastDayOffset,
} from '@/features/study/analytics';
import { WEAK_SKILL_THRESHOLD, type WordStrength } from '@/features/study/mastery';

function labelForOffset(
  offset: ForecastDayOffset,
  t: ReturnType<typeof useTranslations<'analytics'>>,
): string {
  if (offset === 0) return t('forecastDueNow');
  if (offset === 1) return t('forecastTomorrow');
  return t('forecastDay', { days: offset });
}

export function FsrsForecastCard({
  words,
  userId,
  now,
}: {
  words: readonly WordStrength[];
  userId?: string | null;
  now?: number;
}) {
  const t = useTranslations('analytics');
  const format = useFormatter();
  const [openedAt] = useState(() => now ?? Date.now());
  const getLocalPracticeCount = useCallback(
    () => readLocalSpeakingPracticeCount(userId),
    [userId],
  );
  const localPracticeCount = useSyncExternalStore(
    subscribeDailyQuests,
    getLocalPracticeCount,
    () => 0,
  );

  const referenceNow = now ?? openedAt;
  const forecast = useMemo(() => buildFsrsForecast(words, referenceNow), [words, referenceNow]);
  const balance = useMemo(
    () => buildSkillBalance(words, { now: referenceNow, localPracticeCount }),
    [words, referenceNow, localPracticeCount],
  );

  const skillLabels = {
    recognize: t('skillRecognize'),
    produce: t('skillProduce'),
    listen: t('skillListen'),
  } as const;

  return (
    <section className="panel stack-large fsrs-analytics-card" aria-label={t('forecastTitle')}>
      <div className="stack">
        <div className="fsrs-section-header">
          <h2>{t('forecastTitle')}</h2>
          {forecast.totalCards > 0 && (
            <span className="chip mono-value">{format.number(forecast.totalInWindow)}</span>
          )}
        </div>

        {forecast.totalCards === 0 ? (
          <p className="small muted">{t('forecastEmpty')}</p>
        ) : (
          <div className="forecast-chart" role="group" aria-label={t('forecastTitle')}>
            {forecast.buckets.map((bucket) => {
              const barScale = bucket.count > 0 ? Math.max(0.08, bucket.ratio) : 0;
              const dayLabel = labelForOffset(bucket.dayOffset, t);
              return (
                <div
                  key={bucket.dayOffset}
                  className="forecast-col"
                  data-due-now={bucket.dayOffset === 0 ? 'true' : undefined}
                >
                  <span className="forecast-count mono-value small">
                    {format.number(bucket.count)}
                  </span>
                  <span className="forecast-bar-track" aria-hidden="true">
                    <span
                      className="forecast-bar-fill"
                      data-due-now={bucket.dayOffset === 0 ? 'true' : undefined}
                      style={{ transform: `scaleY(${Number(barScale.toFixed(4))})` }}
                    />
                  </span>
                  <span className="forecast-day small muted">{dayLabel}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="stack fsrs-skills-section">
        <h3>{t('skillsTitle')}</h3>
        <div className="skill-balance-grid">
          {balance.fsrs.map((item) => {
            const weak = item.average !== null && item.average < WEAK_SKILL_THRESHOLD;
            const scale = item.average !== null ? Math.max(0.04, Math.min(1, item.average)) : 0;
            return (
              <div className="skill-balance-item" key={item.skill} data-source="fsrs">
                <div className="skill-balance-head">
                  <span className="skill-balance-label">{skillLabels[item.skill]}</span>
                  <strong className="skill-balance-value mono-value small">
                    {item.average !== null
                      ? format.number(item.average, { style: 'percent' })
                      : t('noDataYet')}
                  </strong>
                </div>
                <span className="skill-bar-track" aria-hidden="true">
                  <span
                    className="skill-bar-fill"
                    data-strength={item.average === null ? 'empty' : weak ? 'weak' : 'strong'}
                    style={{ transform: `scaleX(${Number(scale.toFixed(4))})` }}
                  />
                </span>
              </div>
            );
          })}

          <div className="skill-balance-item skill-balance-local" data-source="local">
            <div className="skill-balance-head">
              <span className="skill-balance-label">{t('skillSpeakLocal')}</span>
              <strong className="skill-balance-value mono-value small">
                {balance.speaking.sessionsCount > 0
                  ? format.number(balance.speaking.sessionsCount)
                  : t('noDataYet')}
              </strong>
            </div>
            <span className="skill-bar-track" aria-hidden="true">
              <span
                className="skill-bar-fill skill-bar-fill-local"
                data-strength={balance.speaking.sessionsCount > 0 ? 'local' : 'empty'}
                style={{ transform: `scaleX(${Number(balance.speaking.ratio.toFixed(4))})` }}
              />
            </span>
            <p className="small muted skill-balance-note">{t('skillSpeakNote')}</p>
          </div>
        </div>
      </div>
    </section>
  );
}

export default FsrsForecastCard;
