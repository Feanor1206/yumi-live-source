import type { AssistantMode } from '@/features/assistant/types';

export type YumiReaction = 'celebrate' | 'encourage' | 'curious' | 'listen' | 'pet';

export type YumiReactionDetail = {
  phrase?: string;
};

export type YumiReactionPayload = {
  reaction: YumiReaction;
  phrase?: string;
};

export const YUMI_REACTION_EVENT = 'yumi:pet-reaction';

export type YumiChatOpenDetail = {
  query?: string;
  mode?: AssistantMode;
};

export type YumiChatOpenPayload = {
  requestId: number;
  query?: string;
  mode?: AssistantMode;
};

export const YUMI_CHAT_OPEN_EVENT = 'yumi:pet-open-chat';

let nextChatRequestId = 0;

function isYumiReaction(value: unknown): value is YumiReaction {
  return (
    value === 'celebrate'
    || value === 'encourage'
    || value === 'curious'
    || value === 'listen'
    || value === 'pet'
  );
}

function isAssistantMode(value: unknown): value is AssistantMode {
  return value === 'ask' || value === 'coach' || value === 'quiz';
}

function parseReactionEvent(event: Event): YumiReactionPayload | null {
  if (!('detail' in event)) return null;
  const detail: unknown = event.detail;
  if (typeof detail !== 'object' || detail === null) return null;
  if (!('reaction' in detail) || !isYumiReaction(detail.reaction)) return null;

  const rawPhrase: unknown = 'phrase' in detail ? detail.phrase : undefined;
  if (rawPhrase !== undefined && typeof rawPhrase !== 'string') return null;

  return rawPhrase !== undefined
    ? { reaction: detail.reaction, phrase: rawPhrase }
    : { reaction: detail.reaction };
}

function parseChatOpenEvent(event: Event): YumiChatOpenPayload | null {
  if (!('detail' in event)) return null;
  const detail: unknown = event.detail;
  if (typeof detail !== 'object' || detail === null) return null;
  if (!('requestId' in detail) || typeof detail.requestId !== 'number' || !Number.isFinite(detail.requestId)) {
    return null;
  }

  const rawQuery: unknown = 'query' in detail ? detail.query : undefined;
  if (rawQuery !== undefined && typeof rawQuery !== 'string') return null;

  const rawMode: unknown = 'mode' in detail ? detail.mode : undefined;
  if (rawMode !== undefined && !isAssistantMode(rawMode)) return null;

  const payload: YumiChatOpenPayload = { requestId: detail.requestId };
  if (rawQuery !== undefined) payload.query = rawQuery;
  if (rawMode !== undefined) payload.mode = rawMode;
  return payload;
}

export function emitYumiReaction(reaction: YumiReaction, detail?: YumiReactionDetail): void {
  if (typeof window === 'undefined' || typeof CustomEvent === 'undefined') return;
  const payload: YumiReactionPayload = detail?.phrase !== undefined
    ? { reaction, phrase: detail.phrase }
    : { reaction };
  window.dispatchEvent(new CustomEvent<YumiReactionPayload>(YUMI_REACTION_EVENT, { detail: payload }));
}

export function subscribeYumiReaction(
  handler: (payload: YumiReactionPayload) => void,
): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (event: Event) => {
    const payload = parseReactionEvent(event);
    if (payload) handler(payload);
  };
  window.addEventListener(YUMI_REACTION_EVENT, listener);
  return () => {
    window.removeEventListener(YUMI_REACTION_EVENT, listener);
  };
}

export function openYumiChat(detail?: YumiChatOpenDetail): number {
  if (typeof window === 'undefined' || typeof CustomEvent === 'undefined') return 0;
  nextChatRequestId += 1;
  const payload: YumiChatOpenPayload = { requestId: nextChatRequestId };
  if (detail?.query !== undefined) payload.query = detail.query;
  if (detail?.mode !== undefined) payload.mode = detail.mode;
  window.dispatchEvent(new CustomEvent<YumiChatOpenPayload>(YUMI_CHAT_OPEN_EVENT, { detail: payload }));
  return payload.requestId;
}

export function subscribeYumiChatOpen(
  handler: (payload: YumiChatOpenPayload) => void,
): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (event: Event) => {
    const payload = parseChatOpenEvent(event);
    if (payload) handler(payload);
  };
  window.addEventListener(YUMI_CHAT_OPEN_EVENT, listener);
  return () => {
    window.removeEventListener(YUMI_CHAT_OPEN_EVENT, listener);
  };
}
