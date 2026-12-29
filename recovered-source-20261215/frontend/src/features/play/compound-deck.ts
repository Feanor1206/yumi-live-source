type Localized = { vi: string; en: string };

export type CompoundEntry = {
  word: string;
  meaning: Localized;
  distractors: readonly [Localized, Localized, Localized];
  parts: readonly { word: string; meaning: Localized }[];
  explanation: Localized;
  source: `23-${number}`;
};

// The six excerpts come from APiCS Bislama examples credited to Meyerhoff nd.
// Sharon Morrie Tabi checked the underlying transcriptions and translations.
export const compoundDeck: readonly CompoundEntry[] = [
  {
    word: 'solwota',
    meaning: { vi: 'Biển', en: 'Sea' },
    distractors: [
      { vi: 'Sông', en: 'River' },
      { vi: 'Hồ nước ngọt', en: 'Freshwater lake' },
      { vi: 'Suối', en: 'Stream' },
    ],
    parts: [
      { word: 'sol', meaning: { vi: 'muối', en: 'salt' } },
      { word: 'wota', meaning: { vi: 'nước', en: 'water' } },
    ],
    explanation: {
      vi: 'Đọc sát là “nước mặn”. Trong câu gốc, người kể dùng từ này để nói về biển.',
      en: 'Read it literally as “salt water”. In the source example, the speaker means the sea.',
    },
    source: '23-6',
  },
  {
    word: 'haos kapa',
    meaning: { vi: 'Nhà mái tôn', en: 'House with a metal roof' },
    distractors: [
      { vi: 'Nhà mái ngói', en: 'House with a tiled roof' },
      { vi: 'Nhà sàn', en: 'House on stilts' },
      { vi: 'Nhà bếp', en: 'Kitchen' },
    ],
    parts: [
      { word: 'haos', meaning: { vi: 'nhà', en: 'house' } },
      { word: 'kapa', meaning: { vi: 'tôn lợp mái', en: 'roofing metal' } },
    ],
    explanation: {
      vi: 'Từ đứng sau cho biết mái làm bằng gì. Cả cụm chỉ nhà lợp tôn.',
      en: 'The second word tells you what the roof is made of. Here it’s a sheet-metal roof.',
    },
    source: '23-25',
  },
  {
    word: 'kamaot',
    meaning: { vi: 'Đi ra', en: 'Come out' },
    distractors: [
      { vi: 'Đi vào', en: 'Go in' },
      { vi: 'Quay lại', en: 'Come back' },
      { vi: 'Đứng lên', en: 'Stand up' },
    ],
    parts: [
      { word: 'kam', meaning: { vi: 'đến', en: 'come' } },
      { word: 'aot', meaning: { vi: 'ra ngoài', en: 'out' } },
    ],
    explanation: {
      vi: 'Hai phần ghép lại chỉ hướng từ trong ra ngoài, như lúc rùa con chui ra khỏi trứng.',
      en: 'Put the parts together and you get a move from inside to outside, like a baby turtle hatching.',
    },
    source: '23-62',
  },
  {
    word: 'tokabaot',
    meaning: { vi: 'Nói về', en: 'Talk about' },
    distractors: [
      { vi: 'Hỏi lại', en: 'Ask again' },
      { vi: 'Nói nhỏ', en: 'Speak softly' },
      { vi: 'Nghe lén', en: 'Listen in' },
    ],
    parts: [
      { word: 'tok', meaning: { vi: 'nói', en: 'talk' } },
      { word: 'abaot', meaning: { vi: 'về', en: 'about' } },
    ],
    explanation: {
      vi: 'Dùng từ này khi nói về một người hay một chuyện. Trong câu gốc, người kể lo nhóm mình sẽ bị bàn tán.',
      en: 'Use it when you talk about someone or something. In the source, the speaker expects people to gossip about their group.',
    },
    source: '23-100',
  },
  {
    word: 'bun kokonas',
    meaning: { vi: 'Gân lá dừa', en: 'Coconut leaf rib' },
    distractors: [
      { vi: 'Vỏ quả dừa', en: 'Coconut shell' },
      { vi: 'Xơ dừa', en: 'Coconut fibre' },
      { vi: 'Cuống quả dừa', en: 'Coconut stalk' },
    ],
    parts: [
      { word: 'bun', meaning: { vi: 'xương', en: 'bone' } },
      { word: 'kokonas', meaning: { vi: 'dừa', en: 'coconut' } },
    ],
    explanation: {
      vi: 'Ở đây, “xương” chỉ đường gân cứng chạy dọc lá dừa.',
      en: 'Here, “bone” points to the stiff rib that runs along the leaf.',
    },
    source: '23-115',
  },
  {
    word: 'pijin blong solwota',
    meaning: { vi: 'Chim mòng biển', en: 'Seagull' },
    distractors: [
      { vi: 'Chim bói cá', en: 'Kingfisher' },
      { vi: 'Chim én', en: 'Swallow' },
      { vi: 'Chim sẻ', en: 'Sparrow' },
    ],
    parts: [
      { word: 'pijin', meaning: { vi: 'chim', en: 'bird' } },
      { word: 'blong', meaning: { vi: 'gắn với', en: 'of' } },
      { word: 'solwota', meaning: { vi: 'biển', en: 'sea' } },
    ],
    explanation: {
      vi: 'Bạn gặp lại từ chỉ biển ở câu đầu. Ghép vào cụm này, người kể đang nói đến chim mòng biển.',
      en: 'There’s the word for sea from the first question. In this example, the whole phrase means a seagull.',
    },
    source: '23-123',
  },
];
