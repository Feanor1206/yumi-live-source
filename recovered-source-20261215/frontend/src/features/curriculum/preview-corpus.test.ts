import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { previewCorpusEnabled, readPreviewCorpus, readPreviewCorpusEntries } from './preview-corpus';

vi.mock('server-only', () => ({}));

const rows = Array.from({ length: 9399 }, (_, i) => ({
  id: i < 212 ? 'w-' + String(i + 1).padStart(3, '0') : 'vi-01-' + String(i).padStart(4, '0'),
  kind: i < 212 ? 'word' : 'sentence',
  topic: i < 212 ? 'Nhóm A' : 'Nhóm B',
  bi: i === 0 ? '   SAMPLE [a.*]  ' : 'SAMPLE ' + i,
  vi: i === 0 ? 'Đường   đến trường' : 'Mẫu số ' + i,
}));
const fixture = JSON.stringify({ version: 1, entries: rows });
const digest = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
let dir: string;
let file: string;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'yumi-corpus-test-'));
  file = join(dir, 'fixture.json');
  await writeFile(file, fixture);
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});
beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_API_MOCK', 'true');
  vi.stubEnv('YUMI_PREVIEW_BIND', '127.0.0.1');
  vi.stubEnv('YUMI_PREVIEW_CORPUS_HOST', '127.0.0.1:3212');
  vi.stubEnv('__NEXT_PRIVATE_ORIGIN', 'http://127.0.0.1:3212');
  vi.stubEnv('YUMI_PREVIEW_CORPUS_PATH', file);
  vi.stubEnv('YUMI_PREVIEW_CORPUS_SHA256', digest(fixture));
});
afterEach(() => {
  vi.unstubAllEnvs();
});

it.each([
  ['NEXT_PUBLIC_API_MOCK', 'false'],
  ['YUMI_PREVIEW_BIND', '0.0.0.0'],
  ['YUMI_PREVIEW_CORPUS_HOST', '127.0.0.1:3333'],
  ['__NEXT_PRIVATE_ORIGIN', 'http://localhost:3212'],
  ['__NEXT_PRIVATE_ORIGIN', undefined],
  ['YUMI_PREVIEW_CORPUS_PATH', undefined],
  ['YUMI_PREVIEW_CORPUS_PATH', '../fixture.json'],
  ['YUMI_PREVIEW_CORPUS_PATH', join(process.cwd(), 'public', 'fixture.json')],
  ['YUMI_PREVIEW_CORPUS_PATH', '\\\\host\\share\\fixture.json'],
  ['YUMI_PREVIEW_CORPUS_SHA256', 'ab'],
  ['YUMI_PREVIEW_CORPUS_SHA256', undefined],
])('disables an unsafe %s=%s', async (name, value) => {
  vi.stubEnv(name!, value);
  expect(previewCorpusEnabled()).toBe(false);
  expect(await readPreviewCorpus({})).toBeNull();
  expect(await readPreviewCorpusEntries()).toBeNull();
});

it('shares safe, deterministic, isolated aliases with server planning', async () => {
  const entries = await readPreviewCorpusEntries();
  expect(entries).toHaveLength(9399);
  const ids = new Set(entries!.map(row => row.id));
  expect(ids.size).toBe(9399);
  expect(Array.from(ids).every(id => /^p-[0-9a-f]{24}$/.test(id))).toBe(true);
  const page = await readPreviewCorpus({ page: '2' });
  expect(entries!.slice(24, 48)).toEqual(page!.entries);
  expect(await readPreviewCorpusEntries()).toBe(entries);
  expect(Object.isFrozen(entries)).toBe(true);
  expect(entries!.every(Object.isFrozen)).toBe(true);
  expect(Reflect.set(entries!, 0, entries![1])).toBe(false);
  expect(Reflect.set(entries![24], 'vi', 'mutated')).toBe(false);
  expect((await readPreviewCorpusEntries())![24].vi).toEqual(page!.entries[0].vi);
});

it('returns only one bounded, opaque page and aggregate counts', async () => {
  expect(previewCorpusEnabled()).toBe(true);
  const result = await readPreviewCorpus({});
  expect(result).toMatchObject({
    totals: { word: 212, sentence: 9187, all: 9399 },
    topics: [{ topic: 'Nhóm A', count: 212 }, { topic: 'Nhóm B', count: 9187 }],
    total: 9399, page: 1, pages: 392, pageSize: 24,
    query: { q: '', lang: '', kind: '', topic: '' },
  });
  expect(result?.entries).toHaveLength(24);
  expect(result?.entries[0]).toEqual({ ...rows[0], id: expect.stringMatching(/^p-[0-9a-f]{24}$/), bi: 'SAMPLE [a.*]' });
  expect(JSON.stringify(result)).not.toContain(rows[0].id);
  expect((await readPreviewCorpus({ page: '99999' }))?.entries).toHaveLength(15);
  const aliases = new Set<string>();
  for (let p = 1; p <= 9; p++) {
    const page = await readPreviewCorpus({ kind: 'word', page: String(p) });
    expect(page?.total).toBe(212);
    for (const item of page!.entries) aliases.add(item.id);
  }
  expect(aliases.size).toBe(212);
});

