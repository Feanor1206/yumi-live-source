'use client';

import { QueryClientContext } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import {
  Fragment,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { ClipAudioControls } from '@/components/ui/clip-audio-controls';
import { BookmarkIcon, ChatIcon, CheckIcon } from '@/components/ui/icons';
import { YumiChatLink } from '@/components/yumi/yumi-chat-link';
import { useCurrentUser } from '@/features/auth/hooks';
import type { GradeLang } from '@/features/grading/grade';
import {
  buildGlossIndex,
  segmentGlossableText,
  type GlossEntry,
  type GlossIndex,
} from '@/features/study/gloss-index';
import type { Concept } from '@/features/study/hooks';
import { useSavedWords, useSaveWord } from '@/features/study/mnemonic-hooks';
import { readSavedWords, saveWord } from '@/features/study/mnemonics';
import '@/app/styles/audio-controls.css';

export type GlossableTextProps = {
  text: string;
  concepts?: readonly Concept[];
  lang?: GradeLang;
  className?: string;
  /** Optional pre-built gloss index to share across lists of utterances. */
  index?: GlossIndex;
};

type SaveState = {
  hasError: boolean;
  isSaved: boolean;
  isSaving: boolean;
  onSave: () => void;
};

type PopoverBodyProps = {
  entry: GlossEntry;
  popoverId: string;
  align: 'start' | 'end';
  popoverRef: RefObject<HTMLSpanElement | null>;
  onClose: () => void;
  saveState: SaveState;
};

function GlossPopoverBody({
  entry,
  popoverId,
  align,
  popoverRef,
  onClose,
  saveState,
}: PopoverBodyProps) {
  const gloss = useTranslations('gloss');
  const notebook = useTranslations('mnemonics');
  const locale = useLocale() === 'vi' ? 'vi' : 'en';
  const primaryMeaning = locale === 'en' && entry.en ? entry.en : entry.vi;
  const secondaryMeaning = locale === 'en' && entry.en ? entry.vi : entry.en;

  return (
    <span
      ref={popoverRef}
      id={popoverId}
      role="dialog"
      aria-label={`${gloss('popupLabel')}: ${entry.bi}`}
      className="gloss-popover"
      data-align={align}
    >
      <span className="gloss-popover-head">
        <strong className="gloss-popover-word" lang="bi">{entry.bi}</strong>
        <button
          type="button"
          className="gloss-popover-close"
          aria-label={gloss('close')}
          onClick={onClose}
        >
          ×
        </button>
      </span>

      <span className="gloss-popover-meanings">
        <span className="gloss-popover-primary" lang={locale === 'en' && entry.en ? 'en' : 'vi'}>
          {primaryMeaning}
        </span>
        {secondaryMeaning && secondaryMeaning.toLowerCase() !== primaryMeaning.toLowerCase() && (
          <span className="gloss-popover-secondary" lang={locale === 'en' && entry.en ? 'vi' : 'en'}>
            {secondaryMeaning}
          </span>
        )}
      </span>

      {entry.audioUrl && (
        <span className="gloss-popover-audio">
          <ClipAudioControls url={entry.audioUrl} label={entry.bi} compact />
        </span>
      )}

      <span className="gloss-popover-actions">
        <button
          type="button"
          className="gloss-action-btn"
          data-saved={saveState.isSaved ? 'true' : undefined}
          disabled={saveState.isSaving || saveState.isSaved}
          onClick={saveState.onSave}
        >
          {saveState.isSaved ? <CheckIcon width={15} height={15} /> : <BookmarkIcon width={15} height={15} />}
          <span>{saveState.isSaved ? gloss('savedWord') : gloss('saveWord')}</span>
        </button>

        <YumiChatLink
          href={`/assistant?q=${encodeURIComponent(entry.bi)}`}
          query={entry.bi}
          mode="ask"
          className="gloss-action-btn"
          onClick={onClose}
        >
          <ChatIcon width={15} height={15} />
          <span>{gloss('askYumi')}</span>
        </YumiChatLink>
      </span>
      {saveState.hasError && <span role="alert" className="small">{notebook('saveError')}</span>}
    </span>
  );
}

function GlossPopoverWithQuery(props: Omit<PopoverBodyProps, 'saveState'>) {
  const profile = useCurrentUser();
  const userId = profile.data?.id ?? null;
  const notebookReady = !profile.isPending && !profile.isError;
  const savedQuery = useSavedWords(userId);
  const saveMutation = useSaveWord(userId);
  const [savedFor, setSavedFor] = useState<string | null>(null);
  const ownerKey = JSON.stringify([userId, props.entry.id]);
  const isSaved = notebookReady && (savedFor === ownerKey
    || Boolean(savedQuery.data?.some((item) => item.conceptId === props.entry.id)));
  const isSaving = !notebookReady || savedQuery.isPending || saveMutation.isPending;

  function handleSave() {
    if (isSaved || isSaving) return;
    saveMutation.mutate(
      {
        conceptId: props.entry.id,
        bi: props.entry.bi,
        vi: props.entry.vi,
        ...(props.entry.en ? { glossEn: props.entry.en } : {}),
        ...(props.entry.audioUrl ? { audioUrl: props.entry.audioUrl } : {}),
      },
      { onSuccess: () => setSavedFor(ownerKey) },
    );
  }

  return (
    <GlossPopoverBody
      {...props}
      saveState={{ isSaved, isSaving, hasError: profile.isError || saveMutation.isError, onSave: handleSave }}
    />
  );
}

function GlossPopoverLocal(props: Omit<PopoverBodyProps, 'saveState'>) {
  const [isSaved, setIsSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    let active = true;
    void readSavedWords(null)
      .then((words) => {
        if (active && words.some((item) => item.conceptId === props.entry.id)) {
          setIsSaved(true);
        }
      })
      .catch(() => {
        // IndexedDB may be absent in isolated test runs.
      });
    return () => {
      active = false;
    };
  }, [props.entry.id]);

  function handleSave() {
    if (isSaved || isSaving) return;
    setIsSaving(true);
    setHasError(false);
    void saveWord(null, {
      conceptId: props.entry.id,
      bi: props.entry.bi,
      vi: props.entry.vi,
      ...(props.entry.en ? { glossEn: props.entry.en } : {}),
      ...(props.entry.audioUrl ? { audioUrl: props.entry.audioUrl } : {}),
    })
      .then(() => setIsSaved(true))
      .catch(() => setHasError(true))
      .finally(() => setIsSaving(false));
  }

  return (
    <GlossPopoverBody
      {...props}
      saveState={{ isSaved, isSaving, hasError, onSave: handleSave }}
    />
  );
}

