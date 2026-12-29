'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { RecordingControl } from '@/components/recording-control';
import { NativeAudioRateToggle } from '@/components/ui/clip-audio-controls';
import { recordDailyQuestProgress } from '@/features/learn/daily-quests';
import { applyPlaybackRate, type PlaybackRate } from '@/features/speech/use-clip-audio';
import type { ExerciseProps } from './types';

export function Speak({ exercise, disabled, onAnswer }: ExerciseProps) {
  const t = useTranslations('player');
  const audioRef = useRef<HTMLAudioElement>(null);
  const [rate, setRate] = useState<PlaybackRate>(1);

  return <div className="stack">
    {exercise.prompt?.audio_url && (
      <div className="native-audio-row">
        <audio
          ref={audioRef}
          controls
          preload="auto"
          src={exercise.prompt.audio_url}
          aria-label={t('listen')}
          onPlay={() => {
            applyPlaybackRate(audioRef.current, rate);
            try {
              recordDailyQuestProgress('audio');
            } catch {
              // Ignore quest storage errors in isolated contexts.
            }
          }}
        />
        <NativeAudioRateToggle audioRef={audioRef} rate={rate} onRateChange={setRate} />
      </div>
    )}
    <RecordingControl
      disabled={disabled}
      onRecorded={(key) => {
        if (key) {
          try {
            recordDailyQuestProgress('speaking');
          } catch {
            // Ignore quest storage errors in isolated contexts.
          }
        }
        onAnswer(key ? { audio_key: key } : null);
      }}
    />
  </div>;
}
