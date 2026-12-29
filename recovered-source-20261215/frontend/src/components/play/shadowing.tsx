'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { GlossableText } from '@/components/study/glossable-text';
import { Button } from '@/components/ui/button';
import { NativeAudioRateToggle } from '@/components/ui/clip-audio-controls';
import { recordDailyQuestProgress } from '@/features/learn/daily-quests';
import { shadowingClips, toneLicense, toneSource } from '@/features/play/shadowing-clips';
import { hotelClips, peaceCorpsAudio, peaceCorpsScript, type VoiceClip } from '@/features/play/voice-clips';
import { useLocalRecording } from '@/features/speech/use-audio-capture';
import { applyPlaybackRate, type PlaybackRate } from '@/features/speech/use-clip-audio';
import { VoiceComparison } from './voice-comparison';
import { VoiceIntro } from './voice-intro';
import { VoiceScene } from './voice-scene';

// Include all seven clips from Peace Corps Vanuatu Lesson 9. Keep the three familiar
// choices first so returning learners still see stay, greeting and goodbye in order.
const allBislamaShadowingClips: readonly [VoiceClip, ...VoiceClip[]] = [
  hotelClips.stay,
  hotelClips.greeting,
  hotelClips.goodbye,
  hotelClips.rooms,
  hotelClips.price,
  hotelClips.perPerson,
  hotelClips.confirmed,
];

function ShadowingTake({
  sample,
  rate,
  onRateChange,
}: {
  sample: VoiceClip;
  rate: PlaybackRate;
  onRateChange: (next: PlaybackRate) => void;
}) {
  const locale = useLocale() === 'vi' ? 'vi' : 'en';
  const t = useTranslations('shadowing');
  const voice = useTranslations('voice');
  const audio = useRef<HTMLAudioElement>(null);
  const playback = useRef<HTMLAudioElement>(null);
  const recordedClipUrlRef = useRef<string | null>(null);
  const [audioError, setAudioError] = useState(false);
  const [listening, setListening] = useState(false);
  const mic = useLocalRecording();
  const recording = mic.status === 'recording';
  const busy = mic.status === 'requesting' || mic.status === 'processing';

  useEffect(() => {
    const player = audio.current;
    applyPlaybackRate(player, rate);
    return () => player?.pause();
  }, [rate]);

  useEffect(() => {
    const clipUrl = mic.clip?.url ?? null;
    if (clipUrl && clipUrl !== recordedClipUrlRef.current) {
      recordedClipUrlRef.current = clipUrl;
      try {
        recordDailyQuestProgress('speaking');
      } catch {
        // Ignore quest storage errors in isolated contexts.
      }
    }
  }, [mic.clip?.url]);

  async function recordWithSample() {
    const player = audio.current;
    if (!player) return;
    player.pause();
    setAudioError(false);
    if (!await mic.start() || audio.current !== player) return;
    player.currentTime = 0;
    applyPlaybackRate(player, rate);
    try {
      await player.play();
    } catch {
      if (audio.current !== player) return;
      mic.stop();
      setAudioError(true);
    }
  }

  return <div className="stack">
    <div className="voice-station">
      <VoiceScene scene="shadowing" activity={recording ? 'recording' : listening ? 'listening' : 'idle'} />
      <div className="stack">
        <div className="voice-caption">
          <h2 lang={sample.lang === 'bi' ? 'bi' : undefined}>
            {sample.lang === 'bi' ? <GlossableText text={sample.text} lang="bi" /> : sample.meaning[locale]}
          </h2>
          {sample.lang === 'bi' && <p className="muted">{sample.meaning[locale]}</p>}
        </div>
        <div className="native-audio-row">
          <audio ref={audio} controls preload="metadata" aria-label={t('sampleAudio')} src={sample.url}
            onPlay={() => {
              setAudioError(false);
              playback.current?.pause();
              applyPlaybackRate(audio.current, rate);
              try {
                recordDailyQuestProgress('audio');
              } catch {
                // Ignore quest storage errors in isolated contexts.
              }
            }}
            onPlaying={() => setListening(true)} onWaiting={() => setListening(false)}
            onPause={() => setListening(false)} onEnded={() => setListening(false)}
            onError={() => { setAudioError(true); setListening(false); mic.stop(); }} />
          <NativeAudioRateToggle audioRef={audio} rate={rate} onRateChange={onRateChange} />
        </div>
        <p className="small muted">{t('headphones')}</p>
        <div className="line">
          <Button type="button" disabled={busy} onClick={() => {
            if (recording) { audio.current?.pause(); mic.stop(); }
            else void recordWithSample();
          }}>{recording ? voice('stop') : t(mic.clip ? 'tryAgain' : 'record')}</Button>
          {recording && <p role="status" className="small muted">{voice('recording')}</p>}
          {busy && <p role="status" className="small muted">{voice(mic.status === 'requesting' ? 'requesting' : 'preparing')}</p>}
        </div>
        {audioError && <p role="alert" className="alert small">{t('playError')}</p>}
        {mic.status === 'error' && <p role="alert" className="alert small">{voice('micError')}</p>}
      </div>
    </div>
    {mic.clip && !audioError && <>
      <div className="stack">
        <h3>{voice('yourRecording')}</h3>
        <audio ref={playback} controls src={mic.clip.url} aria-label={voice('yourRecording')} onPlay={() => audio.current?.pause()} />
      </div>
      <VoiceComparison key={mic.clip.url} clip={mic.clip.blob} sampleUrl={sample.url} withPitch={sample.lang === 'vi'} />
    </>}
  </div>;
}

