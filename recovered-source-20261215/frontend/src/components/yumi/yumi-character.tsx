'use client';

import { useRef, useState, type RefObject } from 'react';
import type { YumiActivity, YumiExpression } from '@/features/yumi/pet-state';
import { YUMI_POSE_ART_MAP, type YumiPoseArt } from './yumi-pose-art';
import { CENTER_RIG_STYLE } from './yumi-rig-transform';

export { YUMI_POSE_ART_MAP, YUMI_POSE_ART_URLS } from './yumi-pose-art';

type YumiCharacterProps = {
  expression: YumiExpression;
  activity: YumiActivity;
  rigRef?: RefObject<HTMLSpanElement | null>;
  artBuffer?: { decoded: string | null; show: (url: string) => void };
  talking?: boolean;
  blinking?: boolean;
  className?: string;
};

function resolveYumiPoseArt(
  expression: YumiExpression,
  activity: YumiActivity,
): YumiPoseArt {
  if (activity === 'sleeping' || expression === 'sleepy') return 'sleepy';
  if (expression === 'shy') return 'shy';
  if (activity === 'flying') return 'flying';
  if (
    expression === 'happy'
    || expression === 'excited'
    || activity === 'petted'
    || activity === 'celebrating'
  ) {
    return 'proud';
  }
  if (expression === 'listening') return 'listen';
  if (expression === 'curious') return 'curious';
  return 'wave';
}

const FALLBACK_POSES = [YUMI_POSE_ART_MAP.wave, YUMI_POSE_ART_MAP.proud, YUMI_POSE_ART_MAP.listen];

export function YumiCharacter({
  expression,
  activity,
  rigRef,
  artBuffer,
  talking = false,
  blinking = false,
  className,
}: YumiCharacterProps) {
  const poseKey = resolveYumiPoseArt(expression, activity);
  const requestedUrl = YUMI_POSE_ART_MAP[poseKey];
  const [failedUrls, setFailedUrls] = useState<ReadonlySet<string>>(() => new Set());
  const [localDecoded, setLocalDecoded] = useState<string | null>(null);
  const candidateRef = useRef<HTMLImageElement>(null);
  const decoded = artBuffer ? artBuffer.decoded : localDecoded;
  const show = artBuffer ? artBuffer.show : setLocalDecoded;
  const missing = failedUrls.has(requestedUrl);
  const poseUrl = missing ? FALLBACK_POSES.find(url => !failedUrls.has(url)) ?? '/yumi-192.png' : requestedUrl;
  const pending = decoded !== poseUrl;
  const held = pending && decoded && !failedUrls.has(decoded) ? decoded : null;
  const articulated = poseKey === 'flying' && !missing && !held;

  function fail(url: string) {
    setFailedUrls(previous => previous.has(url) ? previous : new Set([...previous, url]));
  }

  function revealWhenDecoded(image: HTMLImageElement, url: string) {
    const reveal = () => {
      if (candidateRef.current === image) show(url);
    };
    if (!image.decode) return reveal();
    void image.decode().then(reveal, () => {
      if (candidateRef.current === image) fail(url);
    });
  }

  return (
    <span
      aria-hidden="true"
      data-expression={expression}
      data-activity={activity}
      data-pose-art={poseKey}
      data-art-pending={pending || undefined}
      data-flap={articulated || undefined}
      data-art-fallback={missing || undefined}
      data-talking={talking ? 'true' : 'false'}
      data-blinking={blinking ? 'true' : 'false'}
      className={className ? `yumi-char ${className}` : 'yumi-char'}
    >
      <span className="yumi-char-rig" ref={rigRef} style={CENTER_RIG_STYLE}>
        <span className="yumi-char-motion">
          {/* Keep the last painted layer until its replacement is decoded. Keys
              retain the actual image nodes across rapid/cancelled pose changes. */}
          {(held ? [held, poseUrl] : [poseUrl]).map(url => {
            const requested = url === poseUrl;
            const buffered = requested && held !== null;
            return (
              // eslint-disable-next-line @next/next/no-img-element -- Small local WebPs with intrinsic dimensions.
              <img
                key={url}
                ref={requested ? candidateRef : undefined}
                src={url}
                onLoad={requested ? event => revealWhenDecoded(event.currentTarget, url) : undefined}
                onError={requested ? () => fail(url) : undefined}
                alt=""
                width={512}
                height={468}
                draggable={false}
                decoding="async"
                className={buffered ? 'yumi-char-buffer' : 'yumi-char-img'}
              />
            );
          })}
          {articulated && <span className="yumi-char-flight-wing" aria-hidden="true" />}
        </span>

        <span className="yumi-char-chirp" aria-hidden="true">
          <svg
            viewBox="0 0 28 28"
            width="24"
            height="24"
            fill="none"
            aria-hidden="true"
            focusable="false"
          >
            <path
              d="M5 17.5 C9.5 16.5 11.5 13 10.5 8.5"
              stroke="#e0583c"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path
              d="M11 21 C17 19.2 20 13.8 18.2 7"
              stroke="#f1b93b"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <path
              d="M22.5 5.5 L23.5 8 L26 9 L23.5 10 L22.5 12.5 L21.5 10 L19 9 L21.5 8 Z"
              fill="#f1b93b"
            />
          </svg>
        </span>

        <span className="yumi-char-sparkles" aria-hidden="true">
          <span className="yumi-char-sparkle yumi-char-sparkle-1" />
          <span className="yumi-char-sparkle yumi-char-sparkle-2" />
        </span>
      </span>

      <span className="yumi-char-zzz" aria-hidden="true">
        <span className="yumi-char-z yumi-char-z-1">z</span>
        <span className="yumi-char-z yumi-char-z-2">Z</span>
        <span className="yumi-char-z yumi-char-z-3">z</span>
      </span>
    </span>
  );
}
