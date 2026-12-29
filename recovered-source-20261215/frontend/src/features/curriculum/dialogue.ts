import type { PracticeCard, PracticeUnit } from './rounds';

type Cue = { vi: string; en: string };
type Step = { partner: string | Cue; answer: string; choices: string[]; intent: Cue; reason: Cue };

const morning: Step[] = [
  {
    partner: 'greet.halo', answer: 'greet.gud_moning',
    choices: ['greet.lukim_yu', 'greet.gud_moning', 'greet.tankyu_tumas'],
    intent: { vi: 'Đáp lại bằng lời chào buổi sáng.', en: 'Greet them back with a morning greeting.' },
    reason: { vi: 'Bạn vừa chào lại và nói rõ thời điểm trong ngày.', en: 'You greeted them back and named the time of day.' },
  },
  {
    partner: 'greet.how_are_you', answer: 'greet.im_fine',
    choices: ['greet.im_fine', 'greet.my_name', 'food.want_drink_water'],
    intent: { vi: 'Cho biết bạn vẫn khỏe.', en: 'Tell them you are doing well.' },
    reason: { vi: 'Bạn trả lời trực tiếp câu hỏi thăm sức khỏe.', en: 'You answered the question about how you are.' },
  },
  {
    partner: 'greet.lukim_yu', answer: 'greet.lukim_yu',
    choices: ['greet.tankyu_tumas', 'greet.gud_moning', 'greet.lukim_yu'],
    intent: { vi: 'Đáp lời tạm biệt và hẹn gặp lại.', en: 'Say goodbye and that you will see them again.' },
    reason: { vi: 'Cả hai có thể dùng cùng một lời chào khi chia tay.', en: 'Both speakers can use the same farewell.' },
  },
];

// Show actions as cues. They aren’t spoken lines.
const cafe: Step[] = [
  {
    partner: { vi: 'Người phục vụ đưa thực đơn.', en: 'The server hands you a menu.' },
    answer: 'food.want_eat',
    choices: ['food.want_drink_water', 'greet.tankyu_tumas', 'food.want_eat'],
    intent: { vi: 'Nói rằng bạn muốn ăn.', en: 'Say that you want to eat.' },
    reason: { vi: 'Bạn nói mình muốn ăn, chưa gọi món cụ thể.', en: 'You said you want to eat, without naming a specific dish.' },
  },
  {
    partner: { vi: 'Người phục vụ chỉ vào danh sách đồ uống.', en: 'The server points to the drinks menu.' },
    answer: 'food.want_drink_water',
    choices: ['food.want_drink_water', 'food.want_eat', 'greet.lukim_yu'],
    intent: { vi: 'Nói rằng bạn muốn uống nước.', en: 'Say that you want to drink water.' },
    reason: { vi: 'Lần này bạn nói rõ mình muốn uống gì.', en: 'This time you named the drink you want.' },
  },
  {
    partner: { vi: 'Người phục vụ đặt nước lên bàn.', en: 'The server sets down your water.' },
    answer: 'greet.tankyu_tumas',
    choices: ['greet.gud_moning', 'greet.tankyu_tumas', 'greet.im_fine'],
    intent: { vi: 'Cảm ơn người phục vụ.', en: 'Thank the server.' },
    reason: { vi: 'Bạn cảm ơn khi nhận được nước.', en: 'You thanked the server for bringing the water.' },
  },
];

type Turn = Pick<Step, 'intent' | 'reason'> & {
  partner: PracticeCard | Cue; answer: PracticeCard; choices: PracticeCard[];
};


/** No free generation, token splicing, or automatic replacement of absent turns. */
export function buildScene(units: PracticeUnit[], scene: 'morning' | 'cafe'): Turn[] {
  const script = scene === 'morning' ? morning : cafe;
  const cards = units.flatMap((unit) => unit.cards);
  const byId = new Map(cards.map((card) => [card.id, card]));
  if (byId.size !== cards.length) return [];
  const turns: Turn[] = [];
  for (const step of script) {
    const partner = typeof step.partner === 'string' ? byId.get(step.partner) : step.partner;
    const answer = byId.get(step.answer);
    const choices = step.choices.flatMap((id) => byId.get(id) ?? []);
    if (!partner || !answer || choices.length !== step.choices.length || !choices.includes(answer)) return [];
    turns.push({ ...step, partner, answer, choices });
  }
  return turns;
}
