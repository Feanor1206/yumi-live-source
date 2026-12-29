'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { useRecording } from '@/features/speech/use-recording';
import { Button } from './ui/button';

const waveformBars = 12;

function RecordingWaveform({ stream }: { stream: MediaStream }) {
  const waveform = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!waveform.current || typeof AudioContext !== 'function') return;
    const preference = typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
    if (preference?.matches) return;
    const bars = waveform.current.querySelectorAll('span');

    let context: AudioContext | undefined;
    try {
      const audio = new AudioContext();
      context = audio;
      const source = audio.createMediaStreamSource(stream);
      const analyser = audio.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      void audio.resume().catch(() => undefined);
      const samples = new Uint8Array(analyser.fftSize);
      const step = Math.floor(samples.length / bars.length);

      const timer = window.setInterval(() => {
        if (preference?.matches || document.hidden) return;
        analyser.getByteTimeDomainData(samples);
        bars.forEach((bar, index) => {
          const start = index * step;
          let peak = 0;
          for (let sample = start; sample < start + step; sample++) {
            peak = Math.max(peak, Math.abs(samples[sample] - 128));
          }
          bar.style.transform = `scaleY(${Math.max(.16, Math.min(1, peak / 64))})`;
        });
      }, 100);

      return () => {
        window.clearInterval(timer);
        source.disconnect();
        void audio.close().catch(() => undefined);
      };
    } catch {
      void context?.close().catch(() => undefined);
    }
  }, [stream]);

  return <div className="recording-waveform" aria-hidden="true" ref={waveform}>
    {Array.from({ length: waveformBars }, (_, index) => <span key={index} />)}
  </div>;
}

export function RecordingControl({ disabled, onRecorded }: { disabled: boolean; onRecorded: (key: string | null) => void }) {
  const t = useTranslations('player');
  const common = useTranslations('common');
  const { status, start, stop, stream } = useRecording(onRecorded);
  const recording = status === 'recording';
  const busy = status === 'requesting' || status === 'uploading';

  return <div className="stack">
    <p className="small muted">{t('microphoneHelp')}</p>
    <div className="line"><Button type="button" variant="secondary" disabled={disabled} aria-disabled={busy || undefined} onClick={() => {
      if (busy) return;
      if (recording) stop();
      else void start();
    }}>
      {t(recording ? 'stop' : 'record')}
    </Button>{(busy || recording || status === 'ready') && <p role="status">{busy ? common('loading') : t(recording ? 'recording' : 'clipReady')}</p>}
      {recording && stream && <RecordingWaveform stream={stream} />}
    </div>
    {status === 'error' && <p role="alert" className="alert">{t('recordError')}</p>}
  </div>;
}
