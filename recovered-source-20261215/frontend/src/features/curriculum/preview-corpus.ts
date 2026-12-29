import 'server-only';

import { createHash } from 'node:crypto';
import { lstat, open, realpath } from 'node:fs/promises';
import { isAbsolute, relative, sep } from 'node:path';

type Kind = 'word' | 'sentence';
export type PreviewCorpusEntry = { id: string; kind: Kind; bi: string; vi: string; topic: string };
type Input = { q?: string; kind?: string; topic?: string; page?: string; lang?: string };
type Filters = { q: string; kind: Kind | ''; topic: string; lang: 'bi' | 'vi' | '' };
type Topic = { topic: string; count: number };
type Preview = {
  entries: readonly PreviewCorpusEntry[];
  totals: { word: number; sentence: number; all: number };
  topics: readonly Topic[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
  query: Filters;
};

const counts = { word: 212, sentence: 9187, all: 9399 };
const pageSize = 24;
const maxBytes = 4 * 1024 * 1024;
const forbidden = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Zl}\p{Zp}]/u;
const sha256 = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');

function privateFile(path: string) {
  if (!isAbsolute(path) || !path.endsWith('.json') || forbidden.test(path) || /^[/\\]{2}/.test(path)) return false;
  if (process.platform === 'win32' && !/^[A-Za-z]:[\\/][^:]+$/.test(path)) return false;
  const rel = relative(process.cwd(), path);
  return isAbsolute(rel) || rel.startsWith('..' + sep);
}

// Next 16 sets its private origin after listen(). A wildcard bind reports localhost
// or [::1], neither of which is an opt-in. The page must also check the request host.
function config() {
  const host = process.env.YUMI_PREVIEW_CORPUS_HOST;
  const path = process.env.YUMI_PREVIEW_CORPUS_PATH;
  const pin = process.env.YUMI_PREVIEW_CORPUS_SHA256;
  if (process.env.NEXT_PUBLIC_API_MOCK !== 'true' || process.env.YUMI_PREVIEW_BIND !== '127.0.0.1' ||
    !host || !/^127\.0\.0\.1:[1-9]\d{3,4}$/.test(host) || Number(host.split(':')[1]) > 65535 ||
    process.env.__NEXT_PRIVATE_ORIGIN !== 'http://' + host || !path || !privateFile(path) ||
    !pin || !/^[a-fA-F0-9]{64}$/.test(pin)) return null;
  return { path, pin: pin.toLowerCase() };
}

export function previewCorpusEnabled(): boolean {
  return config() !== null;
}

function fold(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}+/gu, '').replace(/đ/g, 'd')
    .trim().replace(/\s+/gu, ' ');
}

function filters(input: Input): { query: Filters; page: number; needle: string } | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const { q = '', kind = '', topic = '', lang = '', page = '' } = input;
  for (const value of [q, kind, topic, lang, page]) {
    if (typeof value !== 'string' || value.length > 120 || forbidden.test(value)) return null;
  }
  if ((kind !== '' && kind !== 'word' && kind !== 'sentence') ||
    (lang !== '' && lang !== 'bi' && lang !== 'vi') || !/^\d{0,8}$/.test(page)) return null;
  const needle = fold(q);
  if (q.trim() && !needle) return null;
  return {
    query: { q: q.trim().normalize('NFC'), kind, topic: topic.trim().normalize('NFC'), lang },
    needle, page: Math.max(1, Number(page)),
  };
}

function record(value: unknown, keys: string): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).sort().join(',') === keys;
}

function validText(value: unknown, limit: number): value is string {
  return typeof value === 'string' && value.length <= limit && !!value.trim() && !forbidden.test(value);
}

