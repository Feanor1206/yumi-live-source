// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flattenWordPages, type Concept } from '@/features/study/hooks';
import messages from '@/i18n/messages/vi.json';
import { ConceptView } from './concept-view';
import { DictionaryPage } from './dictionary-page';
import { MnemonicEditor } from './mnemonic-editor';
import { WordsPage } from './words-page';

const mocks = vi.hoisted(() => ({
  useCurrentUser: vi.fn(),
  useDictionary: vi.fn(),
  useMyWords: vi.fn(),
  useMnemonics: vi.fn(),
  useSaveMnemonic: vi.fn(),
  useDeleteMnemonic: vi.fn(),
  useSavedWords: vi.fn(),
  useSaveWord: vi.fn(),
  useDeleteSavedWord: vi.fn(),
}));

vi.mock('@/features/auth/hooks', () => ({
  useCurrentUser: () => mocks.useCurrentUser(),
}));

vi.mock('@/features/study/hooks', async () => {
  const actual = await vi.importActual<typeof import('@/features/study/hooks')>('@/features/study/hooks');
  return {
    ...actual,
    useDictionary: (...args: unknown[]) => mocks.useDictionary(...args),
    useMyWords: (...args: unknown[]) => mocks.useMyWords(...args),
  };
});

vi.mock('@/features/study/mnemonic-hooks', () => ({
  useMnemonics: (...args: unknown[]) => mocks.useMnemonics(...args),
  useSaveMnemonic: (...args: unknown[]) => mocks.useSaveMnemonic(...args),
  useDeleteMnemonic: (...args: unknown[]) => mocks.useDeleteMnemonic(...args),
  useSavedWords: (...args: unknown[]) => mocks.useSavedWords(...args),
  useSaveWord: (...args: unknown[]) => mocks.useSaveWord(...args),
  useDeleteSavedWord: (...args: unknown[]) => mocks.useDeleteSavedWord(...args),
}));

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, prefetch: _prefetch, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; prefetch?: boolean }) => {
    void _prefetch;
    return <a href={href} {...rest}>{children}</a>;
  },
}));

vi.mock('@/components/yumi/art', () => ({
  YumiArtHeader: ({ title, children }: { title: string; children?: ReactNode }) => <header><h1>{title}</h1>{children}</header>,
}));

const audioConcept: Concept = {
  concept_id: 'c-audio',
  kind: 'word',
  level: 1,
  expressions: [
    {
      expression_id: 'e-bi',
      lang: 'bi',
      text: 'tankyu tumas',
      is_primary: true,
      accepted_variants: [],
      audio: [{ audio_id: 'a-1', url: '/media/content-audio/tankyu.mp3', duration_ms: 950 }],
    },
    {
      expression_id: 'e-vi',
      lang: 'vi',
      text: 'cảm ơn nhiều',
      is_primary: true,
      accepted_variants: [],
      audio: [],
    },
  ],
};

