// @vitest-environment jsdom

import { createElement, type ComponentProps, type FunctionComponent } from 'react';
import { cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KeyboardShortcutsModal } from '@/components/ui/keyboard-shortcuts-modal';
import messages from '@/i18n/messages/en.json';
import {
  focusShortcutSearch,
  isEditableTarget,
  useGlobalShortcuts,
  useShortcuts,
} from './use-shortcuts';

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('isEditableTarget', () => {
  it('detects inputs, textareas, selects, and contenteditable elements (including children)', () => {
    const input = document.createElement('input');
    const textarea = document.createElement('textarea');
    const select = document.createElement('select');
    const editable = document.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    const nested = document.createElement('span');
    editable.appendChild(nested);
    document.body.appendChild(editable);

    const editableEmpty = document.createElement('div');
    editableEmpty.setAttribute('contenteditable', '');

    expect(isEditableTarget(input)).toBe(true);
    expect(isEditableTarget(textarea)).toBe(true);
    expect(isEditableTarget(select)).toBe(true);
    expect(isEditableTarget(editable)).toBe(true);
    expect(isEditableTarget(nested)).toBe(true);
    expect(isEditableTarget(editableEmpty)).toBe(true);
  });

  it('returns false for non-editable targets and null', () => {
    const div = document.createElement('div');
    const button = document.createElement('button');
    const nonEditable = document.createElement('div');
    nonEditable.setAttribute('contenteditable', 'false');

    expect(isEditableTarget(null)).toBe(false);
    expect(isEditableTarget(window)).toBe(false);
    expect(isEditableTarget(div)).toBe(false);
    expect(isEditableTarget(button)).toBe(false);
    expect(isEditableTarget(nonEditable)).toBe(false);
  });
});

describe('useGlobalShortcuts', () => {
  it('handles ?, Shift+/, y, and / outside editable fields', () => {
    const onToggleHelp = vi.fn();
    const onOpenYumi = vi.fn();

    const searchInput = document.createElement('input');
    searchInput.setAttribute('data-shortcut-search', 'true');
    document.body.appendChild(searchInput);

    renderHook(() => useGlobalShortcuts({ onToggleHelp, onOpenYumi }));

    fireEvent.keyDown(window, { key: '?' });
    expect(onToggleHelp).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: '/', shiftKey: true });
    expect(onToggleHelp).toHaveBeenCalledTimes(2);

    fireEvent.keyDown(window, { key: 'y' });
    expect(onOpenYumi).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: '/' });
    expect(document.activeElement).toBe(searchInput);
  });

  it('uses the search input as a fallback and leaves slash alone when none exists', () => {
    expect(focusShortcutSearch()).toBe(false);

    const onToggleHelp = vi.fn();
    renderHook(() => useGlobalShortcuts({ onToggleHelp }));

    const noTargetEvent = new KeyboardEvent('keydown', { key: '/', cancelable: true });
    window.dispatchEvent(noTargetEvent);
    expect(noTargetEvent.defaultPrevented).toBe(false);

    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    document.body.appendChild(searchInput);

    const withTargetEvent = new KeyboardEvent('keydown', { key: '/', cancelable: true });
    window.dispatchEvent(withTargetEvent);
    expect(withTargetEvent.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(searchInput);
  });

  it('ignores shortcuts while typing, composing or holding down a key', () => {
    const onToggleHelp = vi.fn();
    const onOpenYumi = vi.fn();
    const onFocusSearch = vi.fn();

    renderHook(() => useGlobalShortcuts({ onToggleHelp, onOpenYumi, onFocusSearch }));

    const input = document.createElement('input');
    const textarea = document.createElement('textarea');
    const select = document.createElement('select');
    document.body.append(input, textarea, select);

    fireEvent.keyDown(input, { key: '?' });
    fireEvent.keyDown(input, { key: 'y' });
    fireEvent.keyDown(textarea, { key: '/' });
    fireEvent.keyDown(select, { key: 'y' });

    fireEvent.keyDown(window, { key: 'y', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'y', metaKey: true });
    fireEvent.keyDown(window, { key: 'y', altKey: true });
    fireEvent.keyDown(window, { key: 'y', shiftKey: true });
    fireEvent.keyDown(window, { key: '?', repeat: true });
    fireEvent.keyDown(window, { key: 'y', isComposing: true });

    expect(onToggleHelp).not.toHaveBeenCalled();
    expect(onOpenYumi).not.toHaveBeenCalled();
    expect(onFocusSearch).not.toHaveBeenCalled();
  });

  it('supports allowInEditable bindings with Alt modifier inside inputs', () => {
    const onSlowAudio = vi.fn();
    renderHook(() => useShortcuts([
      { key: 's', alt: true, allowInEditable: true, handler: onSlowAudio },
    ]));

    const input = document.createElement('input');
    document.body.appendChild(input);

    fireEvent.keyDown(input, { key: 's' });
    expect(onSlowAudio).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { key: 's', altKey: true });
    expect(onSlowAudio).toHaveBeenCalledTimes(1);
  });
});

describe('KeyboardShortcutsModal', () => {
  it('renders both global and drill shortcut groups, closes on Escape/backdrop, and restores focus', () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'Open';
    document.body.appendChild(trigger);
    trigger.focus();
    expect(trigger).toHaveFocus();

    const onClose = vi.fn();
    const IntlProvider = NextIntlClientProvider as FunctionComponent<
      Omit<ComponentProps<typeof NextIntlClientProvider>, 'children'>
    >;
    const { container, unmount } = render(
      createElement(
        IntlProvider,
        { messages, locale: 'en', timeZone: 'UTC' },
        createElement(KeyboardShortcutsModal, { onClose }),
      ),
    );

    const dialog = screen.getByRole('dialog', { name: messages.shortcuts.title });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText(messages.shortcuts.groupGlobal)).toBeInTheDocument();
    expect(screen.getByText(messages.shortcuts.groupDrills)).toBeInTheDocument();
    expect(screen.getByText(messages.shortcuts.openHelp)).toBeInTheDocument();
    expect(screen.getByText(messages.shortcuts.playSlow)).toBeInTheDocument();

    const closeBtn = screen.getByRole('button', { name: messages.shortcuts.close });
    expect(closeBtn).toHaveFocus();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    const backdrop = container.querySelector('.yumi-shortcuts-backdrop');
    expect(backdrop).not.toBeNull();
    fireEvent.click(backdrop!);
    expect(onClose).toHaveBeenCalledTimes(2);

    unmount();
    expect(trigger).toHaveFocus();
  });
});
