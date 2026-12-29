import type { Contribution } from './hooks';

const day = 86_400_000;
export const weeklyGoal = 3;
export const keeperGoal = 5;

function localDay(format: Intl.DateTimeFormat, instant: Date) {
  const parts = Object.fromEntries(format.formatToParts(instant).map(({ type, value }) => [type, Number(value)]));
  return Date.UTC(parts.year, parts.month - 1, parts.day);
}

function dateFormatter(timeZone: string) {
  try {
    return new Intl.DateTimeFormat('en', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' });
  } catch {
    return new Intl.DateTimeFormat('en', { timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric' });
  }
}

export function contributionsThisWeek(
  entries: ReadonlyArray<Pick<Contribution, 'id' | 'created_at'>>,
  now: Date,
  timeZone: string,
) {
  const format = dateFormatter(timeZone);
  const today = localDay(format, now);
  const monday = today - (new Date(today).getUTCDay() + 6) % 7 * day;
  const sent = new Set<string>();

  for (const entry of entries) {
    const timestamp = Date.parse(entry.created_at);
    if (!Number.isFinite(timestamp) || timestamp > now.getTime()) continue;
    if (localDay(format, new Date(timestamp)) >= monday) sent.add(entry.id);
  }
  return sent.size;
}
