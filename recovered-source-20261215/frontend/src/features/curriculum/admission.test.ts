import { expect, it } from 'vitest';
import { dryRun, type SourceRow } from './admission';

it('blocks a foreign, partial, or synthetic ledger even when rows claim approval', () => {
  const qaSource = '8d8809fd0342321bb439fff5ac2f63ebf3ebd00fe5d78859110416e720ade2eb';
  const row: SourceRow = {
    sheet: 'Tu', id: 'w-000', pairHash: '1'.repeat(64), topic: '2'.repeat(64),
    qa: false, yellow: false, level: 1,
    decision: { sheet: 'Tu', id: 'w-000', pairHash: '1'.repeat(64), review: 'approved', publication: 'published' },
  };
  expect(() => dryRun('0'.repeat(64), [])).toThrow();
  expect(() => dryRun(qaSource, [row])).toThrow();
  expect(() => dryRun(qaSource, Array(10325).fill(row))).toThrow();
});
