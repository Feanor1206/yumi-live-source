'use client';

import { useEffect, useRef } from 'react';

const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const CONTENT_EDITABLE_SELECTOR =
  '[contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]';

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  if (!('nodeType' in target) || target.nodeType !== 1) return false;

  const element = target as HTMLElement;
  if (EDITABLE_TAGS.has(element.tagName.toUpperCase())) return true;
  if (element.isContentEditable) return true;

  const editableAttr = element.getAttribute?.('contenteditable');
  if (editableAttr !== null && editableAttr !== undefined) {
    const normalized = editableAttr.toLowerCase();
    if (normalized === '' || normalized === 'true' || normalized === 'plaintext-only') {
      return true;
    }
  }

  if (typeof element.closest === 'function' && element.closest(CONTENT_EDITABLE_SELECTOR)) {
    return true;
  }

  return false;
}

export function focusShortcutSearch(root: Document | null = typeof document !== 'undefined' ? document : null): boolean {
  if (!root) return false;
  const target =
    root.querySelector<HTMLElement>('[data-shortcut-search]')
    ?? root.querySelector<HTMLElement>('input[type="search"]');
  if (!target || typeof target.focus !== 'function') return false;
  target.focus();
  return true;
}

export type ShortcutBinding = {
  key: string;
  shift?: boolean;
  alt?: boolean;
  allowInEditable?: boolean;
  handler: (event: KeyboardEvent) => boolean | void;
};

function matchesBinding(event: KeyboardEvent, binding: ShortcutBinding): boolean {
  const wantsAlt = Boolean(binding.alt);
  if (event.altKey !== wantsAlt) return false;

  if (binding.key === '?') {
    return event.key === '?' || (event.key === '/' && event.shiftKey);
  }

  if (binding.shift !== undefined && event.shiftKey !== binding.shift) {
    return false;
  }
  if (binding.shift === undefined && event.shiftKey && binding.key.length === 1) {
    return false;
  }

  return event.key.toLowerCase() === binding.key.toLowerCase();
}

export function useShortcuts(
  bindings: readonly ShortcutBinding[],
  options?: { enabled?: boolean },
): void {
  const enabled = options?.enabled ?? true;
  const bindingsRef = useRef<readonly ShortcutBinding[]>(bindings);

  useEffect(() => {
    bindingsRef.current = bindings;
  }, [bindings]);

  useEffect(() => {
    if (!enabled) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.isComposing || event.metaKey || event.ctrlKey) {
        return;
      }

      const editable = isEditableTarget(event.target);
      for (const binding of bindingsRef.current) {
        if (editable && !binding.allowInEditable) continue;
        if (!matchesBinding(event, binding)) continue;

        const handled = binding.handler(event);
        if (handled !== false) {
          event.preventDefault();
        }
        return;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);
}

export type GlobalShortcutsOptions = {
  onToggleHelp: () => void;
  onOpenYumi?: () => void;
  onFocusSearch?: () => boolean | void;
  enabled?: boolean;
};

export function useGlobalShortcuts({
  onToggleHelp,
  onOpenYumi,
  onFocusSearch,
  enabled = true,
}: GlobalShortcutsOptions): void {
  const bindings: ShortcutBinding[] = [
    {
      key: '?',
      handler: () => {
        onToggleHelp();
      },
    },
    {
      key: 'y',
      shift: false,
      handler: () => {
        if (!onOpenYumi) return false;
        onOpenYumi();
        return true;
      },
    },
    {
      key: '/',
      shift: false,
      handler: () => {
        if (onFocusSearch) return onFocusSearch();
        return focusShortcutSearch();
      },
    },
  ];

  useShortcuts(bindings, { enabled });
}
