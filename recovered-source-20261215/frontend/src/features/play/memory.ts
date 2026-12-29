import { shuffle } from './shuffle';

export type Pair = { id: string; bi: string; vi: string };
type Candidate = { id: string; expressions: readonly { lang: string; is_primary?: boolean; text: string }[] };

export type Card = { id: string; pairId: string; lang: 'bi' | 'vi'; text: string };
export type Round = {
  cards: Card[];
  open: string[];
  matched: string[];
  moves: number;
  feedback: 'match' | 'mismatch' | null;
};

export function collectPairs(concepts: readonly Candidate[]): Pair[] {
  const usedBi = new Set<string>();
  const usedVi = new Set<string>();
  const pairs: Pair[] = [];
  for (const { id, expressions } of concepts) {
    const bi = expressions.find((entry) => entry.lang === 'bi' && entry.is_primary)?.text.trim();
    const vi = expressions.find((entry) => entry.lang === 'vi' && entry.is_primary)?.text.trim();
    if (!bi || !vi) continue;
    const biKey = bi.normalize('NFC').toLowerCase();
    const viKey = vi.normalize('NFC').toLowerCase();
    if (usedBi.has(biKey) || usedVi.has(viKey)) continue;
    usedBi.add(biKey);
    usedVi.add(viKey);
    pairs.push({ id, bi, vi });
  }
  return pairs;
}

export function startRound(pairs: readonly Pair[], size: number): Round {
  const cards = shuffle(pairs).slice(0, size).flatMap((pair) => (['bi', 'vi'] as const).map((lang) => ({
    id: `${pair.id}:${lang}`, pairId: pair.id, lang, text: pair[lang],
  })));
  return { cards: shuffle(cards), open: [], matched: [], moves: 0, feedback: null };
}

export function flipCard(round: Round, id: string): Round {
  if (round.open.length === 2 || round.open.includes(id)) return round;
  const card = round.cards.find((entry) => entry.id === id);
  if (!card || round.matched.includes(card.pairId)) return round;
  const first = round.cards.find((entry) => entry.id === round.open[0]);
  if (!first) return { ...round, open: [id], feedback: null };
  if (first.pairId === card.pairId) {
    return { ...round, open: [], matched: [...round.matched, card.pairId], moves: round.moves + 1, feedback: 'match' };
  }
  return { ...round, open: [first.id, id], moves: round.moves + 1, feedback: 'mismatch' };
}

export function hideMismatch(round: Round, open: readonly string[]): Round {
  return round.open === open && open.length === 2 ? { ...round, open: [] } : round;
}
