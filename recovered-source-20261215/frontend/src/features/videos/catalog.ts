export type VideoTopic = 'greetings' | 'lessons' | 'native' | 'culture';
export type VideoLevel = 'a1' | 'a2' | 'b1';
export type DurationBucket = 'short' | 'medium' | 'long';

export type BislamaVideo = {
  id: string;
  title: string;
  channel: string;
  channelUrl?: string;
  topic: VideoTopic;
  level: VideoLevel;
  durationSec: number | null;
  durationBucket: DurationBucket;
  summaryVi: string;
  summaryEn: string;
  relatedTerms: readonly string[];
  isCustom?: boolean;
  addedAt?: number;
};

export const VIDEO_TOPICS: readonly VideoTopic[] = [
  'greetings',
  'lessons',
  'native',
  'culture',
] as const;

export const VIDEO_LEVELS: readonly VideoLevel[] = ['a1', 'a2', 'b1'] as const;

export const DURATION_BUCKETS: readonly DurationBucket[] = [
  'short',
  'medium',
  'long',
] as const;

export const CURATED_BISLAMA_VIDEOS: readonly BislamaVideo[] = [
  {
    id: 'rmvsIviezrg',
    title: 'Learning Bislama: Common Greetings',
    channel: 'Lifey',
    channelUrl: 'https://www.youtube.com/@LifeyApp',
    topic: 'greetings',
    level: 'a1',
    durationSec: 71,
    durationBucket: 'short',
    summaryVi: 'Giới thiệu nhanh các câu chào hỏi tiếng Bislama phổ biến dùng hằng ngày tại Vanuatu.',
    summaryEn: 'A quick beginner walkthrough of common everyday Bislama greetings used in Vanuatu.',
    relatedTerms: ['halo', 'gud moning', 'yu stap olsem wanem?', 'mi oraet'],
  },
  {
    id: '72jogr7RSGs',
    title: '5 Essential Bislama Greetings for Vanuatu Travel',
    channel: 'Everisamting Vanuatu',
    channelUrl: 'https://www.youtube.com/@everisamting',
    topic: 'greetings',
    level: 'a1',
    durationSec: 30,
    durationBucket: 'short',
    summaryVi: 'Năm câu chào và cụm từ giao tiếp tiếng Bislama cơ bản cho chuyến du lịch Vanuatu từ kênh địa phương.',
    summaryEn: 'Five essential Bislama greetings and courtesy phrases for traveling in Vanuatu from a local Vanuatu channel.',
    relatedTerms: ['halo', 'tankyu tumas', 'yu stap olsem wanem?', 'lukim yu'],
  },
  {
    id: 'FRIYyfa0H2A',
    title: 'Learn BISLAMA Series. Greetings: 1/x',
    channel: 'The Pacific Islander',
    channelUrl: 'https://www.youtube.com/@The_Pacific_Islander',
    topic: 'greetings',
    level: 'a1',
    durationSec: 167,
    durationBucket: 'short',
    summaryVi: 'Bài mở đầu loạt hướng dẫn hội thoại chào hỏi tiếng Bislama giúp người mới bắt chuyện với người bản địa.',
    summaryEn: 'First episode in a Bislama series modeling a greeting conversation to help beginners start talking with locals.',
    relatedTerms: ['halo', 'gud moning', 'nem blong mi Hoang', 'lukim yu'],
  },
  {
    id: '4toq0GT0jGI',
    title: 'Learn Bislama : Lesson 1  - Bislama Phrases for Beginners',
    channel: 'Language Beat',
    channelUrl: 'https://www.youtube.com/@LanguageBeat',
    topic: 'lessons',
    level: 'a1',
    durationSec: 359,
    durationBucket: 'medium',
    summaryVi: 'Bài học âm thanh số 1 của Language Beat hướng dẫn các mẫu câu tiếng Bislama cơ bản cho người mới bắt đầu.',
    summaryEn: 'Language Beat audio lesson 1 introducing foundational Bislama phrases for beginners.',
    relatedTerms: ['halo', 'tankyu tumas', 'mi oraet', 'lukim yu'],
  },
  {
    id: 'BOOuNoOcnYg',
    title: 'BISLAMA: 004 Sounds of Bislama (Part 1)',
    channel: 'Josh Snape',
    channelUrl: 'https://www.youtube.com/@JoshBeef92',
    topic: 'lessons',
    level: 'a1',
    durationSec: 558,
    durationBucket: 'medium',
    summaryVi: 'Hướng dẫn hệ thống âm thanh và cách phát âm tiếng Bislama trong khóa học Learning Bislama Course.',
    summaryEn: 'A structured lesson on the core sounds and pronunciation of Bislama from the Learning Bislama Course.',
    relatedTerms: ['wota', 'kakae', 'haos', 'solwota'],
  },
  {
    id: 'MynIQMdN3H4',
    title: 'Counting - Bigfala Lesen blong Bislama - 7',
    channel: 'Bigfala Lesen Blong Bislama',
    channelUrl: 'https://www.youtube.com/@LearnBislama',
    topic: 'lessons',
    level: 'a2',
    durationSec: 887,
    durationBucket: 'medium',
    summaryVi: 'Tập 7 loạt bài Bigfala Lesen blong Bislama giới thiệu cách đếm số và từ vựng đời sống ở Vanuatu.',
    summaryEn: 'Episode 7 of Bigfala Lesen blong Bislama teaching Bislama numbers and everyday vocabulary.',
    relatedTerms: ['pikinini', 'haos', 'kakae', 'tokabaot'],
  },
  {
    id: 'burZKhcGpXA',
    title: 'Learn Bislama : Lessons for Beginners  1 - 13',
    channel: 'Language Beat',
    channelUrl: 'https://www.youtube.com/@LanguageBeat',
    topic: 'lessons',
    level: 'a2',
    durationSec: 5822,
    durationBucket: 'long',
    summaryVi: 'Trọn bộ 13 bài học âm thanh tiếng Bislama cho người mới bắt đầu của Language Beat để luyện nghe và lặp lại.',
    summaryEn: 'The complete 13-lesson Language Beat beginner Bislama audio course for extended listening and speaking practice.',
    relatedTerms: ['yu stap olsem wanem?', 'nem blong mi Hoang', 'wota', 'kakae'],
  },
  {
    id: '-NrSATT7Y7M',
    title: 'Toukala speaking Bislama | Pacific Islander languages | Wikitongues',
    channel: 'Wikitongues',
    channelUrl: 'https://www.youtube.com/@Wikitongues',
    topic: 'native',
    level: 'b1',
    durationSec: 131,
    durationBucket: 'short',
    summaryVi: 'Toukala nói tiếng Bislama tự nhiên trong dự án ghi hình bảo tồn ngôn ngữ Wikitongues tại Vanuatu.',
    summaryEn: 'Toukala speaks natural Bislama in this Wikitongues language documentation recording from Vanuatu.',
    relatedTerms: ['tokabaot', 'haos', 'pikinini', 'solwota'],
  },
  {
    id: 'RHJOlCbQbbU',
    title: 'Ladonna speaking Bislama and Neverver | Pacific Islander languages | Wikitongues',
    channel: 'Wikitongues',
    channelUrl: 'https://www.youtube.com/@Wikitongues',
    topic: 'native',
    level: 'b1',
    durationSec: 125,
    durationBucket: 'short',
    summaryVi: 'Ladonna nói tiếng Bislama cùng ngôn ngữ bản địa Neverver trong tư liệu Wikitongues ghi tại Vanuatu.',
    summaryEn: 'Ladonna speaks both Bislama and the indigenous language Neverver in a Wikitongues recording from Vanuatu.',
    relatedTerms: ['tokabaot', 'pikinini', 'haos', 'nem blong mi Hoang'],
  },
  {
    id: '6UCsKDcmLRU',
    title: 'Vanuatu—dialogues with nature (in Bislama) Part I',
    channel: 'Exploring Cultures with Prof. David Harrison',
    channelUrl: 'https://www.youtube.com/@DazzlingCultures',
    topic: 'native',
    level: 'b1',
    durationSec: 696,
    durationBucket: 'medium',
    summaryVi: 'Chuyên gia văn hóa Vanuatu Numalin Mahana chia sẻ hoàn toàn bằng tiếng Bislama về mối gắn kết với thiên nhiên.',
    summaryEn: 'Vanuatu cultural expert Numalin Mahana speaks entirely in Bislama about traditional knowledge and nature.',
    relatedTerms: ['solwota', 'pijin blong solwota', 'wota', 'tokabaot'],
  },
  {
    id: 'FuA0eVCTZmY',
    title: 'How to speak Bislama',
    channel: 'TheCoconetTV',
    channelUrl: 'https://www.youtube.com/@TheCoconetTV',
    topic: 'culture',
    level: 'a1',
    durationSec: 118,
    durationBucket: 'short',
    summaryVi: 'Giới thiệu ngắn gọn về tiếng Bislama, nguồn gốc từ thế kỷ 19 và vai trò ngôn ngữ chính thức tại Vanuatu.',
    summaryEn: 'A concise Pacific cultural explainer on Bislama, its 19th-century origins, and its role as an official language of Vanuatu.',
    relatedTerms: ['halo', 'tokabaot', 'solwota', 'haos kapa'],
  },
  {
    id: 'JrXDuR0WeCM',
    title: 'Language lessons from the happiest place on Earth - Vanuatu and Bislama | Tess Walraven | TEDxBasel',
    channel: 'TEDx Talks',
    channelUrl: 'https://www.youtube.com/@TEDx',
    topic: 'culture',
    level: 'a2',
    durationSec: 432,
    durationBucket: 'medium',
    summaryVi: 'Bài nói chuyện TEDxBasel của Tess Walraven về văn hóa Vanuatu kèm các bài học ngôn ngữ Bislama gần gũi.',
    summaryEn: "Tess Walraven's TEDxBasel talk introducing Vanuatu's island culture alongside practical Bislama language examples.",
    relatedTerms: ['halo', 'tankyu tumas', 'solwota', 'haos kapa'],
  },
  {
    id: 'c2k6fEjhUVg',
    title: 'MELANESIAN PIDGIN: BISLAMA, SOLOMON PIJIN, TOK PISIN',
    channel: 'ILoveLanguages!',
    channelUrl: 'https://www.youtube.com/@ilovelanguages0124',
    topic: 'culture',
    level: 'a2',
    durationSec: 155,
    durationBucket: 'short',
    summaryVi: 'So sánh tiếng Bislama của Vanuatu với tiếng Solomon Pijin và Tok Pisin trong nhóm ngôn ngữ Melanesian Pidgin.',
    summaryEn: 'A comparative listening sample of Melanesian Pidgin varieties highlighting Bislama alongside Solomon Pijin and Tok Pisin.',
    relatedTerms: ['tokabaot', 'pikinini', 'solwota', 'wota'],
  },
  {
    id: 'YKqJn02F6ao',
    title: 'How to Speak Bislama | History of Bislama | Vanuatu',
    channel: "It's Yomi!",
    channelUrl: 'https://www.youtube.com/@ItsYomi',
    topic: 'culture',
    level: 'a2',
    durationSec: 1789,
    durationBucket: 'long',
    summaryVi: 'Tổng quan chuyên sâu về lịch sử hình thành và cách học nói tiếng Bislama, ngôn ngữ quốc gia của Vanuatu.',
    summaryEn: "An in-depth overview covering the history of Bislama and how to get started speaking Vanuatu's national language.",
    relatedTerms: ['halo', 'tokabaot', 'haos kapa', 'pijin blong solwota'],
  },
] as const;
