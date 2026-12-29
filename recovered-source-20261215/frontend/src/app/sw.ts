/// <reference lib="webworker" />

import { CacheFirst, CacheableResponsePlugin, ExpirationPlugin, NetworkOnly, RangeRequestsPlugin, Serwist, StaleWhileRevalidate } from 'serwist';
import type { PrecacheEntry } from 'serwist';

declare const self: ServiceWorkerGlobalScope & { __SW_MANIFEST?: (PrecacheEntry | string)[] };

new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  runtimeCaching: [
    { matcher: ({ url }) => url.pathname.startsWith('/api/'), handler: new NetworkOnly() },
    {
      matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/media/content-audio/'),
      handler: new CacheFirst({
        cacheName: 'content-audio',
        plugins: [
          new CacheableResponsePlugin({ statuses: [200] }),
          new ExpirationPlugin({ maxEntries: 160, purgeOnQuotaError: true }),
          new RangeRequestsPlugin(),
        ],
      }),
    },
    {
      matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/_next/static/'),
      handler: new StaleWhileRevalidate({
        cacheName: 'static-assets',
        plugins: [new ExpirationPlugin({ maxEntries: 80, purgeOnQuotaError: true })],
      }),
    },
  ],
}).addEventListeners();
