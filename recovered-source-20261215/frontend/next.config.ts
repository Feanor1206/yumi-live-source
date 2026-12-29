import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import createSerwist from '@serwist/next';
import bundleAnalyzer from '@next/bundle-analyzer';
import { developmentGateway } from './src/api/config';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');
const withSerwist = createSerwist({
  swSrc: 'src/app/sw.ts',
  swDest: 'public/sw.js',
  disable: process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_API_MOCK === 'true',
  // Fetch route assets as visited to stay within the gateway's request budget on first load.
  globPublicPatterns: ['yumi-*.png'],
  exclude: [/^static\//],
});

const withAnalysis = bundleAnalyzer({ enabled: process.env.ANALYZE === 'true', openAnalyzer: false });
const config: NextConfig = {
  output: 'standalone',
  ...(process.env.YUMI_UNLOCK_PREVIEW === '2' ? { distDir: '.next-unlock-release' }
    : process.env.YUMI_UNLOCK_PREVIEW === '1' ? { distDir: '.next-unlock' }
    : process.env.YUMI_ATLAS_PREVIEW === '2' ? { distDir: '.next-atlas-release' }
    : process.env.YUMI_ATLAS_PREVIEW === '1' ? { distDir: '.next-atlas' }
    : process.env.YUMI_ISLAND_PREVIEW === '2' ? { distDir: '.next-islands-release' }
    : process.env.YUMI_ISLAND_PREVIEW === '1' ? { distDir: '.next-islands' }
    : process.env.YUMI_CORPUS_STUDY_BUILD === '2' ? { distDir: '.next-corpus-release' }
    : process.env.YUMI_CORPUS_STUDY_BUILD === '1' ? { distDir: '.next-corpus-study' }
    : process.env.YUMI_CORPUS_PREVIEW_BUILD === '1' ? { distDir: '.next-corpus' }
    : process.env.YUMI_DROPDOWN_PREVIEW === '1' ? { distDir: '.next-dropdown' } : {}),
  poweredByHeader: false,
  agentRules: false,
  async rewrites() {
    if (process.env.NODE_ENV !== 'development' || process.env.NEXT_PUBLIC_API_MOCK === 'true') return [];

    const gateway = developmentGateway();
    return ['/api/:path*', '/media/content-audio/:path*'].map((source) => ({
      source,
      destination: gateway + source,
    }));
  },
  async headers() {
    const corpus = {
      source: '/:locale(vi|en)/corpus/:path*',
      headers: [
        { key: 'Cache-Control', value: 'private, no-store, max-age=0' },
        { key: 'Referrer-Policy', value: 'no-referrer' },
        { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
        { key: 'X-Frame-Options', value: 'DENY' },
      ],
    };
    if (process.env.NODE_ENV !== 'production') return [corpus];

    return [corpus, ...['/images/:asset*', '/fonts/:asset*', '/voice/:asset*'].map((source) => ({
      source,
      headers: [{ key: 'Cache-Control', value: 'public, max-age=3600' }],
    }))];
  },
};

export default withAnalysis(withSerwist(withNextIntl(config)));