it('matches literals on the requested side, handling Vietnamese accents, NFC and spacing', async () => {
  const first = await readPreviewCorpus({ q: ' DUONG   den   truong ', lang: 'vi' });
  expect(first?.total).toBe(1);
  expect((await readPreviewCorpus({ q: 'ĐƯỜNG'.normalize('NFD'), lang: 'vi' }))?.total).toBe(1);
  expect((await readPreviewCorpus({ q: 'duong', lang: 'bi' }))?.total).toBe(0);
  expect((await readPreviewCorpus({ q: '[A.*]', lang: 'bi' }))?.entries).toEqual(first?.entries);
  expect((await readPreviewCorpus({ q: '.*' }))?.total).toBe(1);
  expect((await readPreviewCorpus({ topic: 'Nhóm A'.normalize('NFD') }))?.total).toBe(212);
  expect(await readPreviewCorpus({ topic: 'Nhóm' })).toMatchObject({ total: 0, entries: [], page: 1, pages: 1 });
  expect((await readPreviewCorpus({ kind: 'sentence', topic: 'Nhóm A' }))?.total).toBe(0);
  expect((await readPreviewCorpus({ kind: 'sentence', q: 'mau so', lang: 'vi' }))?.total).toBe(9187);
});

it('rejects malformed inputs rather than silently broadening a filter', async () => {
  for (const query of [
    { q: 'a'.repeat(121) }, { q: '\0' }, { q: '\u0301' }, { q: '\ud800' },
    { topic: 'b'.repeat(121) }, { topic: '\u202e' }, { page: '1e3' },
    { kind: 'all' }, { lang: 'en' }, { q: ['two'] }, null,
  ]) {
    expect(await readPreviewCorpus(query as Parameters<typeof readPreviewCorpus>[0])).toBeNull();
  }
});

it('does not serve a cached projection after tampering, deletion, or a changed pin', async () => {
  const path = join(dir, 'change.json');
  vi.stubEnv('YUMI_PREVIEW_CORPUS_PATH', path);
  await writeFile(path, fixture);
  const first = await readPreviewCorpus({});
  expect(first?.total).toBe(9399);
  first!.entries[0].bi = 'changed';
  expect((await readPreviewCorpus({}))?.entries[0].bi).toBe('SAMPLE [a.*]');
  vi.stubEnv('YUMI_PREVIEW_CORPUS_SHA256', 'f'.repeat(64));
  expect(await readPreviewCorpus({})).toBeNull();
  vi.stubEnv('YUMI_PREVIEW_CORPUS_SHA256', digest(fixture));
  await writeFile(path, fixture.replace('SAMPLE', 'EDITED'));
  expect(await readPreviewCorpus({})).toBeNull();
  expect(await readPreviewCorpusEntries()).toBeNull();
  await rm(path);
  expect(await readPreviewCorpus({})).toBeNull();
  expect(await readPreviewCorpusEntries()).toBeNull();
});

it('reuses the plan until a new release passes verification', async () => {
  const initial = await readPreviewCorpusEntries();
  const changed = fixture.replace('SAMPLE', 'EDITED');
  const path = join(dir, 'repin.json');
  await writeFile(path, changed);
  vi.stubEnv('YUMI_PREVIEW_CORPUS_PATH', path);
  expect(await readPreviewCorpusEntries()).toBeNull();
  vi.stubEnv('YUMI_PREVIEW_CORPUS_SHA256', digest(changed));
  const [a, b] = await Promise.all([readPreviewCorpusEntries(), readPreviewCorpusEntries()]);
  expect(a).toBe(b);
  expect(a).not.toBe(initial);
  expect(a![0].id).not.toBe(initial![0].id);
  expect(a![0].bi).toBe('EDITED [a.*]');
  expect(initial![0].bi).toBe('SAMPLE [a.*]');
  expect((await readPreviewCorpus({}))!.entries[0]).toEqual(a![0]);
});

it('rejects malformed, oversized or contradictory receipts even with matching hashes', async () => {
  const path = join(dir, 'bad.json');
  vi.stubEnv('YUMI_PREVIEW_CORPUS_PATH', path);
  const alter = (patch: object) => JSON.stringify({ version: 1, entries: [{ ...rows[0], ...patch }, ...rows.slice(1)] });
  const cases = [
    '{}', '{', fixture.replace('"version":1', '"version":2'),
    fixture.replace('"entries":', '"extra":1,"entries":'),
    alter({ id: rows[1].id }), alter({ id: 'foreign' }), alter({ kind: 'sentence' }),
    alter({ id: 'vi-99-0001', kind: 'sentence' }), alter({ private: true }),
    alter({ bi: '' }), alter({ vi: false }), alter({ topic: ' ' }), alter({ vi: 'x\u0000y' }),
    alter({ vi: rows[1].vi, bi: rows[1].bi }), JSON.stringify({ version: 1, entries: rows.slice(1) }),
    Buffer.alloc(5 * 1024 * 1024),
  ];
  for (const bytes of cases) {
    vi.stubEnv('YUMI_PREVIEW_CORPUS_SHA256', digest(bytes));
    await writeFile(path, bytes);
    expect(await readPreviewCorpus({})).toBeNull();
  }
});
