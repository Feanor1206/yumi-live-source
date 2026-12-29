import type { AppLocale } from '@/i18n/routing';

export type LocalizedLine = Record<AppLocale, string>;

export type VoiceClip = {
  id: string;
  lang: 'bi' | 'vi';
  text: string;
  meaning: LocalizedLine;
  url: string;
};

export const peaceCorpsScript = 'https://fsi-languages.yojik.eu/languages/PeaceCorps/Bislama/VU_Bislama_Language_Lessons.pdf#page=15';
export const peaceCorpsAudio = 'https://fsi-languages.yojik.eu/languages/PeaceCorps/Bislama.html';

function hotelClip(id: string, text: string, vi: string, en: string): VoiceClip {
  return { id, lang: 'bi', text, meaning: { vi, en }, url: '/voice/peace-corps-vu/' + id + '.mp3' };
}

// Peace Corps Vanuatu, Introductory Bislama Language Lessons (2010), Lesson 9.
export const hotelClips = {
  greeting: hotelClip('greeting', 'Halo, Kokonat Pams. Mi save helpem yu?', 'Alo, Coconut Palms nghe. Tôi có thể giúp gì cho bạn?', 'Hello, Coconut Palms. How can I help you?'),
  rooms: hotelClip('rooms', 'Yes, mifala i gat.', 'Vâng, bên tôi còn phòng.', 'Yes, we have rooms available.'),
  price: hotelClip('price', 'Emi 2000 vatu long wan naet.', 'Một đêm là 2.000 vatu.', 'It’s 2,000 vatu for one night.'),
  perPerson: hotelClip('per-person', 'Mifala jajem namba blong hed.', 'Bên tôi tính theo đầu người.', 'We charge per person.'),
  stay: hotelClip('stay', 'Bae yu stap hamas naet?', 'Bạn định ở mấy đêm?', 'How many nights will you stay?'),
  confirmed: hotelClip('confirmed', 'I gud, mi confemem buking blong yu naoia.', 'Được rồi, tôi xác nhận đặt phòng cho bạn nhé.', 'All right, I’ll confirm your booking now.'),
  goodbye: hotelClip('goodbye', 'Yu welkam, lukim yu.', 'Không có gì. Hẹn gặp bạn!', 'You’re welcome. See you soon!'),
};
