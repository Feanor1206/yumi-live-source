'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { GlossableText } from '@/components/study/glossable-text';
import { Button } from '@/components/ui/button';
import { NativeAudioRateToggle } from '@/components/ui/clip-audio-controls';
import { recordDailyQuestProgress } from '@/features/learn/daily-quests';
import { callReplies, type CallStep, type Reply } from '@/features/play/scripted-call';
import { hotelClips, peaceCorpsAudio, peaceCorpsScript } from '@/features/play/voice-clips';
import { useLocalRecording } from '@/features/speech/use-audio-capture';
import { applyPlaybackRate, type PlaybackRate } from '@/features/speech/use-clip-audio';
import { Link } from '@/i18n/navigation';
import { useLessonMotion } from '@/player/motion';
import { VoiceIntro } from './voice-intro';
import { VoiceScene } from './voice-scene';

type Turn = { step: CallStep; reply: Reply };

function Receiver({
  step,
  previous,
  showText,
  toggleText,
  rate,
  onRateChange,
  answer,
  hangUp,
}: {
  step: CallStep;
  previous?: Reply;
  showText: boolean;
  toggleText: () => void;
  rate: PlaybackRate;
  onRateChange: (next: PlaybackRate) => void;
  answer: (reply: Reply) => void;
  hangUp: () => void;
}) {
  const t = useTranslations('call');
  const voice = useTranslations('voice');
  const locale = useLocale() === 'vi' ? 'vi' : 'en';
  const clip = hotelClips[step];
  const replies = callReplies[step];
  const [reply, setReply] = useState<Reply | null>(null);
  const [spokenReply, setSpokenReply] = useState<Reply | null>(null);
  const [audioError, setAudioError] = useState(false);
  const [listening, setListening] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const recordedUrlRef = useRef<string | null>(null);
  const rateRef = useRef<PlaybackRate>(rate);
  const mic = useLocalRecording();
  const motion = useLessonMotion('yumi-question');
  const recording = mic.status === 'recording';
  const busy = mic.status === 'requesting' || mic.status === 'processing';

  useEffect(() => {
    rateRef.current = rate;
    applyPlaybackRate(audio.current, rate);
  }, [rate]);

  useEffect(() => {
    heading.current?.focus();
    const player = audio.current;
    applyPlaybackRate(player, rateRef.current);
    void player?.play().catch(() => undefined);
    return () => player?.pause();
  }, []);

  useEffect(() => {
    const clipUrl = mic.clip?.url ?? null;
    if (clipUrl && clipUrl !== recordedUrlRef.current) {
      recordedUrlRef.current = clipUrl;
      try {
        recordDailyQuestProgress('speaking');
      } catch {
        // Ignore quest storage errors in isolated contexts.
      }
    }
  }, [mic.clip?.url]);

  return <div className="voice-workspace" ref={motion}>
    <div className="voice-call-top between">
      <h2 ref={heading} tabIndex={-1}>{t('receiver')}</h2>
      <Button variant="plain" type="button" onClick={hangUp}>{t('hangUp')}</Button>
    </div>
    <div className="voice-workspace-body stack">
      {previous && <p className="voice-last-reply muted small"><span>{t('youSaid')}</span> <span lang="bi">{previous.text}</span></p>}
      <div className="voice-station">
        <VoiceScene scene="call" ringing={step === 'greeting'} activity={recording ? 'recording' : listening ? 'listening' : 'idle'} />
        <div className="stack">
          <div className="native-audio-row">
            <audio ref={audio} src={clip.url} aria-label={t('receiverAudio')} controls preload="auto"
              onPlay={() => {
                applyPlaybackRate(audio.current, rate);
                try {
                  recordDailyQuestProgress('audio');
                } catch {
                  // Ignore quest storage errors in isolated contexts.
                }
              }}
              onPlaying={() => setListening(true)} onWaiting={() => setListening(false)}
              onPause={() => setListening(false)} onEnded={() => setListening(false)}
              onError={() => { setAudioError(true); setListening(false); }} />
            <NativeAudioRateToggle audioRef={audio} rate={rate} onRateChange={onRateChange} />
          </div>
          {audioError && <p role="status" className="muted small">{voice('audioError')}</p>}
          <div>
            <button type="button" className="voice-text-toggle" aria-expanded={showText || audioError}
              aria-controls="call-caption" onClick={toggleText} disabled={audioError}>{t(showText || audioError ? 'hideText' : 'showText')}</button>
            <div className="voice-caption" id="call-caption" hidden={!showText && !audioError}>
              <p><GlossableText text={clip.text} lang="bi" /></p>
              <p className="muted">{clip.meaning[locale]}</p>
            </div>
          </div>
        </div>
      </div>
      {replies.length ? <form className="stack voice-replies" onSubmit={(event) => {
        event.preventDefault();
        if (reply && !recording && !busy) answer(reply);
      }}>
        <fieldset className="stack" disabled={recording || busy}>
          <legend>{t('turn')}</legend>
          {replies.map((option) => <label className="voice-option" key={option.text}>
            <input type="radio" name="reply" checked={reply === option} onChange={() => setReply(option)} />
            <span><strong lang="bi">{option.text}</strong><span className="muted small">{option.meaning[locale]}</span></span>
          </label>)}
        </fieldset>
        {reply && <div className="stack">
          <p className="muted small">{t('sayHelp')}</p>
          <div className="line">
            <Button variant="secondary" type="button" disabled={busy} onClick={() => {
              if (recording) mic.stop();
              else {
                audio.current?.pause();
                setSpokenReply(reply);
                void mic.start();
              }
            }}>{recording ? voice('stop') : t('recordReply')}</Button>
            {busy && <p role="status" className="small muted">{voice(mic.status === 'requesting' ? 'requesting' : 'preparing')}</p>}
            {recording && <p role="status" className="small muted">{voice('recording')}</p>}
          </div>
          {spokenReply === reply && mic.status === 'error' && <p role="alert" className="alert small">{voice('micError')}</p>}
          {spokenReply === reply && mic.clip && <audio controls src={mic.clip.url} aria-label={voice('yourRecording')} />}
        </div>}
        <div><Button type="submit" disabled={!reply || busy || recording}>{t('submit')}</Button></div>
      </form> : null}
    </div>
  </div>;
}

