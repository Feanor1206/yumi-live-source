'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { compareVoiceSample, maxPitch, minPitch, type VoiceComparisonResult, type VoiceShape } from '@/features/play/voice-analysis';
import { useLessonMotion } from '@/player/motion';

const width = 640;
const height = 152;
type View = 'waveform' | 'pitch';

function wavePath(shape: VoiceShape, duration: number) {
  const middle = height / 2;
  const right = width * shape.duration / duration;
  const points = shape.peaks.map((peak, index) => ({
    x: ((index + .5) * right / shape.peaks.length).toFixed(1),
    y: peak * (middle - 12),
  }));
  const upper = points.map(({ x, y }) => 'L' + x + ' ' + (middle - y).toFixed(1));
  const lower = points.reverse().map(({ x, y }) => 'L' + x + ' ' + (middle + y).toFixed(1));
  return 'M0 ' + middle + upper.join('') + 'L' + right + ' ' + middle + lower.join('') + 'Z';
}

function pitchPath(shape: VoiceShape, duration: number) {
  let needsMove = true;
  return shape.pitch.map(({ time, hz }) => {
    if (hz === null) { needsMove = true; return ''; }
    const y = height - (hz - minPitch) / (maxPitch - minPitch) * height;
    const point = (needsMove ? 'M' : 'L') + (width * time / duration).toFixed(1) + ' ' + y.toFixed(1);
    needsMove = false;
    return point;
  }).join('');
}

export function VoiceComparison({ clip, sampleUrl, withPitch }: {
  clip: Blob; sampleUrl: string; withPitch: boolean;
}) {
  const t = useTranslations('shadowing');
  const format = useFormatter();
  const [result, setResult] = useState<VoiceComparisonResult | null>(null);
  const [view, setView] = useState<View>('waveform');
  const motion = useLessonMotion('yumi-feedback');

  useEffect(() => {
    const controller = new AbortController();
    void compareVoiceSample(clip, sampleUrl, withPitch, controller.signal).then((comparison) => {
      if (!controller.signal.aborted) setResult(comparison);
    });
    return () => controller.abort();
  }, [clip, sampleUrl, withPitch]);

  if (!result || result === 'quiet' || result === 'error') {
    return <p role="status" className="small muted">{t(!result ? 'analyzing' : result === 'quiet' ? 'quiet' : 'analyzeError')}</p>;
  }
  const { reference, learner } = result;
  const duration = Math.max(reference.duration, learner.duration);
  const draw = view === 'pitch' ? pitchPath : wavePath;
  const seconds = (value: number) => format.number(value, { maximumFractionDigits: 2 });

  return <div className="voice-comparison stack" ref={motion}>
    <div className="between">
      <h3>{t('compare')}</h3>
      {withPitch && <div className="line">
        <button type="button" className="voice-chart-switch" aria-pressed={view === 'waveform'} onClick={() => setView('waveform')}>{t('waveform')}</button>
        <button type="button" className="voice-chart-switch" aria-pressed={view === 'pitch'} onClick={() => setView('pitch')}>{t('pitch')}</button>
      </div>}
    </div>
    <figure className="voice-chart stack">
      <ul className="voice-chart-legend small line">
        <li>{t('sampleDuration', { seconds: seconds(reference.duration) })}</li>
        <li>{t('learnerDuration', { seconds: seconds(learner.duration) })}</li>
      </ul>
      {view === 'pitch' && <p className="small muted">{t('pitchRange', { min: minPitch, max: maxPitch })}</p>}
      <div className="voice-chart-frame" data-view={view}>
        <svg role="img" aria-label={t(view === 'pitch' ? 'pitchAlt' : 'waveAlt')}
          viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
          <path className="voice-chart-sample" d={draw(reference, duration)} />
          <path className="voice-chart-learner" d={draw(learner, duration)} />
        </svg>
      </div>
      <div className="voice-chart-time small muted" aria-hidden="true">
        <span>0</span><span>{seconds(duration / 2)}</span><span>{t('seconds', { seconds: seconds(duration) })}</span>
      </div>
      <figcaption className="small muted">{t(view === 'pitch' ? 'pitchHint' : 'timingHint')}</figcaption>
    </figure>
  </div>;
}
