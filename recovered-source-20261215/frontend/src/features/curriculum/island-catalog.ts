import type { LearningTopic } from './corpus-learning-plan';

export type IslandSlug = 'village' | 'travel' | 'nature';

type Totals = { total: number; batches: number };
type TopicSummary = Pick<LearningTopic, 'topic' | 'total' | 'batches' | 'words' | 'sentences'>;

export type IslandTopic = TopicSummary & {
  title: string;
  topicNumber: number;
  href: string;
};

export type IslandSection = Totals & {
  title: string;
  href: string;
  topics: readonly IslandTopic[];
};

export type PracticeIsland = Totals & {
  id: IslandSlug;
  slug: IslandSlug;
  title: string;
  subtitle: string;
  href: string;
  asset: string;
  sections: readonly IslandSection[];
};

type Localized = [vi: string, en: string];
type IslandSpec = {
  slug: IslandSlug;
  title: Localized;
  subtitle: Localized;
  sections: { title: Localized; labels: Localized[] }[];
};

// The first string in each label pair is the exact plan key. Case variants
// distinguish some vocabulary and sentence topics. Never fold or merge them.
// Each section starts with a small vocabulary topic before longer sessions.
const specs: IslandSpec[] = [
  {
    slug: 'village',
    title: ['Làng bản', 'Village'],
    subtitle: ['Chào hỏi, gia đình và bữa cơm', 'Greetings, family and meals'],
    sections: [
      {
        title: ['Chào hỏi và làm quen', 'Meeting people'],
        labels: [
          ['chào hỏi', 'Greetings'],
          ['đại từ', 'Pronouns'],
          ['con người', 'People'],
          ['Chào hỏi & giới thiệu', 'Greetings and introductions'],
        ],
      },
      {
        title: ['Gia đình và mái ấm', 'Family and home'],
        labels: [
          ['gia đình', 'Family vocabulary'],
          ['Gia đình', 'Family'],
          ['nhà cửa', 'The home'],
          ['đồ vật', 'Objects'],
          ['Nhà cửa & sinh hoạt', 'Daily life at home'],
        ],
      },
      {
        title: ['Vào bếp', 'In the kitchen'],
        labels: [
          ['đồ ăn', 'Food'],
          ['Đồ ăn & nấu ăn', 'Food and cooking'],
        ],
      },
      {
        title: ['Cảm xúc và cộng đồng', 'Feelings and community'],
        labels: [
          ['cảm xúc', 'Feelings'],
          ['Cảm xúc & ý kiến', 'Feelings and opinions'],
          ['cộng đồng', 'Community'],
          ['Cộng đồng & lễ hội', 'Community and festivals'],
        ],
      },
      {
        title: ['Học tập và công việc', 'School and work'],
        labels: [
          ['trường học', 'School'],
          ['ngôn ngữ', 'Language'],
          ['Trường học & học tiếng', 'School and language learning'],
          ['nghề nghiệp', 'Jobs'],
          ['Công việc', 'Work'],
        ],
      },
    ],
  },
  {
    slug: 'travel',
    title: ['Lên đường', 'Travel'],
    subtitle: ['Hỏi đường, hẹn giờ và đi chợ', 'Directions, plans and shopping'],
    sections: [
      {
        title: ['Tìm đường', 'Finding your way'],
        labels: [
          ['đi lại', 'Getting around'],
          ['nơi chốn', 'Places'],
          ['Đi lại & chỉ đường', 'Travel and directions'],
          ['Thành phố & nơi chốn', 'Towns and places'],
        ],
      },
      {
        title: ['Hỏi và nhờ giúp đỡ', 'Asking for help'],
        labels: [
          ['từ để hỏi', 'Question words'],
          ['Yêu cầu, câu hỏi, lời khuyên', 'Requests, questions and advice'],
          ['Dịch vụ & hành chính', 'Services and administration'],
        ],
      },
      {
        title: ['Hẹn giờ và lên kế hoạch', 'Making plans'],
        labels: [
          ['thời gian', 'Time'],
          ['Thời gian & lịch hẹn', 'Time and appointments'],
          ['Kể chuyện & kế hoạch', 'Stories and plans'],
        ],
      },
      {
        title: ['Đi chợ', 'At the market'],
        labels: [
          ['mua bán', 'Buying and selling'],
          ['số đếm', 'Numbers'],
          ['Số đếm & đo lường', 'Numbers and measurements'],
          ['Tiền bạc', 'Money'],
          ['Chợ & mua bán', 'Markets and shopping'],
        ],
      },
      {
        title: ['Giữ liên lạc', 'Staying in touch'],
        labels: [
          ['công nghệ', 'Technology'],
          ['Điện thoại & công nghệ', 'Phones and technology'],
        ],
      },
    ],
  },
  {
    slug: 'nature',
    title: ['Thiên nhiên', 'Nature'],
    subtitle: ['Thời tiết, vườn cây và biển', 'Weather, gardens and the sea'],
    sections: [
      {
        title: ['Bầu trời và cảnh vật', 'Skies and scenery'],
        labels: [
          ['thời tiết', 'Weather'],
          ['thiên nhiên', 'Nature'],
          ['Thời tiết & thiên nhiên', 'Weather and nature'],
        ],
      },
      {
        title: ['Quan sát và so sánh', 'Observing and comparing'],
        labels: [
          ['mô tả', 'Describing things'],
          ['màu sắc', 'Colors'],
          ['Mô tả, màu sắc, so sánh', 'Descriptions, colors and comparisons'],
        ],
      },
      {
        title: ['Muông thú, vườn cây và biển', 'Animals, gardens and the sea'],
        labels: [
          ['động vật', 'Animal vocabulary'],
          ['Động vật', 'Animals'],
          ['Nông nghiệp & vườn', 'Farming and gardening'],
          ['Biển & nghề cá', 'The sea and fishing'],
        ],
      },
      {
        title: ['Vận động và vui chơi', 'Sports and play'],
        labels: [
          ['hành động', 'Actions'],
          ['thể thao', 'Sports'],
          ['giải trí', 'Entertainment'],
          ['Thể thao & giải trí', 'Sports and leisure'],
        ],
      },
      {
        title: ['Trang phục, sức khỏe và an toàn', 'Clothing, health and safety'],
        labels: [
          ['cơ thể', 'The body'],
          ['quần áo', 'Clothes'],
          ['Quần áo & cơ thể', 'Clothes and the body'],
          ['sức khỏe', 'Health vocabulary'],
          ['Sức khỏe', 'Health'],
          ['Khẩn cấp & thiên tai', 'Emergencies and natural disasters'],
        ],
      },
    ],
  },
];

