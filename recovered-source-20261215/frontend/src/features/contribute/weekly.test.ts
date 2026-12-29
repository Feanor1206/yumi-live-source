import { expect, it } from 'vitest';
import { contributionsThisWeek } from './weekly';

const now = new Date('2026-12-06T14:00:00.000Z');
const entry = (id: string, created_at: string) => ({ id, created_at });

it('counts submissions from the current local Monday through Sunday', () => {
  const entries = [
    entry('before-monday', '2026-11-29T12:59:59.000Z'),
    entry('on-monday', '2026-11-29T13:00:00.000Z'),
    entry('midweek', '2026-12-03T09:00:00.000Z'),
    entry('next-monday', '2026-12-06T13:00:00.000Z'),
  ];
  const sunday = new Date('2026-12-06T12:59:59.000Z');
  expect(contributionsThisWeek(entries, sunday, 'Pacific/Efate')).toBe(2);
  expect(contributionsThisWeek(entries, now, 'Pacific/Efate')).toBe(1);
  expect(contributionsThisWeek(entries, now, 'Asia/Ho_Chi_Minh')).toBe(2);
});

it('counts each submission once and ignores invalid timestamps', () => {
  expect(contributionsThisWeek([
    entry('same', '2026-12-05T09:00:00.000Z'),
    entry('same', '2026-12-05T09:00:00.000Z'),
    entry('invalid', 'not a date'),
  ], now, 'UTC')).toBe(1);
});

it('falls back to UTC when the profile timezone is not a valid IANA zone', () => {
  expect(contributionsThisWeek([
    entry('before-utc-monday', '2026-11-29T23:59:59.000Z'),
    entry('on-utc-monday', '2026-11-30T00:00:00.000Z'),
    entry('midweek', '2026-12-05T09:00:00.000Z'),
  ], now, 'Mars/Olympus_Mons')).toBe(2);
});
