import { describe, expect, it } from 'vitest';
import { buildIslandCatalog } from './island-catalog';

// Topic names only, in the pinned plan's order. No learner text, files or live inputs.
const labels = [
  'đại từ', 'mua bán', 'hành động', 'từ để hỏi',
  'mô tả', 'trường học', 'thời tiết', 'số đếm',
  'đồ vật', 'thiên nhiên', 'cơ thể', 'động vật',
  'nhà cửa', 'đi lại', 'quần áo', 'đồ ăn',
  'sức khỏe', 'cảm xúc', 'chào hỏi', 'gia đình',
  'thời gian', 'nơi chốn', 'ngôn ngữ', 'công nghệ',
  'giải trí', 'cộng đồng', 'con người', 'thể thao',
  'màu sắc', 'nghề nghiệp', 'Yêu cầu, câu hỏi, lời khuyên', 'Mô tả, màu sắc, so sánh',
  'Thời gian & lịch hẹn', 'Cảm xúc & ý kiến', 'Sức khỏe', 'Công việc',
  'Quần áo & cơ thể', 'Thể thao & giải trí', 'Trường học & học tiếng', 'Động vật',
  'Dịch vụ & hành chính', 'Tiền bạc', 'Số đếm & đo lường', 'Khẩn cấp & thiên tai',
  'Thời tiết & thiên nhiên', 'Biển & nghề cá', 'Thành phố & nơi chốn', 'Nhà cửa & sinh hoạt',
  'Nông nghiệp & vườn', 'Đồ ăn & nấu ăn', 'Điện thoại & công nghệ', 'Đi lại & chỉ đường',
  'Kể chuyện & kế hoạch', 'Cộng đồng & lễ hội', 'Chợ & mua bán', 'Gia đình',
  'Chào hỏi & giới thiệu',
];

function summary(topic: string, n = 1, word = true) {
  return Object.freeze({
    topic, total: n, batches: Math.ceil(n / 6),
    words: word ? n : 0, sentences: word ? 0 : n,
    id: 'opaque-source', hidden: 'do-not-project',
  });
}

const plan = Object.freeze(labels.map((name, i) => summary(name, i + 1, i < 30)));

describe('local practice islands', () => {
  it('partitions all 57 exact labels once and keeps each group’s entry point stable', () => {
    const islands = buildIslandCatalog(plan, 'vi');
    expect(islands.map((i) => [i.id, i.title])).toEqual([
      ['village', 'Làng bản'], ['travel', 'Lên đường'], ['nature', 'Thiên nhiên'],
    ]);
    expect(islands.map((i) => i.sections.map((s) => s.topics.map((t) => t.topicNumber)))).toEqual([
      [[19, 1, 27, 57], [20, 56, 13, 9, 48], [16, 50], [18, 34, 26, 54], [6, 23, 39, 30, 36]],
      [[14, 22, 52, 47], [4, 31, 41], [21, 33, 53], [2, 8, 43, 42, 55], [24, 51]],
      [[7, 10, 45], [5, 29, 32], [12, 40, 49, 46], [3, 28, 25, 38], [11, 15, 37, 17, 35, 44]],
    ]);
    const topics = islands.flatMap((i) => i.sections.flatMap((s) => s.topics));
    expect(topics.map((t) => t.topic).sort()).toEqual([...labels].sort());
    expect(new Set(topics.map((t) => t.href)).size).toBe(57);
  });

  it('uses actual one-based plan positions, not hardcoded indexes, and totals only the matched topics', () => {
    const input = [...plan].reverse();
    for (const island of buildIslandCatalog(input, 'en')) {
      expect(island.id).toBe(island.slug);
      expect(island.asset).toBe('/images/yumi-islands/' + island.slug + '.svg');
      expect(island.href).toBe('/corpus/expedition/' + island.slug);
      expect(island.total).toBe(island.sections.reduce((n, s) => n + s.total, 0));
      expect(island.batches).toBe(island.sections.reduce((n, s) => n + s.batches, 0));
      for (const section of island.sections) {
        expect(section.href).toBe(section.topics[0].href);
        expect(section.total).toBe(section.topics.reduce((n, t) => n + t.total, 0));
        expect(section.batches).toBe(section.topics.reduce((n, t) => n + t.batches, 0));
        for (const item of section.topics) {
          const { topic, total, words, sentences, batches } = input[item.topicNumber - 1];
          expect(item).toMatchObject({ topic, total, words, sentences, batches });
          expect(item.href).toBe('/corpus/study?topic=' + item.topicNumber);
        }
      }
    }
  });

  it('localizes navigation without changing entry points or exposing source properties', () => {
    const en = buildIslandCatalog(plan, 'en');
    const vi = buildIslandCatalog(plan, 'vi');
    expect(en.map((i) => i.title)).toEqual(['Village', 'Travel', 'Nature']);
    expect(JSON.stringify(en)).not.toMatch(/opaque-source|do-not-project/);
    en.forEach((island, i) => {
      expect(island.subtitle).not.toBe(vi[i].subtitle);
      island.sections.forEach((section, j) => {
        expect(section.title).not.toBe(vi[i].sections[j].title);
        expect(section.href).toBe(vi[i].sections[j].href);
        for (const t of section.topics) expect(t.title).not.toBe(t.topic);
      });
    });
  });

  it('does not merge case variants or guess topics, skip positions or create empty cards', () => {
    const items = [summary('Unknown'), summary('gia đình'), summary('Gia đình', 13, false)];
    const result = buildIslandCatalog(items, 'vi');
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ slug: 'village', total: 14, batches: 4 });
    expect(result[0].sections).toHaveLength(1);
    expect(result[0].sections[0].topics.map((t) => [t.topic, t.topicNumber])).toEqual([
      ['gia đình', 2], ['Gia đình', 3],
    ]);
    expect(buildIslandCatalog([], 'vi')).toEqual([]);
    expect(buildIslandCatalog([summary('GIA ĐÌNH'), summary(' gia đình')], 'vi')).toEqual([]);
    expect(buildIslandCatalog([items[1], items[1]], 'vi')).toEqual([]);
    expect(buildIslandCatalog([summary('đi lại', 0)], 'en')).toEqual([]);
    expect(buildIslandCatalog([{ ...items[1], batches: NaN }], 'vi')).toEqual([]);
    expect(buildIslandCatalog([{ ...items[1], sentences: 1 }], 'vi')).toEqual([]);
  });
});