export function GlossableText({
  text,
  concepts,
  lang = 'bi',
  className,
  index,
}: GlossableTextProps) {
  const queryClient = useContext(QueryClientContext);
  const baseId = useId();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [align, setAlign] = useState<'start' | 'end'>('start');

  const activeWrapRef = useRef<HTMLSpanElement>(null);
  const popoverRef = useRef<HTMLSpanElement>(null);
  const activeTriggerRef = useRef<HTMLButtonElement | null>(null);

  const resolvedIndex = useMemo(
    () => index ?? buildGlossIndex({ concepts, lang }),
    [index, concepts, lang],
  );

  const segments = useMemo(
    () => segmentGlossableText(text, resolvedIndex),
    [text, resolvedIndex],
  );

  useEffect(() => {
    if (activeIndex === null) return;

    const handleOutside = (event: MouseEvent | PointerEvent) => {
      const target = event.target;
      if (
        activeWrapRef.current
        && target instanceof Node
        && !activeWrapRef.current.contains(target)
      ) {
        setActiveIndex(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setActiveIndex(null);
        activeTriggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeIndex]);

  function toggleToken(segmentIdx: number, button: HTMLButtonElement) {
    if (activeIndex === segmentIdx) {
      setActiveIndex(null);
      return;
    }
    activeTriggerRef.current = button;
    if (typeof window !== 'undefined') {
      const rect = button.getBoundingClientRect();
      setAlign(rect.left + 320 > window.innerWidth - 16 ? 'end' : 'start');
    }
    setActiveIndex(segmentIdx);
  }

  function closeAndRestoreFocus() {
    setActiveIndex(null);
    activeTriggerRef.current?.focus();
  }

  return (
    <span className={className ? `gloss-text ${className}` : 'gloss-text'} lang={lang}>
      {segments.map((segment, segmentIdx) => {
        if (segment.kind === 'text') {
          return <Fragment key={segmentIdx}>{segment.text}</Fragment>;
        }

        const isOpen = activeIndex === segmentIdx;
        const popoverId = `${baseId}-gloss-${segmentIdx}`;
        const PopoverImpl = queryClient ? GlossPopoverWithQuery : GlossPopoverLocal;

        return (
          <span
            key={segmentIdx}
            ref={isOpen ? activeWrapRef : undefined}
            className="gloss-token-wrap"
          >
            <button
              type="button"
              className="gloss-token"
              aria-expanded={isOpen}
              aria-controls={isOpen ? popoverId : undefined}
              onClick={(event) => toggleToken(segmentIdx, event.currentTarget)}
            >
              {segment.text}
            </button>
            {isOpen && (
              <PopoverImpl
                entry={segment.entry}
                popoverId={popoverId}
                align={align}
                popoverRef={popoverRef}
                onClose={closeAndRestoreFocus}
              />
            )}
          </span>
        );
      })}
    </span>
  );
}
