'use client';

import { browserFetch } from '@/api/auth';
import { requireData, speech } from '@/api/client';
import { useAudioCapture } from './use-audio-capture';

const mimeAliases: Record<string, string> = {
  'audio/mp3': 'audio/mpeg',
  'audio/x-m4a': 'audio/mp4',
  'audio/wave': 'audio/wav',
};

export async function uploadAudio(file: Blob, purpose: 'recording' | 'content_audio_src') {
  const allowed = ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/flac'] as const;
  const normalizedType = file.type.split(';', 1)[0].trim().toLowerCase();
  const resolvedType = mimeAliases[normalizedType] ?? normalizedType;
  const mime = allowed.find((format) => format === resolvedType);
  if (!mime || file.size < 1 || file.size > 10_485_760) throw new Error('Invalid audio file');
  const slot = requireData(await speech.POST('/v1/uploads', { body: { purpose, content_type: mime, size_bytes: file.size } }));
  const put = await browserFetch(new Request(new URL(slot.upload_url, location.origin), {
    method: slot.method, headers: slot.headers, body: file,
  }));
  if (!put.ok) throw new Error(`Upload failed (${put.status})`);
  return slot.audio_key;
}

export function useRecording(onRecorded: (audioKey: string | null) => void) {
  const mic = useAudioCapture((file) => uploadAudio(file, 'recording'), onRecorded);
  return { ...mic, status: mic.status === 'processing' ? 'uploading' as const : mic.status };
}
