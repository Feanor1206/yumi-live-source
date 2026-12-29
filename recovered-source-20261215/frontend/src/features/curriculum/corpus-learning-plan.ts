/** Use only reviewed rows with opaque IDs when building a local plan. */
export type LearningEntry = {
  id: string;
  kind: 'word' | 'sentence';
  bi: string;
  vi: string;
  topic: string;
};

export type LearningTopic = {
  id: string;
  topic: string;
  total: number;
  words: number;
  sentences: number;
  batches: number;
};

export type LearningBatch = {
  id: string;
  index: number;
  totalBatches: number;
  fresh: LearningEntry[];
  review: LearningEntry[];
  context: LearningEntry[];
  links: { wordId: string; sentenceId: string }[];
};

type Request = { topic: string; index: number; dueIds?: readonly string[] };
const pace = 6;
const contextLimit = 2;
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
const fold = (s: string) => s.normalize('NFC').toLowerCase().trim().replace(/\s+/gu, ' ');

// Matches only a single, contiguous occurrence per side. Do not split compounds,
// identifiers, possessives or slash-separated forms. Retain accents and punctuation.
const leftJoin = /[\p{L}\p{M}\p{N}\p{Pc}\p{Pd}'’ʼ/\\@]$/u;
const rightJoin = /^[\p{L}\p{M}\p{N}\p{Pc}\p{Pd}'’ʼ/\\@]/u;
function occursOnce(body: string, needle: string) {
  let found = false;
  for (let i = body.indexOf(needle); i !== -1; i = body.indexOf(needle, i + 1)) {
    if (leftJoin.test(body.slice(0, i)) || rightJoin.test(body.slice(i + needle.length))) continue;
    if (found) return false;
    found = true;
  }
  return found;
}

type Ranked = {
  entry: LearningEntry;
  bi: string;
  vi: string;
  span: number;
  familiarity: number;
  tokens: Set<string>;
};

function readingOrder(a: Ranked, b: Ranked) {
  return a.span - b.span || b.familiarity - a.familiarity ||
    (a.bi.length + a.vi.length) - (b.bi.length + b.vi.length) ||
    compare(a.entry.id, b.entry.id);
}

// Context is a lexical hint, not a translation judgment. The exact original topic
// labels remain separate; only the link search tolerates capitalization changes.
function linkIndex(rows: Ranked[]) {
  const words = new Map<string, Ranked[]>();
  for (const row of rows) {
    if (row.entry.kind !== 'word') continue;
    const topic = fold(row.entry.topic);
    if (!words.has(topic)) words.set(topic, []);
    words.get(topic)!.push(row);
  }
  const links = new Map<string, Ranked[]>();
  function connect(from: Ranked, to: Ranked) {
    if (!links.has(from.entry.id)) links.set(from.entry.id, []);
    links.get(from.entry.id)!.push(to);
  }
  let verifiedLinks = 0;
  for (const row of rows) {
    if (row.entry.kind !== 'sentence') continue;
    for (const word of words.get(fold(row.entry.topic)) ?? []) {
      if (!occursOnce(row.bi, word.bi) || !occursOnce(row.vi, word.vi)) continue;
      connect(row, word);
      connect(word, row);
      verifiedLinks++;
    }
  }
  const neighbors = new Map<string, LearningEntry[]>();
  for (const [id, matches] of links) neighbors.set(id, matches.sort(readingOrder).map((m) => m.entry));
  return { neighbors, verifiedLinks };
}

// Non-security change marker. Aliases are already bound to the guarded source version.
function topicId(topic: string, rows: Ranked[]) {
  let value = 2166136261;
  for (const part of [topic, ...rows.map((r) => r.entry.id)]) {
    for (let i = 0; i < part.length; i++) value = Math.imul(value ^ part.charCodeAt(i), 16777619);
    value = Math.imul(value, 16777619);
  }
  return 'topic-v1-' + (value >>> 0).toString(16).padStart(8, '0');
}

function score(entries: readonly LearningEntry[]) {
  const ids = new Set<string>();
  const frequency = new Map<string, number>();
  const rows: Ranked[] = [];
  for (const { id, kind, bi, vi, topic } of entries) {
    if (![id, bi, vi, topic].every((v) => typeof v === 'string' && v.trim()) ||
        (kind !== 'word' && kind !== 'sentence') || ids.has(id)) {
      throw new TypeError('Invalid or duplicate local practice entry');
    }
    ids.add(id);
    const target = fold(bi);
    const source = fold(vi);
    const left = target.split(' ');
    const right = source.split(' ');
    const tokens = new Set([...left.map((t) => 'b:' + t), ...right.map((t) => 'v:' + t)]);
    for (const token of tokens) frequency.set(token, (frequency.get(token) ?? 0) + 1);
    rows.push({
      entry: Object.freeze({ id, kind, bi, vi, topic }), bi: target, vi: source,
      span: Math.max(left.length, right.length), familiarity: 0, tokens,
    });
  }
  // Reading-load proxy only, not a proficiency estimate. Shorter is first.
  // For ties use mean document frequency of distinct language-tagged tokens.
  for (const row of rows) {
    let sum = 0;
    for (const t of row.tokens) sum += frequency.get(t)!;
    row.familiarity = sum / row.tokens.size;
  }
  return rows;
}

/** Build once per validated snapshot. Session and topic indices start at zero. */
export function buildLearningPlan(entries: readonly LearningEntry[]) {
  const rows = score(entries);
  const { neighbors, verifiedLinks } = linkIndex(rows);
  const groups = new Map<string, Ranked[]>();
  const byId = new Map<string, LearningEntry>();
  const position = new Map<string, number>();
  let linkedWords = 0;
  let linkedSentences = 0;
  for (const row of rows) {
    const { topic, id, kind } = row.entry;
    byId.set(id, row.entry);
    if (!groups.has(topic)) groups.set(topic, []);
    groups.get(topic)!.push(row);
    if (neighbors.has(id)) {
      if (kind === 'word') linkedWords++;
      else linkedSentences++;
    }
  }

  const ordered = new Map<string, LearningEntry[]>();
  const topicIds = new Set<string>();
  const rankedTopics = [...groups].map(([topic, items]) => {
    items.sort(readingOrder);
    const id = topicId(topic, items);
    if (topicIds.has(id)) throw new Error('Ambiguous local topic key');
    topicIds.add(id);
    const words = items.filter((x) => x.entry.kind === 'word').length;
    const total = items.length;
    const info: LearningTopic = Object.freeze({
      id, topic, total, words, sentences: total - words, batches: Math.ceil(total / pace),
    });
    const list = items.map((x) => x.entry);
    ordered.set(topic, list);
    list.forEach((item, index) => position.set(item.id, index));
    // Use the median item, not an exceptionally easy first prompt, for topic order.
    return { info, median: items[Math.floor((total - 1) / 2)] };
  });
  const topics = rankedTopics.sort((a, b) => readingOrder(a.median, b.median) ||
    compare(a.info.topic, b.info.topic)).map((t) => t.info);
  const catalog = new Map(topics.map((t) => [t.topic, t]));

  function batch({ topic, index, dueIds = [] }: Request): LearningBatch | null {
    const info = catalog.get(topic);
    if (!info || !Number.isSafeInteger(index) || index < 0 || index >= info.batches) return null;
    // Spread cards evenly to avoid a one-card lesson. Reviews can load independently.
    const start = Math.floor(index * info.total / info.batches);
    const end = Math.floor((index + 1) * info.total / info.batches);
    const fresh = ordered.get(topic)!.slice(start, end);
    const review: LearningEntry[] = [];
    const selected = new Set(fresh.map((e) => e.id));
    for (const id of dueIds) {
      const item = byId.get(id);
      if (!item || item.topic !== topic || selected.has(id) || position.get(id)! >= start) continue;
      selected.add(id);
      review.push(item);
      if (review.length === pace) break;
    }

    const context: LearningEntry[] = [];
    const links: LearningBatch['links'] = [];
    const paired = new Set<string>();
    for (const item of fresh) {
      if (paired.has(item.id)) continue;
      const candidates = neighbors.get(item.id);
      const pair = candidates?.find((other) => selected.has(other.id) && !paired.has(other.id)) ??
        (context.length < contextLimit ? candidates?.find((other) => !selected.has(other.id)) : undefined);
      if (!pair) continue;
      if (!selected.has(pair.id)) {
        selected.add(pair.id);
        context.push(pair);
      }
      paired.add(item.id);
      paired.add(pair.id);
      const [word, sentence] = item.kind === 'word' ? [item, pair] : [pair, item];
      links.push({ wordId: word.id, sentenceId: sentence.id });
    }
    return { id: info.id + '-b' + (index + 1), index, totalBatches: info.batches, fresh, review, context, links };
  }

  function session(topicIndex: number, index: number) {
    const item = Number.isSafeInteger(topicIndex) ? topics[topicIndex] : undefined;
    return item ? batch({ topic: item.topic, index }) : null;
  }

  return {
    version: 1 as const, topics, session, batch,
    lookup: (id: string) => byId.get(id) ?? null,
    stats: {
      total: entries.length, topics: topics.length, batches: topics.reduce((n, t) => n + t.batches, 0),
      linkedSentences, linkedWords, verifiedLinks,
    },
  };
}
