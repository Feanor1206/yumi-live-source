export const dailyGoalOptions = [10, 20, 30, 50] as const;
export type DailyGoalOption = (typeof dailyGoalOptions)[number];

export type WeekDay = {
  label: string;
  date: string;
  isToday: boolean;
  completed: boolean;
};

const dayMs = 86_400_000;

function validUtcDay(isoDate: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    const parsed = new Date(`${isoDate}T00:00:00Z`);
    if (!Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === isoDate) {
      return parsed;
    }
  }
  return new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
}

export function buildWeekDays(
  labels: readonly string[],
  todayIso: string,
  historyItems: ReadonlyArray<{ day: string; xp: number; goal_met: boolean }> | undefined,
  streakExtendedToday: boolean,
): WeekDay[] {
  const byDay = new Map((historyItems ?? []).map((item) => [item.day, item.xp]));
  const base = validUtcDay(todayIso);
  const safeToday = base.toISOString().slice(0, 10);
  const mondayOffset = (base.getUTCDay() + 6) % 7;
  const monday = new Date(base.getTime() - mondayOffset * dayMs);

  return labels.map((label, index) => {
    const date = new Date(monday.getTime() + index * dayMs).toISOString().slice(0, 10);
    const isToday = date === safeToday;
    const completed = (byDay.get(date) ?? 0) > 0 || (isToday && streakExtendedToday);
    return { label, date, isToday, completed };
  });
}
