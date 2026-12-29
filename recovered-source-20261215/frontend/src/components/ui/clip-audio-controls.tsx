'use client';

import { useTranslations } from 'next-intl';
import type { RefObject } from 'react';
import { GaugeIcon, RepeatIcon, VolumeIcon } from '@/components/ui/icons';
import {
  applyPlaybackRate,
  useClipAudio,
  type PlaybackRate,
} from '@/features/speech/use-clip-audio';
import '@/app/styles/audio-controls.css';

export type ClipAudioController = ReturnType<typeof useClipAudio>;

export type ClipAudioControlsProps = {
  url?: string | null;
  label?: string;
  allowLoop?: boolean;
  compact?: boolean;
  className?: string;
  /** Share the audio controller across cards so starting one clip stops the previous one. */
  controller?: ClipAudioController;
  onPlay?: (rate: PlaybackRate) => void;
  onEnded?: () => void;
};

export function ClipAudioControls({
  url,
  label,
  allowLoop = false,
  compact = false,
  className,
  controller,
  onPlay,
  onEnded,
}: ClipAudioControlsProps) {
  const common = useTranslations('common');
  const player = useTranslations('player');
  const internalController = useClipAudio();
  const audio = controller ?? internalController;

  if (!url) return null;

  const isActiveUrl = audio.playingUrl === url;
  const isPlayingNormal = isActiveUrl && audio.playingRate === 1;
  const isPlayingSlow = isActiveUrl && audio.playingRate === 0.75;

  const playLabel = label?.trim() || player('listen');
  const slowAriaLabel = label?.trim() ? `${common('audioSlow')} — ${label.trim()}` : common('audioSlow');
  const loopAriaLabel = label?.trim() ? `${common('audioLoop')} — ${label.trim()}` : common('audioLoop');

  function triggerPlay(rate: PlaybackRate) {
    const alreadyPlayingAtRate = audio.playingUrl === url && audio.playingRate === rate;
    audio.toggle(url, { rate, onEnded });
    if (!alreadyPlayingAtRate) onPlay?.(rate);
  }

  return (
    <span className={['clip-audio-controls', compact ? 'is-compact' : '', className ?? ''].filter(Boolean).join(' ')}>
      <button
        type="button"
        className="clip-audio-btn clip-audio-play"
        aria-pressed={isPlayingNormal}
        aria-label={compact ? `${playLabel} (${common('audioNormal')})` : undefined}
        onClick={() => triggerPlay(1)}
      >
        <VolumeIcon width={17} height={17} />
        <span>{compact ? '1×' : playLabel}</span>
      </button>

      <button
        type="button"
        className="clip-audio-btn clip-audio-slow"
        aria-pressed={isPlayingSlow}
        aria-label={slowAriaLabel}
        onClick={() => triggerPlay(0.75)}
      >
        <GaugeIcon width={17} height={17} />
        <span className="clip-audio-rate-label">0.75×</span>
      </button>

      {allowLoop && (
        <button
          type="button"
          className="clip-audio-btn clip-audio-loop"
          aria-pressed={audio.looping}
          aria-label={compact ? loopAriaLabel : undefined}
          onClick={() => audio.setLooping((prev) => !prev)}
        >
          <RepeatIcon width={16} height={16} />
          {!compact && <span>{common('audioLoop')}</span>}
        </button>
      )}
    </span>
  );
}

export type NativeAudioRateToggleProps = {
  audioRef: RefObject<HTMLAudioElement | null>;
  rate: PlaybackRate;
  onRateChange: (next: PlaybackRate) => void;
  className?: string;
};

/**
 * Companion 0.75x / 1x speed button for existing native <audio controls> elements
 * (Shadowing, ScriptedCall, ListenType, Speak).
 */
export function NativeAudioRateToggle({
  audioRef,
  rate,
  onRateChange,
  className,
}: NativeAudioRateToggleProps) {
  const common = useTranslations('common');
  const isSlow = rate === 0.75;

  function toggleRate() {
    const next: PlaybackRate = isSlow ? 1 : 0.75;
    onRateChange(next);
    applyPlaybackRate(audioRef.current, next);
  }

  return (
    <button
      type="button"
      className={['clip-audio-btn clip-audio-slow', className ?? ''].filter(Boolean).join(' ')}
      aria-pressed={isSlow}
      aria-label={isSlow ? common('audioNormal') : common('audioSlow')}
      onClick={toggleRate}
    >
      <GaugeIcon width={17} height={17} />
      <span className="clip-audio-rate-label">{isSlow ? '0.75×' : common('audioSlow')}</span>
    </button>
  );
}
