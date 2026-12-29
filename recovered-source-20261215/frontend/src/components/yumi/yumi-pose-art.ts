import type { YumiPose } from '@/features/yumi/pet-state';

export type YumiPoseArt = YumiPose | 'flying' | 'shy' | 'sleepy';

export const YUMI_POSE_ART_MAP: Readonly<Record<YumiPoseArt, string>> = {
  wave: '/images/voice-scenes/call-yumi.webp',
  proud: '/images/yumi-art/yumi-proud.webp',
  curious: '/images/yumi-art/yumi-curious.webp',
  listen: '/images/voice-scenes/shadowing-yumi.webp',
  flying: '/images/yumi-art/yumi-flying.webp',
  shy: '/images/yumi-art/yumi-shy.webp',
  sleepy: '/images/yumi-art/yumi-sleepy.webp',
};

export const YUMI_POSE_ART_URLS: readonly string[] = [
  YUMI_POSE_ART_MAP.wave,
  YUMI_POSE_ART_MAP.proud,
  YUMI_POSE_ART_MAP.curious,
  YUMI_POSE_ART_MAP.listen,
  YUMI_POSE_ART_MAP.flying,
  YUMI_POSE_ART_MAP.shy,
  YUMI_POSE_ART_MAP.sleepy,
];
