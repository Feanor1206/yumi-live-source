'use client';

import Image from 'next/image';
import { useState } from 'react';
import { VideoIcon } from '@/components/ui/icons';
import type { VideoTopic } from '@/features/videos/catalog';
import art from './video-discovery.module.css';

const themes = {
  greetings: 'shadowing',
  lessons: 'phrasebook',
  native: 'dictation',
  culture: 'cinema',
} as const satisfies Record<VideoTopic, string>;

// Use local covers so browsing the list doesn’t send video IDs to YouTube.
export function VideoCover({ topic, waiting = false }: { topic: VideoTopic; waiting?: boolean }) {
  const [failed, setFailed] = useState<string | null>(null);
  const theme = themes[topic];
  if (failed === theme) {
    return (
      <div className="videos-thumb-fallback" aria-hidden="true">
        <VideoIcon className="videos-thumb-fallback-icon" />
      </div>
    );
  }
  return (
    <div className={art.cover} data-theme={topic} data-waiting={waiting || undefined} aria-hidden="true">
      <Image
        alt=""
        aria-hidden="true"
        unoptimized
        width={theme === 'cinema' ? 320 : 240}
        height={theme === 'cinema' ? 200 : 160}
        loading={waiting ? 'eager' : 'lazy'}
        src={`/images/yumi-atlas/activity-${theme}.svg`}
        onError={() => setFailed(theme)}
      />
    </div>
  );
}
