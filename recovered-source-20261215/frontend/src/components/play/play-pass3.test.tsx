// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getStarterConcepts } from '@/features/content/samples';
import { compoundDeck } from '@/features/play/compound-deck';
import { readRecallBest } from '@/features/play/recall';
import messages from '@/i18n/messages/en.json';
import { ClozeGame } from './cloze-game';
import { RecallSprint } from './recall-sprint';

vi.mock('@/features/auth/hooks', () => ({
  useCurrentUser: () => ({ data: null }),
}));

vi.mock('@/features/learn/hooks', () => ({
  useCourses: () => ({ data: [] }),
}));

vi.mock('@/features/study/hooks', () => ({
  useMyWords: () => ({ data: undefined }),
}));

vi.mock('@/features/study/mnemonic-hooks', () => ({
  useMnemonics: () => ({ data: [] }),
  useSavedWords: () => ({ data: [] }),
}));

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, className }: { href: string; children: ReactNode; className?: string; prefetch?: boolean }) => (
    <a href={href} className={className}>{children}</a>
  ),
}));

vi.mock('@/components/yumi/art', () => ({
  YumiArtHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
  YumiProp: () => null,
}));

const starterAnswers = new Map<string, string>();
for (const concept of getStarterConcepts()) {
  const viExpr = concept.expressions.find((expr) => expr.lang === 'vi' && expr.is_primary)
    ?? concept.expressions.find((expr) => expr.lang === 'vi');
  const biExpr = concept.expressions.find((expr) => expr.lang === 'bi' && expr.is_primary)
    ?? concept.expressions.find((expr) => expr.lang === 'bi');
  if (viExpr && biExpr) starterAnswers.set(viExpr.text, biExpr.text);
}
for (const compound of compoundDeck) {
  starterAnswers.set(compound.meaning.vi, compound.word);
  starterAnswers.set(compound.meaning.en, compound.word);
}

function renderWithIntl(ui: ReactNode) {
  return render(
    <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
      {ui}
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.clearAllMocks();
});

