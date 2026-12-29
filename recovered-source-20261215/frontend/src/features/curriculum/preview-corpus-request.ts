import 'server-only';

import { headers } from 'next/headers';
import { previewCorpusEnabled } from './preview-corpus';

/** A local preview with opt-in data, not an authentication mechanism or a public deployment. */
export async function corpusPreviewForRequest(): Promise<boolean> {
  const expectedHost = process.env.YUMI_PREVIEW_CORPUS_HOST;
  if (!expectedHost || !/^127\.0\.0\.1:[1-9]\d{3,4}$/.test(expectedHost)
    || Number(expectedHost.split(':')[1]) > 65535 || !previewCorpusEnabled()) return false;
  const requestHeaders = await headers();
  const host = requestHeaders.get('host');
  const forward = requestHeaders.get('x-forwarded-host');
  if (host !== expectedHost || (forward !== null && forward !== expectedHost)) return false;
  if (requestHeaders.get('sec-fetch-site') !== 'cross-site') return true;
  // Allow direct navigation from an external link while blocking cross-site requests and frames.
  return requestHeaders.get('sec-fetch-mode') === 'navigate'
    && requestHeaders.get('sec-fetch-dest') === 'document'
    && requestHeaders.get('sec-fetch-user') === '?1';
}
