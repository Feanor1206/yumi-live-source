import { createHash } from 'node:crypto';

// Keep this metadata offline. The learner UI and API must never import it.
// Changes to the Dec 12 workbook or its holds require a newly reviewed manifest.
const source = '8d8809fd0342321bb439fff5ac2f63ebf3ebd00fe5d78859110416e720ade2eb';
const ledger = '40d05bebeb7b93e252d44f4f42a63839c8b16b268deb1de882f06d12f2cae8bd';
const qa = '983f1474c67b9f3b9b96cfcbba83daf12568a766008e7c9646a4e8d429c2d4bc';
const yellow = '5cbceada866b5dc32b7f012a548bcfb83ef4f14e03c145b1c893edfe2651e88f';

type Key = { sheet: 'Cau' | 'Tu'; id: string; pairHash: string };
type Decision = Key & {
  review: 'approved' | 'in_review' | 'rejected' | 'unknown';
  publication: 'published' | 'draft' | 'archived';
};
export type SourceRow = Key & {
  topic: string;
  qa: boolean;
  yellow: boolean;
  level?: number;
  decision?: Decision;
};

type Draft = {
  track: 'word' | 'sentence';
  topic: string;
  level: number | null;
  sourceIds: string[];
  // Editors link dialogue turns by hand. Adjacent rows may be unrelated.
  dialogueSlots: readonly ('open' | 'reply' | 'close')[];
  status: 'draft';
};

const key = (r: SourceRow) => r.sheet + '\t' + r.id;
function digest(lines: string[]) {
  return createHash('sha256').update(lines.sort().join('\n')).digest('hex');
}

function validate(sourceHash: string, rows: readonly SourceRow[]) {
  const bad = sourceHash !== source || rows.length !== 10325 ||
    rows.some((r) => (r.sheet !== 'Cau' && r.sheet !== 'Tu') ||
      typeof r.id !== 'string' || !(r.sheet === 'Cau' ? /^vi-\d{2}-\d{4}$/ : /^w-\d{3}$/).test(r.id) ||
      typeof r.qa !== 'boolean' || typeof r.yellow !== 'boolean' ||
      typeof r.pairHash !== 'string' || !/^[0-9a-f]{64}$/.test(r.pairHash) ||
      typeof r.topic !== 'string' || !/^[0-9a-f]{64}$/.test(r.topic)) ||
    new Set(rows.map(key)).size !== rows.length ||
    digest(rows.map((r) => [key(r), r.pairHash, r.topic].join('\t'))) !== ledger ||
    digest(rows.filter((r) => r.qa).map(key)) !== qa ||
    digest(rows.filter((r) => r.yellow).map(key)) !== yellow;
  if (bad) throw new Error('Unverified curriculum manifest');
}

function assignedLevel(level: number | undefined) {
  return level !== undefined && Number.isInteger(level) && level >= 1 && level <= 10 ? level : null;
}

function outline(rows: SourceRow[]): Draft[] {
  const groups = new Map<string, SourceRow[]>();
  for (const row of rows) {
    const group = [row.sheet, row.topic, assignedLevel(row.level)].join(':');
    const existing = groups.get(group);
    if (existing) existing.push(row);
    else groups.set(group, [row]);
  }
  const plans: Draft[] = [];
  for (const group of groups.values()) {
    const first = group[0];
    const word = first.sheet === 'Tu';
    // Split seven cards into groups of three and four so the last lesson has more than one card.
    const lessonCount = Math.ceil(group.length / 6);
    let start = 0;
    for (let i = 1; i <= lessonCount; i++) {
      const end = Math.floor(i * group.length / lessonCount);
      plans.push({
        track: word ? 'word' : 'sentence', topic: first.topic,
        level: assignedLevel(first.level), status: 'draft',
        sourceIds: group.slice(start, end).map((row) => row.id),
        dialogueSlots: word ? [] : ['open', 'reply', 'close'],
      });
      start = end;
    }
  }
  return plans;
}

/** Verify these decisions at the source. A draft still needs approval before publication. */
export function dryRun(sourceHash: string, rows: readonly SourceRow[]) {
  validate(sourceHash, rows);
  const sorted = [...rows].sort((a, b) => key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);
  const held = sorted.filter((r) => r.qa || r.yellow);
  const heldPairs = new Set(held.map((r) => r.pairHash));
  const unmarked = sorted.filter((r) => !r.qa && !r.yellow);
  const frequency = new Map<string, number>();
  for (const row of unmarked) frequency.set(row.pairHash, (frequency.get(row.pairHash) ?? 0) + 1);
  const clean = unmarked.filter((r) => !heldPairs.has(r.pairHash) && frequency.get(r.pairHash) === 1);
  const reviewed = clean.filter(({ sheet, id, pairHash, decision: d, level }) =>
    d?.sheet === sheet && d.id === id && d.pairHash === pairHash &&
    d.review === 'approved' && d.publication === 'published' && assignedLevel(level) !== null,
  );
  return {
    held: held.length, pairConflicts: unmarked.length - clean.length,
    unverified: clean.length - reviewed.length,
    planningOnly: outline(clean), reviewedDrafts: outline(reviewed),
    learnerRelease: false as const,
  };
}