function parse(bytes: Buffer, pin: string) {
  const data: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  if (!record(data, 'entries,version') || data.version !== 1 ||
    !Array.isArray(data.entries) || data.entries.length !== counts.all) return null;

  const ids = new Set<string>();
  const pairs = new Set<string>();
  const topics = new Map<string, number>();
  const rows: { entry: PreviewCorpusEntry; bi: string; vi: string }[] = [];
  let words = 0;
  for (const raw of data.entries as unknown[]) {
    if (!record(raw, 'bi,id,kind,topic,vi')) return null;
    const { kind, id, bi, vi, topic } = raw;
    if ((kind !== 'word' && kind !== 'sentence') || typeof id !== 'string' ||
      !(kind === 'word' ? /^w-\d{3}$/ : /^vi-\d{2}-\d{4}$/).test(id) || ids.has(id) ||
      !validText(bi, 512) || !validText(vi, 512) || !validText(topic, 120)) return null;
    ids.add(id);
    if (kind === 'word') words++;
    // Keep accents in IDs. Only search ignores them.
    const key = [bi, vi].map(t => t.trim().normalize('NFC').toLowerCase().replace(/\s+/gu, ' ')).join('\t');
    if (pairs.has(key)) return null;
    pairs.add(key);
    const label = topic.trim().normalize('NFC');
    topics.set(label, (topics.get(label) ?? 0) + 1);
    if (topics.size > 64) return null;
    const alias = 'p-' + sha256(pin + ':' + id).slice(0, 24);
    const entry: PreviewCorpusEntry = { id: alias, kind, bi: bi.trim(), vi: vi.trim(), topic: label };
    rows.push({ entry, bi: fold(bi), vi: fold(vi) });
  }
  if (words !== counts.word || rows.length - words !== counts.sentence) return null;
  const labels = Array.from(topics, ([topic, count]) => ({ topic, count }));
  labels.sort((a, b) => a.topic.localeCompare(b.topic, 'vi'));
  // Share a stable identity with the server's study-plan cache. Every exposed
  // property is a string, so freezing each entry and then the array is sufficient.
  const entries = Object.freeze(rows.map(row => Object.freeze(row.entry)));
  return { pin, rows, topics: labels, entries };
}

// Recheck the local bytes on every request; cache only the last verified search index.
// No static JSON import, fetch cache, client data store, or file path from the URL.
let index: ReturnType<typeof parse> = null;

async function load(path: string, pin: string) {
  const file = await lstat(path);
  if (!file.isFile() || !file.size || file.size > maxBytes || relative(path, await realpath(path))) return null;
  const handle = await open(path, 'r');
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || file.dev !== stat.dev || file.ino !== stat.ino || file.size !== stat.size) return null;
    const bytes = Buffer.alloc(stat.size);
    for (let offset = 0; offset < bytes.length;) {
      const { bytesRead } = await handle.read(bytes, offset, bytes.length - offset, offset);
      if (!bytesRead) return null;
      offset += bytesRead;
    }
    if ((await handle.stat()).size !== bytes.length || sha256(bytes) !== pin) return null;
    if (index?.pin !== pin) index = parse(bytes, pin);
    return index;
  } finally {
    await handle.close();
  }
}

// Keep the full alias table on the server. The client only needs the matching result.
export async function readPreviewCorpusEntries(): Promise<readonly PreviewCorpusEntry[] | null> {
  const settings = config();
  if (!settings) return null;
  try {
    const data = await load(settings.path, settings.pin);
    return data?.entries ?? null;
  } catch {
    return null;
  }
}

export async function readPreviewCorpus(input: Input): Promise<Preview | null> {
  const settings = config();
  const request = filters(input);
  if (!settings || !request) return null;
  try {
    const data = await load(settings.path, settings.pin);
    if (!data) return null;
    const { query, needle } = request;
    const { kind, topic, lang } = query;
    const matches = data.rows.filter(({ entry, bi, vi }) =>
      (!kind || entry.kind === kind) && (!topic || entry.topic === topic) &&
      (!needle || (lang !== 'vi' && bi.includes(needle)) || (lang !== 'bi' && vi.includes(needle))));
    const pages = Math.max(1, Math.ceil(matches.length / pageSize));
    const page = Math.min(request.page, pages);
    return {
      entries: matches.slice((page - 1) * pageSize, page * pageSize).map(row => ({ ...row.entry })),
      totals: { ...counts },
      topics: data.topics.map(t => ({ ...t })),
      total: matches.length, page, pageSize, pages, query,
    };
  } catch {
    // Keep private file paths and contents out of error responses.
    return null;
  }
}
