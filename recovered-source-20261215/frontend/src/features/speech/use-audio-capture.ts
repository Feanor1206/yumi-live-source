'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

const formats = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];
const limitMs = 20_000;
type Status = 'idle' | 'requesting' | 'recording' | 'processing' | 'ready' | 'error';

function release(stream?: MediaStream) {
  stream?.getTracks().forEach((track) => track.stop());
}

export function useAudioCapture<T>(processClip: (blob: Blob) => T | Promise<T>, onResult: (result: T | null) => void) {
  const [status, setStatus] = useState<Status>('idle');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const capture = useRef<MediaRecorder | null>(null);
  const attempt = useRef(0);
  const callbacks = useRef({ processClip, onResult });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => { callbacks.current = { processClip, onResult }; }, [processClip, onResult]);

  const stop = useCallback(() => {
    if (capture.current?.state === 'recording') capture.current.stop();
  }, []);

  const cancel = useCallback(() => {
    attempt.current += 1;
    clearTimeout(timer.current);
    stop();
    release(capture.current?.stream);
    capture.current = null;
  }, [stop]);

  useEffect(() => cancel, [cancel]);

  async function start() {
    cancel();
    const current = attempt.current;
    let acquiredStream: MediaStream | undefined;
    callbacks.current.onResult(null);
    setStream(null);
    setStatus('requesting');
    try {
      const mimeType = formats.find((format) => (
        typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(format)
      ));
      if (!mimeType || typeof navigator.mediaDevices?.getUserMedia !== 'function') throw new Error('Recording is unavailable');
      acquiredStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (attempt.current !== current) {
        release(acquiredStream);
        return false;
      }
      const recorder = new MediaRecorder(acquiredStream, { mimeType });
      capture.current = recorder;
      const chunks: Blob[] = [];
      recorder.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
      recorder.onerror = () => {
        if (attempt.current !== current) return;
        cancel();
        setStream(null);
        setStatus('error');
      };
      recorder.onstop = async () => {
        release(recorder.stream);
        if (attempt.current !== current) return;
        clearTimeout(timer.current);
        capture.current = null;
        setStream(null);
        setStatus('processing');
        try {
          const blob = new Blob(chunks, { type: recorder.mimeType || mimeType });
          if (!blob.size) throw new Error('Empty recording');
          const result = await callbacks.current.processClip(blob);
          if (attempt.current !== current) return;
          callbacks.current.onResult(result);
          setStatus('ready');
        } catch {
          if (attempt.current === current) setStatus('error');
        }
      };
      recorder.start();
      timer.current = setTimeout(stop, limitMs);
      setStream(acquiredStream);
      setStatus('recording');
      return true;
    } catch {
      release(acquiredStream);
      if (attempt.current === current) {
        capture.current = null;
        setStatus('error');
      }
      return false;
    }
  }

  return { status, start, stop, stream };
}

export function useLocalRecording() {
  const [clip, setClip] = useState<{ blob: Blob; url: string } | null>(null);
  const url = useRef<string | null>(null);
  const releaseUrl = useCallback(() => {
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = null;
  }, []);

  useEffect(() => releaseUrl, [releaseUrl]);

  const mic = useAudioCapture((blob) => blob, (blob) => {
    releaseUrl();
    if (blob) {
      url.current = URL.createObjectURL(blob);
      setClip({ blob, url: url.current });
    } else {
      setClip(null);
    }
  });

  return { ...mic, clip };
}
