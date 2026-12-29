import { corpusPreviewForRequest } from '@/features/curriculum/preview-corpus-request';
import { readPreviewCorpusEntries } from '@/features/curriculum/preview-corpus';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

const headers = {
  'Cache-Control': 'private, no-store, max-age=0',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Frame-Options': 'DENY',
};

export async function GET(request: NextRequest) {
  if (!await corpusPreviewForRequest()) return new Response(null, { status: 404, headers });
  const ids = request.nextUrl.searchParams.getAll('id');
  if (ids.length < 1 || ids.length > 6 || new Set(ids).size !== ids.length
    || ids.some((id) => !/^p-[0-9a-f]{24}$/.test(id))) {
    return Response.json({ items: [] }, { status: 400, headers });
  }
  const entries = await readPreviewCorpusEntries();
  if (entries === null) return new Response(null, { status: 404, headers });
  const selected = new Map<string, typeof entries[number]>();
  for (const entry of entries) if (ids.includes(entry.id)) selected.set(entry.id, entry);
  return Response.json({ items: ids.flatMap((id) => {
    const item = selected.get(id);
    return item ? [item] : [];
  }) }, { headers });
}