function renderWithIntl(ui: ReactNode) {
  return render(
    <NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
      {ui}
    </NextIntlClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('Study and saved words', () => {
  it('flattens word pages and indexes concepts by concept_id', () => {
    expect(flattenWordPages(undefined)).toEqual({ items: [], conceptById: new Map() });

    const secondConcept: Concept = { ...audioConcept, concept_id: 'c-2' };
    const result = flattenWordPages([
      { items: [{ concept_id: 'c-audio' }], concepts: [audioConcept] },
      { items: [{ concept_id: 'c-2' }], concepts: [audioConcept, secondConcept] },
    ]);

    expect(result.items.map((item) => item.concept_id)).toEqual(['c-audio', 'c-2']);
    expect(result.conceptById.size).toBe(2);
    expect(result.conceptById.get('c-audio')).toBe(audioConcept);
    expect(result.conceptById.get('c-2')).toBe(secondConcept);
  });

  it('omits hidden word text from audio aria-label and preserves toggle button focus in Study Cover mode', () => {
    renderWithIntl(<ConceptView concept={audioConcept} coverLang="bi" showAskYumi />);

    const audio = document.querySelector('audio');
    expect(audio).not.toBeNull();
    expect(audio).toHaveAttribute('aria-label', messages.player.listen);
    expect(audio?.getAttribute('aria-label')).not.toContain('tankyu tumas');

    const toggleButton = screen.getByRole('button', { name: messages.study.tapToReveal });
    toggleButton.focus();
    expect(toggleButton).toHaveFocus();

    fireEvent.click(toggleButton);

    const hideButton = screen.getByRole('button', { name: messages.study.hideAgain });
    expect(hideButton).toBe(toggleButton);
    expect(hideButton).toHaveFocus();
    expect(hideButton).toHaveAttribute('aria-expanded', 'true');
    expect(audio).toHaveAttribute('aria-label', `${messages.player.listen} tankyu tumas`);

    fireEvent.click(hideButton);

    const revealAgainButton = screen.getByRole('button', { name: messages.study.tapToReveal });
    expect(revealAgainButton).toBe(toggleButton);
    expect(revealAgainButton).toHaveFocus();
    expect(revealAgainButton).toHaveAttribute('aria-expanded', 'false');
    expect(audio).toHaveAttribute('aria-label', messages.player.listen);
  });

  it('associates validation and storage errors with the memory aid editor', () => {
    const saveMock = { mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: false };
    const removeMock = { mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: false };
    mocks.useSaveMnemonic.mockImplementation(() => saveMock);
    mocks.useDeleteMnemonic.mockImplementation(() => removeMock);

    const { rerender } = renderWithIntl(<MnemonicEditor conceptId="c-audio" userId="u-1" />);

    fireEvent.click(screen.getByRole('button', { name: messages.mnemonics.save }));
    const emptyAlert = screen.getByRole('alert');
    expect(emptyAlert).toHaveTextContent(messages.mnemonics.emptyError);
    expect(emptyAlert.id).toBeTruthy();

    const keywordInput = screen.getByRole('textbox', { name: (name) => name.includes(messages.mnemonics.soundAlike) });
    const imageryInput = screen.getByRole('textbox', { name: (name) => name.includes(messages.mnemonics.mentalImage) });
    expect(keywordInput).toHaveAttribute('aria-invalid', 'true');
    expect(keywordInput).toHaveAttribute('aria-describedby', emptyAlert.id);
    expect(imageryInput).toHaveAttribute('aria-invalid', 'true');
    expect(imageryInput).toHaveAttribute('aria-describedby', emptyAlert.id);

    fireEvent.change(keywordInput, { target: { value: 'thank you too much' } });
    expect(keywordInput).not.toHaveAttribute('aria-invalid');
    expect(keywordInput).not.toHaveAttribute('aria-describedby');

    saveMock.isError = true;
    rerender(
      <NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
        <MnemonicEditor conceptId="c-audio" userId="u-1" />
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(messages.mnemonics.saveError);

    saveMock.isError = false;
    removeMock.isError = true;
    rerender(
      <NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
        <MnemonicEditor
          conceptId="c-audio"
          userId="u-1"
          initial={{ userId: 'u-1', conceptId: 'c-audio', keyword: 'thank you', imagery: '', updatedAt: 1 }}
        />
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(messages.mnemonics.saveError);
  });

  it('links dictionary entries to the editor and reports save failures', () => {
    const saveWordMock = { mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: false };
    const deleteSavedWordMock = { mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: false };
    mocks.useCurrentUser.mockReturnValue({ data: { id: 'u-1' } });
    mocks.useDictionary.mockReturnValue({
      data: [audioConcept],
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    mocks.useMnemonics.mockReturnValue({ data: [] });
    mocks.useSavedWords.mockReturnValue({ data: [] });
    mocks.useSaveWord.mockImplementation(() => saveWordMock);
    mocks.useDeleteSavedWord.mockImplementation(() => deleteSavedWordMock);
    mocks.useSaveMnemonic.mockReturnValue({ mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: false });
    mocks.useDeleteMnemonic.mockReturnValue({ mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: false });

    const { rerender } = renderWithIntl(<DictionaryPage initialQuery="tankyu" />);

    const mnemonicToggle = screen.getByRole('button', { name: messages.mnemonics.add });
    expect(mnemonicToggle).toHaveAttribute('aria-expanded', 'false');
    expect(mnemonicToggle).not.toHaveAttribute('aria-controls');

    fireEvent.click(mnemonicToggle);
    expect(mnemonicToggle).toHaveAttribute('aria-expanded', 'true');
    const controlledId = mnemonicToggle.getAttribute('aria-controls');
    expect(controlledId).toBeTruthy();
    expect(document.getElementById(controlledId!)).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: messages.study.saveToRecall }));
    saveWordMock.isError = true;
    rerender(
      <NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
        <DictionaryPage initialQuery="tankyu" />
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(messages.mnemonics.saveError);

    saveWordMock.isError = false;
    deleteSavedWordMock.isError = true;
    rerender(
      <NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
        <DictionaryPage initialQuery="tankyu" />
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(messages.mnemonics.saveError);
  });

  it('binds aria-controls on the WordsPage MnemonicEditor toggle and uses tabular-nums on mastery filters', () => {
    mocks.useCurrentUser.mockReturnValue({ data: { id: 'u-1', active_course_id: 'course-1' } });
    mocks.useMnemonics.mockReturnValue({ data: [] });
    mocks.useSaveMnemonic.mockReturnValue({ mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: false });
    mocks.useDeleteMnemonic.mockReturnValue({ mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: false });
    mocks.useMyWords.mockReturnValue({
      data: {
        pages: [{
          items: [{
            concept_id: 'c-audio',
            last_review: '2026-12-04T00:00:00Z',
            skills: [
              { skill: 'recognize', retrievability: 0.85, stability_days: 9, due: '2026-12-10T00:00:00Z', reps: 4, lapses: 0 },
              { skill: 'produce', retrievability: 0.5, stability_days: 2, due: '2026-12-04T00:00:00Z', reps: 3, lapses: 2 },
            ],
          }],
          concepts: [audioConcept],
          next_cursor: null,
        }],
      },
      isPending: false,
      isError: false,
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
      refetch: vi.fn(),
    });

    renderWithIntl(<WordsPage />);

    expect(screen.getByRole('group', { name: messages.study.filterLabel })).toHaveClass('mono-value');

    const mnemonicToggle = screen.getByRole('button', { name: messages.mnemonics.add });
    expect(mnemonicToggle).toHaveAttribute('aria-expanded', 'false');
    expect(mnemonicToggle).not.toHaveAttribute('aria-controls');

    fireEvent.click(mnemonicToggle);
    expect(mnemonicToggle).toHaveAttribute('aria-expanded', 'true');
    const controlledId = mnemonicToggle.getAttribute('aria-controls');
    expect(controlledId).toBeTruthy();
    expect(document.getElementById(controlledId!)).not.toBeNull();
  });
});
