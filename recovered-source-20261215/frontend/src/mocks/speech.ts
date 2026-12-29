import { http, HttpResponse } from 'msw';
import { mockId } from './data';
import { api, authHandler, authorRoles, problem, readJson } from './http';

const storedClips = new Map<string, string>();
const reserved = new Set<string>();

export const mockAudioUrl = (key: string) => storedClips.get(key);

export const speechHandlers = [
  http.get(api('speech', '/v1/capabilities'), () => (
    HttpResponse.json({ asr_backend: 'mock', asr: { bi: true, vi: true }, tts: { bi: false, vi: false } })
  )),
  http.post(api('speech', '/v1/uploads'), ({ request }) => authHandler(async (user) => {
    const data = await readJson<{ purpose: string; content_type: string; size_bytes: number }>(request);
    if (data.purpose === 'content_audio_src' && !authorRoles.some((role) => user.roles.includes(role))) {
      return problem(403, 'FORBIDDEN');
    }
    if (data.size_bytes < 1 || data.size_bytes > 10_485_760) return problem(422, 'VALIDATION_FAILED');
    const id = mockId();
    reserved.add(id);
    return HttpResponse.json({
      audio_key: id,
      upload_url: new URL(`/api/speech/mock-upload/${id}`, request.url).href,
      method: 'PUT',
      headers: { 'Content-Type': data.content_type },
      expires_at: new Date(Date.now() + 600_000).toISOString(),
    }, { status: 201 });
  }, request)),
  http.put(api('speech', '/mock-upload/:key'), async ({ request, params }) => {
    const key = String(params.key);
    if (!reserved.delete(key)) return problem(404, 'NOT_FOUND');
    storedClips.set(key, URL.createObjectURL(await request.blob()));
    return new HttpResponse(null, { status: 204 });
  }),
];