function totals(parts: readonly Totals[]): Totals {
  return {
    total: parts.reduce((sum, item) => sum + item.total, 0),
    batches: parts.reduce((sum, item) => sum + item.batches, 0),
  };
}

function valid({ total, batches, words, sentences }: TopicSummary) {
  return [total, batches, words, sentences].every(Number.isSafeInteger) &&
    batches > 0 && batches <= total && words >= 0 && sentences >= 0 &&
    words + sentences === total;
}

/**
 * Metadata only, after the calling server's preview gate. Never authorizes a
 * lesson or reads learner records. Routes are locale-neutral for next-intl.
 */
export function buildIslandCatalog(
  topics: readonly TopicSummary[],
  locale: string,
): readonly PracticeIsland[] {
  if (locale !== 'vi' && locale !== 'en') return [];
  const lang = locale === 'en' ? 1 : 0;
  // Index before filtering: a study URL addresses the entire plan, not this island.
  const positions = new Map<string, number | null>();
  topics.forEach((item, index) => {
    const ambiguous = positions.has(item.topic);
    positions.set(item.topic, ambiguous || !valid(item) ? null : index + 1);
  });

  const result: PracticeIsland[] = [];
  for (const spec of specs) {
    const sections: IslandSection[] = [];
    for (const section of spec.sections) {
      const matches: IslandTopic[] = [];
      for (const label of section.labels) {
        const topic = label[0];
        const topicNumber = positions.get(topic);
        if (!topicNumber) continue;
        const { total, batches, words, sentences } = topics[topicNumber - 1];
        matches.push({
          topic, title: label[lang], total, batches, words, sentences, topicNumber,
          href: '/corpus/study?topic=' + topicNumber,
        });
      }
      if (!matches.length) continue;
      sections.push({
        title: section.title[lang], href: matches[0].href, topics: matches, ...totals(matches),
      });
    }
    if (!sections.length) continue;
    const { slug } = spec;
    result.push({
      id: slug, slug, title: spec.title[lang], subtitle: spec.subtitle[lang],
      href: '/corpus/expedition/' + slug,
      asset: '/images/yumi-islands/' + slug + '.svg',
      sections, ...totals(sections),
    });
  }
  return result;
}
