import type { LocalizedLine } from './voice-clips';

export type CallStep = 'greeting' | 'rooms' | 'price' | 'perPerson' | 'stay' | 'confirmed' | 'goodbye';
export type Reply = { text: string; meaning: LocalizedLine; next: CallStep };

const askPrice: Reply = {
  text: 'Gud, hamas long wan naet?',
  meaning: { vi: 'Vậy một đêm bao nhiêu tiền?', en: 'Great. How much is one night?' },
  next: 'price',
};
const reserve: Reply = {
  text: 'Mi stap confemem buking ia nao.',
  meaning: { vi: 'Tôi chốt đặt phòng nhé.', en: 'I’d like to confirm the booking.' },
  next: 'stay',
};
const thankYou: Reply = {
  text: 'Tenkiu tumas, mo lukim yu.',
  meaning: { vi: 'Cảm ơn nhiều, hẹn gặp lại.', en: 'Thanks very much. See you soon.' },
  next: 'goodbye',
};

export const callReplies: Record<CallStep, readonly Reply[]> = {
  greeting: [{
    text: 'Ah, yes, i gat sam empti rum?',
    meaning: { vi: 'Alo, bên mình còn phòng trống không?', en: 'Hi, do you have any rooms available?' },
    next: 'rooms',
  }],
  rooms: [askPrice, thankYou],
  price: [{
    text: 'Yu jajem rum o namba blong hed long wan naet?',
    meaning: { vi: 'Mỗi đêm tính theo phòng hay theo người?', en: 'Is that per room or per person each night?' },
    next: 'perPerson',
  }, reserve],
  perPerson: [reserve, thankYou],
  stay: [{
    text: 'Bae mi stap long kest haos long namba 4 kasem namba 8.',
    meaning: { vi: 'Tôi ở từ ngày 4 đến ngày 8.', en: 'I’ll be there from the 4th to the 8th.' },
    next: 'confirmed',
  }],
  confirmed: [thankYou],
  goodbye: [],
};
