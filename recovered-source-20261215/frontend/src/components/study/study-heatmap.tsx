'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import {
  buildActivityHeatmap,
  DEFAULT_HEATMAP_DAYS,
  type ActivityHeatmapCell,
  type XpHistoryDay,
} from '@/features/study/analytics';

function formatHeatmapDate(day: string, format: ReturnType<typeof useFormatter>): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return day;
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return day;
  return format.dateTime(date, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function chunkIntoWeeks(cells: readonly ActivityHeatmapCell[]): ActivityHeatmapCell[][] {
  const rows: ActivityHeatmapCell[][] = [];
  for (let index = 0; index < cells.length; index += 7) {
    rows.push(cells.slice(index, index + 7));
  }
  return rows;
}

export function StudyHeatmap({
  history,
  today,
  dailyGoalXp,
  days = DEFAULT_HEATMAP_DAYS,
}: {
  history: readonly XpHistoryDay[];
  today?: string;
  dailyGoalXp?: number;
  days?: number;
}) {
  const t = useTranslations('analytics');
  const format = useFormatter();

  const heatmap = useMemo(
    () => buildActivityHeatmap(history, today, days, dailyGoalXp),
    [history, today, days, dailyGoalXp],
  );
  const weeks = useMemo(() => chunkIntoWeeks(heatmap.cells), [heatmap.cells]);

  return (
    <div className="study-heatmap stack">
      <div className="study-heatmap-header">
        <h3 className="study-heatmap-title">{t('heatmapTitle')}</h3>
        <p className="small muted mono-value study-heatmap-summary">
          {t('heatmapSummary', { active: heatmap.activeDays, xp: heatmap.totalXp })}
        </p>
      </div>

      <div className="study-heatmap-grid" role="grid" aria-label={t('heatmapTitle')}>
        {weeks.map((week, rowIndex) => (
          <div className="study-heatmap-row" role="row" key={week[0]?.date ?? rowIndex}>
            {week.map((cell) => {
              const label = `${formatHeatmapDate(cell.date, format)}: ${cell.xp} XP`;
              return (
                <div
                  key={cell.date}
                  role="gridcell"
                  className="study-heatmap-cell"
                  data-level={cell.level}
                  data-date={cell.date}
                  data-today={cell.isToday ? 'true' : undefined}
                  title={label}
                  aria-label={label}
                />
              );
            })}
          </div>
        ))}
      </div>

      <div className="study-heatmap-legend small muted" aria-hidden="true">
        <span>{t('heatmapLess')}</span>
        <span className="study-heatmap-swatch" data-level="0" />
        <span className="study-heatmap-swatch" data-level="1" />
        <span className="study-heatmap-swatch" data-level="2" />
        <span className="study-heatmap-swatch" data-level="3" />
        <span className="study-heatmap-swatch" data-level="4" />
        <span>{t('heatmapMore')}</span>
      </div>
    </div>
  );
}

export default StudyHeatmap;
