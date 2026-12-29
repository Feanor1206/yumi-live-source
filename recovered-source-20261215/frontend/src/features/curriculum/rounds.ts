export type PracticeCard = { id: string; bi: string; vi: string };
export type PracticeUnit = { id: string; title: { vi: string; en: string }; cards: PracticeCard[] };

type Round = {
  phase: 'read' | 'recall' | 'done';
  topic: number;
  queue: PracticeCard[];
  cursor: number;
  missed: PracticeCard[];
  revealed: boolean;
};

function start(queue: PracticeCard[], phase: Round['phase'], topic: number, missed: PracticeCard[] = []): Round {
  return { phase, topic, queue, cursor: 0, missed, revealed: false };
}

export function begin(units: PracticeUnit[]): Round {
  return start(units[0]?.cards ?? [], units.length ? 'read' : 'done', 0);
}

export function answer(units: PracticeUnit[], state: Round, remembered: boolean): Round {
  if (!state.revealed || state.phase === 'done') return state;
  const missed = remembered ? state.missed : [...state.missed, state.queue[state.cursor]];
  if (state.cursor + 1 < state.queue.length) {
    return { ...state, missed, cursor: state.cursor + 1, revealed: false };
  }
  if (state.phase === 'recall') return start([], 'done', units.length, missed);
  const next = state.topic + 1;
  if (next < units.length) return start(units[next].cards, 'read', next, missed);

  // Start with the hardest cards. Include one per topic and skip duplicates.
  const review = new Map(missed.map((c) => [c.id, c]));
  for (const unit of units) review.set(unit.cards[0].id, unit.cards[0]);
  return start([...review.values()], 'recall', units.length);
}

export function retry(state: Round): Round {
  return state.phase === 'done' && state.missed.length
    ? start(state.missed, 'recall', state.topic)
    : state;
}