function CallResult({ turns, restart }: { turns: Turn[]; restart: () => void }) {
  const t = useTranslations('call');
  const locale = useLocale() === 'vi' ? 'vi' : 'en';
  const booked = turns.some(({ step }) => step === 'confirmed');
  const heading = useRef<HTMLHeadingElement>(null);
  const motion = useLessonMotion('yumi-result');

  useEffect(() => { heading.current?.focus(); }, []);

  return <section className="voice-workspace voice-workspace-body stack" ref={motion} aria-labelledby="call-result">
    <h2 id="call-result" ref={heading} tabIndex={-1}>{t(booked ? 'booked' : 'ended')}</h2>
    <p>{t(booked ? 'bookedDetail' : 'endedDetail')}</p>
    {turns.length > 0 && <details>
      <summary className="voice-text-toggle">{t('review')}</summary>
      <ol className="voice-history stack">
        {turns.map(({ step, reply }) => <li className="stack" key={step}>
          <p>
            <span className="small muted">{t('receiver')}</span>
            <br />
            <strong><GlossableText text={hotelClips[step].text} lang="bi" /></strong>
            <br />
            {hotelClips[step].meaning[locale]}
          </p>
          <p>
            <span className="small muted">{t('youSaid')}</span>
            <br />
            <strong><GlossableText text={reply.text} lang="bi" /></strong>
            <br />
            {reply.meaning[locale]}
          </p>
        </li>)}
      </ol>
    </details>}
    <div className="line">
      <Button onClick={restart}>{t('restart')}</Button>
      <Button asChild variant="secondary"><Link href="/play/shadowing" prefetch={false}>{t('shadowing')}</Link></Button>
    </div>
  </section>;
}

export function ScriptedCall() {
  const t = useTranslations('call');
  const [step, setStep] = useState<CallStep | 'done' | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [showText, setShowText] = useState(false);
  const [rate, setRate] = useState<PlaybackRate>(1);

  function start() {
    setTurns([]);
    setShowText(false);
    setStep('greeting');
  }

  return <section className="stack-large">
    <VoiceIntro title={t('title')} intro={step ? undefined : t('intro')} art={!step && <VoiceScene scene="call" />}>
      {!step && <Button onClick={start}>{t('start')}</Button>}
    </VoiceIntro>
    {step === 'done' ? <CallResult turns={turns} restart={start} /> : step
      // Until CR-017 is settled, selecting a reply advances the conversation locally.
      ? <Receiver key={step} step={step} previous={turns.at(-1)?.reply} showText={showText}
        toggleText={() => setShowText((visible) => !visible)} rate={rate} onRateChange={setRate}
        hangUp={() => setStep('done')} answer={(reply) => {
          setTurns((old) => [...old, { step, reply }]);
          setStep(reply.next);
        }} /> : null}
    <footer className="small muted voice-source">
      <p>{t('source')}</p>
      <div className="line">
        <a className="text-link" href={peaceCorpsScript} target="_blank" rel="noreferrer">{t('scriptSource')}</a>
        <a className="text-link" href={peaceCorpsAudio} target="_blank" rel="noreferrer">{t('audioSource')}</a>
      </div>
    </footer>
  </section>;
}
