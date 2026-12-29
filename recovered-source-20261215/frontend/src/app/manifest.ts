import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Yumi · Bislama Learn',
    short_name: 'Yumi',
    start_url: '/',
    display: 'standalone',
    background_color: '#f9f5ea',
    theme_color: '#f9f5ea',
    icons: [192, 512].map((size) => ({ src: `/yumi-${size}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose: 'any' })),
  };
}