describe('Recall and fill-in-the-blank exercises', () => {
  it('flags a confident miss and accepts the Alt+1 shortcut', () => {
    renderWithIntl(<RecallSprint initialSource="starter" />);

    fireEvent.click(screen.getByRole('button', { name: messages.recall.start }));
    const input = screen.getByRole('textbox');
    expect(input).toBeInTheDocument();
    expect(input).toHaveFocus();

    fireEvent.keyDown(window, { key: '1', altKey: true });
    expect(screen.getByRole('radio', { name: /Sure/ })).toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: 'Hint (1/3)' }));
    const skeletonHeading = screen.getByText(messages.recall.hintSkeleton);
    expect(skeletonHeading).toBeInTheDocument();
    expect(skeletonHeading.closest('[aria-live="polite"]')).not.toBeNull();

    fireEvent.change(input, { target: { value: 'zzzzz-wrong' } });
    fireEvent.click(screen.getByRole('button', { name: messages.recall.check }));

    expect(screen.getByText(messages.recall.hypercorrectionTitle)).toBeInTheDocument();
    expect(screen.getByText(messages.recall.requeueNote)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: messages.recall.next })).toHaveFocus();
  });

  it('announces hints without losing keyboard focus', () => {
    const { container } = renderWithIntl(<RecallSprint initialSource="starter" />);

    fireEvent.click(screen.getByRole('button', { name: messages.recall.start }));
    const liveRegion = container.querySelector('[aria-live="polite"]');
    expect(liveRegion).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Hint (1/3)' }));
    expect(liveRegion?.querySelector('.recall-hint-box')).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Hint (2/3)' }));
    expect(liveRegion?.querySelector('.recall-hint-box')).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Hint (3/3)' }));
    expect(screen.queryByRole('button', { name: /Hint/ })).toBeNull();
    const choices = screen.getAllByRole('button').filter((button) => button.classList.contains('choice'));
    expect(choices.length).toBeGreaterThanOrEqual(2);
    expect(choices[0].closest('[aria-live="polite"]')).toBe(liveRegion);
    expect(choices[0]).toHaveFocus();

    fireEvent.click(choices[0]);
    const nextButton = screen.getByRole('button', { name: messages.recall.next });
    expect(nextButton).toHaveFocus();

    fireEvent.click(nextButton);
    expect(screen.getByRole('textbox')).toHaveFocus();
  });

  it('does not overwrite full-sprint personal best when completing a filtered breakthrough mini-retest', () => {
    const { container } = renderWithIntl(<RecallSprint initialSource="starter" />);

    fireEvent.click(screen.getByRole('button', { name: messages.recall.start }));

    fireEvent.keyDown(window, { key: '1', altKey: true });
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'zzzzz-wrong' } });
    fireEvent.click(screen.getByRole('button', { name: messages.recall.check }));
    fireEvent.click(screen.getByRole('button', { name: messages.recall.next }));

    for (let step = 0; step < 20; step += 1) {
      if (screen.queryByRole('heading', { name: messages.recall.reportTitle })) break;
      const prompt = container.querySelector('.recall-prompt-text')?.textContent?.trim() ?? '';
      const answer = starterAnswers.get(prompt);
      expect(answer).toBeDefined();
      fireEvent.change(screen.getByRole('textbox'), { target: { value: answer! } });
      fireEvent.click(screen.getByRole('button', { name: messages.recall.check }));
      const advance = screen.queryByRole('button', { name: messages.recall.seeReport })
        ?? screen.getByRole('button', { name: messages.recall.next });
      fireEvent.click(advance);
    }

    expect(screen.getByRole('heading', { name: messages.recall.reportTitle })).toBeInTheDocument();
    expect(screen.getByText(messages.recall.newBest)).toBeInTheDocument();
    const fullSprintBest = readRecallBest('guest', 'starter', 'productive');
    expect(fullSprintBest).not.toBeNull();
    expect(fullSprintBest?.completedRounds).toBe(1);
    expect(fullSprintBest?.bestAccuracy).toBeLessThan(1);

    fireEvent.click(screen.getByRole('button', { name: messages.recall.retestBreakthroughs }));
    const retestPrompt = container.querySelector('.recall-prompt-text')?.textContent?.trim() ?? '';
    const retestAnswer = starterAnswers.get(retestPrompt);
    expect(retestAnswer).toBeDefined();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: retestAnswer! } });
    fireEvent.click(screen.getByRole('button', { name: messages.recall.check }));
    fireEvent.click(screen.getByRole('button', { name: messages.recall.seeReport }));

    expect(screen.getByRole('heading', { name: messages.recall.reportTitle })).toBeInTheDocument();
    expect(screen.queryByText(messages.recall.newBest)).toBeNull();
    expect(readRecallBest('guest', 'starter', 'productive')).toEqual(fullSprintBest);
  });

  it('credits the sentence source and focuses Next after feedback', () => {
    renderWithIntl(<ClozeGame />);

    fireEvent.click(screen.getByRole('button', { name: messages.cloze.start }));
    expect(screen.getByText('____')).toBeInTheDocument();

    const choiceButtons = screen.getAllByRole('button').filter((button) => button.classList.contains('choice'));
    expect(choiceButtons.length).toBeGreaterThanOrEqual(2);

    fireEvent.click(choiceButtons[0]);
    expect(screen.getByText(/Complete sentence/)).toBeInTheDocument();
    expect(screen.getByText(/Source:/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: messages.cloze.next })).toHaveFocus();
  });

  it('focuses the Next button on feedback and focuses the text input on the next Cloze type-mode card', () => {
    renderWithIntl(<ClozeGame />);

    fireEvent.click(screen.getByRole('button', { name: messages.cloze.modeType }));
    fireEvent.click(screen.getByRole('button', { name: messages.cloze.start }));

    const firstInput = screen.getByRole('textbox');
    expect(firstInput).toHaveFocus();

    fireEvent.change(firstInput, { target: { value: 'halo' } });
    fireEvent.click(screen.getByRole('button', { name: messages.cloze.check }));

    const nextButton = screen.getByRole('button', { name: messages.cloze.next });
    expect(nextButton).toHaveFocus();

    fireEvent.click(nextButton);
    const secondInput = screen.getByRole('textbox');
    expect(secondInput).toHaveFocus();
  });
});
