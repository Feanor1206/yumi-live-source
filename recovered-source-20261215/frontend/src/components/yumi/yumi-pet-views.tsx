'use client';

import { useRef, useState, type PointerEventHandler, type RefObject } from 'react';
import { useTranslations } from 'next-intl';
import type {
  AnchoredCoords,
  PetFacing,
  PetOffset,
  YumiActivity,
  YumiExpression,
  YumiPetMood,
  YumiPose,
} from '@/features/yumi/pet-state';
import type { ActiveBurst, PetAnimation } from './use-pet-timers';
import { YumiCharacter } from './yumi-character';
import { YUMI_POSE_ART_MAP } from './yumi-pose-art';

export function YumiPetParticles({
  burstId,
  combo,
  compact = false,
}: {
  burstId: number;
  combo: boolean;
  compact?: boolean;
}) {
  return (
    <span key={burstId} className="yumi-pet-particles" aria-hidden="true">
      <span className="yumi-pet-particle yumi-pet-petal yumi-pet-p1" />
      <span className="yumi-pet-particle yumi-pet-spark yumi-pet-p2" />
      <span className="yumi-pet-particle yumi-pet-spark yumi-pet-p3" />
      {!compact && (
        <>
          <span className="yumi-pet-particle yumi-pet-leaf yumi-pet-p4" />
          <span className="yumi-pet-particle yumi-pet-petal yumi-pet-p5" />
          <span className="yumi-pet-particle yumi-pet-spark yumi-pet-p6" />
          {combo && <span className="yumi-pet-combo-ring" />}
        </>
      )}
    </span>
  );
}

export function YumiPetWhisper({
  visible,
  coords,
  bislama,
  message,
  bubbleOpen,
}: {
  visible: boolean;
  coords: AnchoredCoords | null;
  bislama: string;
  message: string;
  bubbleOpen: boolean;
}) {
  if (visible && coords) {
    return (
      <div
        className="yumi-pet-whisper-pos"
        data-vertical={coords.vertical}
        style={{ transform: `translate3d(${coords.x}px, ${coords.y}px, 0)` }}
      >
        <div className="yumi-pet-whisper" role="status" aria-live="polite">
          <span className="yumi-pet-whisper-bi" lang="bi">{bislama}</span>
          <span className="yumi-pet-whisper-msg">{message}</span>
        </div>
      </div>
    );
  }
  if (!bubbleOpen) {
    return <span className="yumi-pet-sr-only" role="status" aria-live="polite" />;
  }
  return null;
}

export function YumiPetBubble({
  bubbleRef,
  primaryActionRef,
  bubbleId,
  titleId,
  messageId,
  coords,
  bislama,
  message,
  petCount,
  comboActive,
  onPet,
  onRoam,
  onRest,
  onClose,
  onOpenChat,
}: {
  bubbleRef: RefObject<HTMLDivElement | null>;
  primaryActionRef?: RefObject<HTMLButtonElement | null>;
  bubbleId: string;
  titleId: string;
  messageId: string;
  coords: AnchoredCoords;
  bislama: string;
  message: string;
  petCount: number;
  comboActive: boolean;
  onPet: () => void;
  onRoam: () => void;
  onRest: () => void;
  onClose: () => void;
  onOpenChat: () => void;
}) {
  const t = useTranslations('pet');

  return (
    <div
      className="yumi-pet-bubble-pos"
      data-vertical={coords.vertical}
      style={{ transform: `translate3d(${coords.x}px, ${coords.y}px, 0)` }}
    >
      <div
        ref={bubbleRef}
        id={bubbleId}
        role="dialog"
        aria-modal="false"
        aria-labelledby={titleId}
        aria-describedby={messageId}
        tabIndex={-1}
        className="yumi-pet-bubble"
        data-vertical={coords.vertical}
        data-horizontal={coords.horizontal}
      >
        <div className="yumi-pet-bubble-head">
          <div className="yumi-pet-bubble-meta">
            <p id={titleId} className="yumi-pet-phrase" lang="bi">
              {bislama}
            </p>
            {petCount > 0 && (
              <span className="yumi-pet-count">
                {t('petCount', { count: petCount })}
              </span>
            )}
          </div>
          <button
            type="button"
            className="yumi-pet-close"
            aria-label={t('closeBubble')}
            onClick={onClose}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>

        <div aria-live="polite">
          <p
            id={messageId}
            className={comboActive ? 'yumi-pet-message yumi-pet-combo' : 'yumi-pet-message'}
          >
            {message}
          </p>
        </div>

        <div className="yumi-pet-actions">
          <button
            ref={primaryActionRef}
            type="button"
            className="yumi-pet-action yumi-pet-action-primary"
            onClick={onOpenChat}
          >
            {t('askYumiAction')}
          </button>
          <button
            type="button"
            className="yumi-pet-action"
            onClick={onPet}
          >
            {t('petAction')}
          </button>
          <button
            type="button"
            className="yumi-pet-action"
            onClick={onRoam}
          >
            {t('roamAction')}
          </button>
          <button
            type="button"
            className="yumi-pet-action yumi-pet-action-subtle"
            onClick={onRest}
          >
            {t('restAction')}
          </button>
        </div>

        <p className="yumi-pet-hint">{t('dragHint')}</p>
      </div>
    </div>
  );
}

export function YumiPetChatLoading() {
  const t = useTranslations('pet');

  return (
    <div className="yumi-pet-chat-loading" role="status" aria-live="polite">
      <span className="yumi-pet-chat-loading-dot" aria-hidden="true" />
      <span>{t('chatLoading')}</span>
    </div>
  );
}

