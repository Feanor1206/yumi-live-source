import type { Exercise } from './store';

export async function prefetchAudio(exercises: Exercise[], progress: (count: number, total: number) => void, signal: AbortSignal) {
  const urls = [...new Set(exercises.flatMap((item) => [
    item.prompt?.audio_url, ...[...item.choices ?? [], ...item.left_items ?? [], ...item.right_items ?? []].map((entry) => entry.audio_url),
  ]).filter((url): url is string => !!url))];
  let next = 0;
  let finished = 0;
  progress(finished, urls.length);

  async function fetchNext() {
    while (next < urls.length && !signal.aborted) {
      const url = urls[next++];
      try {
        const result = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(6_000)]) });
        if (result.ok) await result.arrayBuffer();
      } catch { /* An unavailable clip does not prevent the player from opening. */ }
      if (!signal.aborted) progress(++finished, urls.length);
    }
  }

  await Promise.all(Array.from({ length: Math.min(4, urls.length) }, fetchNext));
}