export function Shadowing() {
  const t = useTranslations('shadowing');
  const locale = useLocale() === 'vi' ? 'vi' : 'en';
  const [language, setLanguage] = useState<VoiceClip['lang']>('bi');
  const [rate, setRate] = useState<PlaybackRate>(1);
  const samples = language === 'bi' ? allBislamaShadowingClips : shadowingClips.vi;
  const fallbackSample = samples[0] ?? hotelClips.stay;
  const [selected, setSelected] = useState(fallbackSample.id);
  const sample = samples.find(({ id }) => id === selected) ?? fallbackSample;

  return <section className="stack-large">
    <VoiceIntro title={t('title')} intro={t('intro')} />
    <div className="voice-workspace voice-workspace-body stack">
      <div className="voice-shadow-controls">
        <label className="field">
          <span>{t('language')}</span>
          <select className="control" value={language} onChange={(event) => {
            const next = event.target.value === 'vi' ? 'vi' : 'bi';
            setLanguage(next);
            const nextSamples = next === 'bi' ? allBislamaShadowingClips : shadowingClips.vi;
            setSelected((nextSamples[0] ?? hotelClips.stay).id);
          }}>
            <option value="bi">Bislama</option>
            <option value="vi">{t('vietnamese')}</option>
          </select>
        </label>
        <label className="field">
          <span>{t('sample')}</span>
          <select className="control" value={sample.id} onChange={(event) => setSelected(event.target.value)}>
            {samples.map((item) => <option value={item.id} key={item.id}>{item.meaning[locale]}</option>)}
          </select>
        </label>
      </div>
      <ShadowingTake key={sample.url} sample={sample} rate={rate} onRateChange={setRate} />
    </div>
    <footer className="small muted voice-source">
      <p>{t(language === 'bi' ? 'biSource' : 'viSource')}</p>
      {language === 'bi' ? <div className="line">
        <a className="text-link" href={peaceCorpsScript} target="_blank" rel="noreferrer">{t('sourceLink')}</a>
        <a className="text-link" href={peaceCorpsAudio} target="_blank" rel="noreferrer">{t('originalAudio')}</a>
      </div> : <div className="line">
        <a className="text-link" href={toneSource(sample.id)} target="_blank" rel="noreferrer">{t('originalAudio')}</a>
        <a className="text-link" href={toneLicense} target="_blank" rel="noreferrer">CC BY-SA 3.0</a>
      </div>}
    </footer>
  </section>;
}