export function YumiPetMover({
  moverRef,
  restButtonRef,
  triggerRef,
  offset,
  transitionDuration,
  bodyAnimationDuration,
  isDragging,
  dragDir,
  anim,
  idlePaused,
  pageVisible,
  effectiveResting,
  mood,
  pose,
  facing,
  expression,
  activity,
  rigRef,
  talking,
  blinking,
  activeBurst,
  isBubbleOpen,
  isChatOpen,
  bubbleId,
  chatDialogId,
  dragHandlers,
  onTriggerClick,
  onWake,
}: {
  moverRef: RefObject<HTMLDivElement | null>;
  restButtonRef: RefObject<HTMLButtonElement | null>;
  triggerRef: RefObject<HTMLButtonElement | null>;
  offset: PetOffset;
  transitionDuration: string | undefined;
  bodyAnimationDuration: string | undefined;
  isDragging: boolean;
  dragDir: PetFacing;
  anim: PetAnimation;
  idlePaused: boolean;
  pageVisible: boolean;
  effectiveResting: boolean;
  mood: YumiPetMood;
  pose: YumiPose;
  facing: PetFacing;
  expression: YumiExpression;
  activity: YumiActivity;
  rigRef: RefObject<HTMLSpanElement | null>;
  talking: boolean;
  blinking: boolean;
  activeBurst: ActiveBurst | null;
  isBubbleOpen: boolean;
  isChatOpen: boolean;
  bubbleId: string;
  chatDialogId: string;
  dragHandlers: {
    onPointerDown: PointerEventHandler<HTMLButtonElement>;
    onPointerMove: PointerEventHandler<HTMLButtonElement>;
    onPointerUp: PointerEventHandler<HTMLButtonElement>;
    onPointerCancel: PointerEventHandler<HTMLButtonElement>;
    onLostPointerCapture: PointerEventHandler<HTMLButtonElement>;
  };
  onTriggerClick: () => void;
  onWake: () => void;
}) {
  const t = useTranslations('pet');
  const warmed = useRef(false);
  // Both the active trigger and the rest button can hold the last decoded art.
  const [decodedArt, setDecodedArt] = useState<string | null>(null);
  const artBuffer = { decoded: decodedArt, show: setDecodedArt };
  function warmTriggerPoses() {
    if (warmed.current) return;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (connection?.saveData) return;
    warmed.current = true;
    // Only a click or drag is imminent. The other poses can load when shown.
    for (const url of [YUMI_POSE_ART_MAP.proud, YUMI_POSE_ART_MAP.flying]) {
      const image = new Image();
      image.decoding = 'async';
      image.fetchPriority = 'low';
      image.src = url;
    }
  }

  return (
    <div
      ref={moverRef}
      className="yumi-pet-mover"
      data-dragging={isDragging ? 'true' : 'false'}
      data-hopping={anim === 'hop' ? 'true' : 'false'}
      data-paused={idlePaused ? 'true' : 'false'}
      data-hidden={!pageVisible ? 'true' : 'false'}
      data-resting={effectiveResting ? 'true' : 'false'}
      data-mood={effectiveResting ? 'resting' : mood}
      data-pose={effectiveResting ? 'wave' : pose}
      style={{
        transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
        transitionDuration,
      }}
    >
      {effectiveResting ? (
        <button
          ref={restButtonRef}
          type="button"
          className="yumi-pet-rest-btn"
          aria-label={t('wakeButton')}
          title={t('wakeButton')}
          data-reacting={activeBurst !== null ? 'true' : undefined}
          onClick={onWake}
        >
          <YumiCharacter
            expression="sleepy"
            activity="sleeping"
            artBuffer={artBuffer}
            className="yumi-pet-rest-character"
          />
          {activeBurst && (
            <YumiPetParticles burstId={activeBurst.id} combo={activeBurst.combo} compact />
          )}
        </button>
      ) : (
        <>
          <button
            ref={triggerRef}
            type="button"
            className="yumi-pet-trigger"
            aria-label={t('openButton')}
            aria-expanded={isBubbleOpen || isChatOpen}
            aria-controls={isChatOpen ? chatDialogId : isBubbleOpen ? bubbleId : undefined}
            aria-haspopup="dialog"
            {...dragHandlers}
            onPointerEnter={warmTriggerPoses}
            onFocus={warmTriggerPoses}
            onPointerDownCapture={warmTriggerPoses}
            onClick={onTriggerClick}
          >
            <span className="yumi-pet-facing" data-facing={facing}>
              <span
                className="yumi-pet-tilt"
                data-dragging={isDragging ? 'true' : 'false'}
                data-drag-dir={dragDir}
              >
                <span
                  className="yumi-pet-body"
                  data-anim={anim}
                  style={{ animationDuration: bodyAnimationDuration }}
                >
                  <YumiCharacter
                    expression={expression}
                    activity={activity}
                    artBuffer={artBuffer}
                    rigRef={rigRef}
                    talking={talking}
                    blinking={blinking}
                    className="yumi-pet-bird"
                  />
                </span>
              </span>
            </span>

            {activeBurst && (
              <YumiPetParticles burstId={activeBurst.id} combo={activeBurst.combo} />
            )}
          </button>
          <span className="yumi-pet-shadow" data-anim={anim} aria-hidden="true" />
        </>
      )}
    </div>
  );
}
