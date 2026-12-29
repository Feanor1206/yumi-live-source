'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  subscribeYumiChatOpen,
  type YumiChatOpenPayload,
} from '@/features/yumi/pet-events';
import { usePathname } from '@/i18n/navigation';

const YumiPet = dynamic(
  () => import('./yumi-pet').then((mod) => mod.YumiPet),
  { ssr: false },
);

const IDLE_DELAY_MS = 900;
const IDLE_TIMEOUT_MS = 1200;

export function YumiPetLoader() {
  // Leave room for the landing page and corpus controls in this corner.
  const pathname = usePathname();
  return pathname === '/' || pathname === '/corpus' || pathname.startsWith('/corpus/')
    ? null : <DeferredYumiPet />;
}

function DeferredYumiPet() {
  const [ready, setReady] = useState(false);
  const [pendingChatRequest, setPendingChatRequest] = useState<YumiChatOpenPayload | null>(null);
  const unsubscribeRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    let idleId: number | null = null;
    let timerId: number | null = null;

    const clearScheduledWake = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
      if (idleId !== null && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleId);
        idleId = null;
      }
    };

    const unsubscribeChatOpen = subscribeYumiChatOpen((payload) => {
      clearScheduledWake();
      setPendingChatRequest(payload);
      setReady(true);
    });

    unsubscribeRef.current = () => {
      unsubscribeChatOpen();
      clearScheduledWake();
      unsubscribeRef.current = null;
    };

    timerId = window.setTimeout(() => {
      timerId = null;
      if (typeof window.requestIdleCallback === 'function') {
        idleId = window.requestIdleCallback(
          () => {
            idleId = null;
            setReady(true);
          },
          { timeout: IDLE_TIMEOUT_MS },
        );
      } else {
        setReady(true);
      }
    }, IDLE_DELAY_MS);

    return () => {
      unsubscribeRef.current?.();
    };
  }, []);

  const handlePetMounted = useCallback(() => {
    unsubscribeRef.current?.();
  }, []);

  return ready ? (
    <YumiPet initialChatRequest={pendingChatRequest} onMounted={handlePetMounted} />
  ) : null;
}
