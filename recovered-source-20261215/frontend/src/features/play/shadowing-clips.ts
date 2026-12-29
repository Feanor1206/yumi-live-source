import { hotelClips, type VoiceClip } from './voice-clips';

export const toneLicense = 'https://creativecommons.org/licenses/by-sa/3.0/';

const tones = [
  ['ngang', 'Thanh ngang', 'Level tone'],
  ['huyen', 'Thanh huyền', 'Falling tone (huyền)'],
  ['sac', 'Thanh sắc', 'Rising tone (sắc)'],
  ['hoi', 'Thanh hỏi', 'Hỏi tone'],
  ['nga', 'Thanh ngã', 'Ngã tone'],
  ['nang', 'Thanh nặng', 'Nặng tone'],
] as const;

export const shadowingClips: Record<VoiceClip['lang'], VoiceClip[]> = {
  bi: [hotelClips.stay, hotelClips.greeting, hotelClips.goodbye],
  vi: tones.map(([id, vi, en]) => ({
    id, lang: 'vi', text: vi, meaning: { vi, en }, url: '/voice/dhn-tones/' + id + '.mp3',
  })),
};

export function toneSource(id: string) {
  return 'https://commons.wikimedia.org/wiki/File:Vi_' + id + '_tone.ogg';
}
