// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CoachPlan } from '@/features/assistant/coach';
import type { UseYumiCoachResult } from '@/features/assistant/hooks';
import type { AssistantReply } from '@/features/assistant/types';
import type { Concept } from '@/features/study/hooks';
import type { WordStrength } from '@/features/study/mastery';
import messages from '@/i18n/messages/vi.json';
import { AssistantPage } from './assistant-page';
import { AssistantWorkspace } from './assistant-workspace';
import { CoachPanel } from './coach-panel';
import { SocraticQuizPanel } from './socratic-quiz-panel';
import { SocraticSummaryView } from './socratic-views';

const askYumi = vi.fn();
const emitYumiReaction = vi.fn();

const guestPlan: CoachPlan = {
  audience: 'guest',
  pose: 'wave',
  metrics: {
    dueNow: 0,
    dueToday: 0,
    learned: 0,
    mature: 0,
    retention7d: null,
    xpToday: 0,
    dailyGoalXp: 20,
    dailyGoalMet: false,
    streakCurrent: 0,
    dominantMistakeCategory: null,
    dominantMistakeCount: 0,
    meanRecognize: null,
    meanProduce: null,
    meanListen: null,
    asymmetryGapPp: null,
    leechCount: 0,
  },
  recommendations: [
    {
      id: 'guest-starter',
      priority: 1,
      kind: 'guest_starter',
      primaryAction: { id: 'quiz', href: '/assistant?mode=quiz', actionKind: 'quiz' },
      secondaryAction: { id: 'compounds', href: '/play/compounds', actionKind: 'compounds' },
    },
  ],
  weakWords: [],
};

const defaultCoachState: UseYumiCoachResult = {
  plan: guestPlan,
  isLoading: false,
  isSignedIn: false,
  userId: null,
  courseId: null,
  direction: { learnerLang: 'vi', targetLang: 'bi' },
  weakestWords: [],
  concepts: [],
};

let coachState: UseYumiCoachResult = defaultCoachState;

vi.mock('@/features/assistant/actions', () => ({
  askYumi: (...args: unknown[]) => askYumi(...args),
}));

vi.mock('@/features/assistant/hooks', () => ({
  useYumiCoach: () => coachState,
}));

vi.mock('@/features/yumi/pet-events', () => ({
  emitYumiReaction: (...args: unknown[]) => emitYumiReaction(...args),
}));

vi.mock('@/i18n/navigation', () => ({
  Link: ({
    href,
    children,
    className,
    onClick,
  }: {
    href: string;
    children: ReactNode;
    className?: string;
    prefetch?: boolean;
    onClick?: () => void;
  }) => (
    <a
      href={href}
      className={className}
      onClick={(event) => {
        event.preventDefault();
        onClick?.();
      }}
    >
      {children}
    </a>
  ),
}));

vi.mock('@/components/yumi/art', () => ({
  YumiArtHeader: ({ title, poseOverride, beat }: { title: string; poseOverride?: string; beat?: number }) => (
    <header data-pose={poseOverride ?? 'default'} data-beat={beat === undefined ? '' : String(beat)}>
      <h1>{title}</h1>
    </header>
  ),
}));

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

beforeEach(() => {
  coachState = defaultCoachState;
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('Assistant tabs', () => {
  it('fills the example and waits for composition to finish before Ctrl+Enter submits', async () => {
    askYumi.mockResolvedValueOnce({
      status: 'guide',
      mode: 'keyword',
      answer: 'Mở trang Ôn tập để luyện từ đến hạn.',
      sources: [{ id: 'review', title: 'Ôn từ đến hạn', href: '/review' }],
    });

    render(
      <NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
        <AssistantPage locale="vi" />
      </NextIntlClientProvider>,
    );

    const textarea = screen.getByRole('textbox', { name: 'Câu hỏi' });
    expect(textarea).toHaveAttribute('placeholder', messages.pet.chatPlaceholder);

    const tray = screen.getByRole('group', { name: messages.assistant.examples });
    expect(within(tray).getByText(messages.assistant.examples)).toBeInTheDocument();

    fireEvent.click(within(tray).getByRole('button', { name: messages.assistant.exampleReview }));
    expect(textarea).toHaveValue(messages.assistant.exampleReview);
    expect(textarea).toHaveFocus();

    // Ctrl+Enter during Vietnamese text composition should finish the character first.
    fireEvent(textarea, new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, isComposing: true, bubbles: true }));
    expect(askYumi).not.toHaveBeenCalled();

    fireEvent.keyDown(textarea, { key: 'Enter', ctrlKey: true });

    await waitFor(() => {
      expect(askYumi).toHaveBeenCalledWith(messages.assistant.exampleReview, 'vi');
    });
    const sourceLink = await screen.findByRole('link', { name: 'Ôn từ đến hạn' });
    expect(sourceLink).toHaveAttribute('href', '/review');
    expect(sourceLink).toHaveClass('assistant-source-chip');
    expect(screen.getByRole('banner')).toHaveAttribute('data-beat', '1');
  });

  it('opens a compound from a link and lets the learner start a quiz', async () => {
    askYumi.mockResolvedValueOnce({
      status: 'compound',
      mode: 'keyword',
      match: {
        word: 'solwota',
        meaning: 'Biển',
        meaningVi: 'Biển',
        meaningEn: 'Ocean / Sea',
        parts: [
          { word: 'sol', meaning: 'muối' },
          { word: 'wota', meaning: 'nước' },
        ],
        explanation: 'Nước mặn là biển.',
        source: '23-6',
        sourceUrl: 'https://apics-online.info/sentences/23-6',
      },
      sources: [
        { id: 'compounds', title: 'Đoán nghĩa từ ghép Bislama', href: '/play/compounds' },
        { id: 'apics-23-6', title: 'APiCS 23-6', href: 'https://apics-online.info/sentences/23-6', external: true },
      ],
    });

    render(
      <NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
        <AssistantPage locale="vi" initialQuery="solwota" />
      </NextIntlClientProvider>,
    );

    const textarea = screen.getByRole('textbox', { name: messages.assistant.question });
    expect(textarea).toHaveValue('');

    await waitFor(() => {
      expect(screen.getByText('sol', { exact: true })).toBeInTheDocument();
      expect(screen.getByText('wota', { exact: true })).toBeInTheDocument();
    });
    expect(textarea).toHaveValue('');
    expect(screen.getByRole('banner')).toHaveAttribute('data-beat', '1');

    fireEvent.click(screen.getByRole('button', { name: messages.assistant.quizThisWord }));

    const quizTab = await screen.findByRole('tab', { name: messages.assistant.tabQuiz });
    expect(quizTab).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('heading', { name: messages.assistant.quizTitle })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Xin gợi ý (1/4)' }));
    const hint1 = await screen.findByText(messages.assistant.quizHintLevel1);
    expect(hint1.closest('[aria-live="polite"]')).not.toBeNull();
    expect(screen.getByText('muối + nước')).toBeInTheDocument();
    expect(screen.getByRole('banner')).toHaveAttribute('data-beat', '1');

    fireEvent.click(screen.getByRole('button', { name: 'Xin gợi ý (2/4)' }));
    expect(await screen.findByText(messages.assistant.quizHintLevel2)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Xin gợi ý (3/4)' }));
    expect(await screen.findByText(messages.assistant.quizHintLevel3)).toBeInTheDocument();
    expect(screen.getByRole('banner')).toHaveAttribute('data-beat', '1');

    // The last hint reveals the answer and counts as a completed turn.
    fireEvent.click(screen.getByRole('button', { name: 'Xin gợi ý (4/4)' }));
    expect(await screen.findByText(messages.assistant.quizHintLevel4)).toBeInTheDocument();
    expect(screen.getByText('solwota', { exact: true })).toBeInTheDocument();
    expect(screen.getByRole('banner')).toHaveAttribute('data-beat', '2');

    const nextButton = screen.getByRole('button', { name: messages.assistant.quizNext });
    expect(nextButton).toHaveFocus();

    fireEvent.click(nextButton);
    const nextAnswerInput = screen.getByRole('textbox', { name: new RegExp(messages.assistant.quizAnswerLabel) });
    expect(nextAnswerInput).toHaveFocus();
  });

  it('waits for the signed-in study plan before answering a coach query', async () => {
    const onQuerySubmitted = vi.fn();
    const signedInPlan: CoachPlan = {
      ...guestPlan,
      audience: 'signed_in',
      pose: 'curious',
      recommendations: [
        {
          id: 'due-rescue',
          priority: 1,
          kind: 'due_rescue',
          dueNow: 4,
          primaryAction: { id: 'review', href: '/review', actionKind: 'review' },
        },
      ],
    };

    coachState = {
      ...defaultCoachState,
      plan: guestPlan,
      isLoading: true,
      isSignedIn: false,
    };

    const { rerender } = render(
      <NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
        <AssistantWorkspace
          locale="vi"
          initialQuery="What should I study today?"
          onQuerySubmitted={onQuerySubmitted}
        />
      </NextIntlClientProvider>,
    );

    // Wait for the coach response before showing guest suggestions.
    expect(screen.queryByText(messages.assistant.coachGuestTitle)).toBeNull();
    expect(screen.queryByText(messages.assistant.coachTitle)).toBeNull();
    expect(askYumi).not.toHaveBeenCalled();
    expect(onQuerySubmitted).not.toHaveBeenCalled();

    coachState = {
      ...defaultCoachState,
      plan: signedInPlan,
      isLoading: false,
      isSignedIn: true,
      userId: 'u-1',
      courseId: 'c-1',
    };

    rerender(
      <NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
        <AssistantWorkspace
          locale="vi"
          initialQuery="What should I study today?"
          onQuerySubmitted={onQuerySubmitted}
        />
      </NextIntlClientProvider>,
    );

    expect(await screen.findByText(messages.assistant.coachTitle)).toBeInTheDocument();
    expect(screen.queryByText(messages.assistant.coachGuestTitle)).toBeNull();
    expect(onQuerySubmitted).toHaveBeenCalledWith('What should I study today?');
    expect(askYumi).not.toHaveBeenCalled();
  });

  it('switches to Study Coach tab and displays guest starter plan', async () => {
    render(
      <NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
        <AssistantPage locale="vi" />
      </NextIntlClientProvider>,
    );

    const coachTab = screen.getByRole('tab', { name: messages.assistant.tabCoach });
    fireEvent.click(coachTab);
    expect(coachTab).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('heading', { name: messages.assistant.coachGuestTitle })).toBeInTheDocument();
  });

  it('uses distinct primary/secondary labels on mistake_pattern recommendations and tints weak words amber', () => {
    const onStartQuiz = vi.fn();
    const signedInPlan: CoachPlan = {
      ...guestPlan,
      audience: 'signed_in',
      pose: 'curious',
      recommendations: [
        {
          id: 'mistake-word-choice',
          priority: 1,
          kind: 'mistake_pattern',
          mistakeCategory: 'wordChoice',
          mistakeStrategy: 'coachStrategyWordChoice',
          mistakeCount: 3,
          primaryAction: { id: 'quiz', href: '/assistant?mode=quiz', actionKind: 'quiz' },
          secondaryAction: { id: 'mistakes', href: '/review/mistakes', actionKind: 'mistakes' },
        },
      ],
      weakWords: [
        {
          conceptId: 'c-weak',
          bi: 'lukim yu',
          vi: 'hẹn gặp lại',
          minRetrievability: 0.48,
          recognizeRetrievability: 0.72,
          produceRetrievability: 0.48,
          hasProductiveGap: true,
          isLeech: true,
        },
      ],
    };

    render(
      <NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
        <CoachPanel plan={signedInPlan} isLoading={false} isSignedIn onStartQuiz={onStartQuiz} />
      </NextIntlClientProvider>,
    );

    const card = within(screen.getByRole('article'));
    const quizBtn = card.getByRole('button', { name: messages.assistant.coachStartQuiz });
    const mistakesLink = card.getByRole('link', { name: messages.assistant.coachPriorityMistakeCta });
    expect(quizBtn).toBeInTheDocument();
    expect(mistakesLink).toHaveAttribute('href', '/review/mistakes');
    expect(card.getAllByText(messages.assistant.coachPriorityMistakeCta)).toHaveLength(1);

    const weakBadge = screen.getByText('48%');
    expect(weakBadge).toHaveClass('chip-weak');
    expect(weakBadge).toHaveAttribute('data-strength', 'weak');

    fireEvent.click(quizBtn);
    expect(onStartQuiz).toHaveBeenCalledWith('weak');
  });
});

describe('AssistantWorkspace compact chat mode', () => {
  it('submits on a tap or Enter and starts a new line on Shift+Enter', async () => {
    const onBeat = vi.fn();
    const onNavigate = vi.fn();
    const onQuerySubmitted = vi.fn();

    askYumi
      .mockResolvedValueOnce({
        status: 'guide',
        mode: 'keyword',
        answer: 'Halo nghĩa là xin chào.',
        sources: [{ id: 'dict', title: 'Từ điển Bislama', href: '/dictionary' }],
      })
      .mockResolvedValueOnce({
        status: 'guide',
        mode: 'keyword',
        answer: 'Tankyu nghĩa là cảm ơn.',
        sources: [],
      });

    const { container } = render(
      <NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
        <AssistantWorkspace
          locale="vi"
          compact
          onBeat={onBeat}
          onNavigate={onNavigate}
          onQuerySubmitted={onQuerySubmitted}
        />
      </NextIntlClientProvider>,
    );

    expect(container.querySelector('.assistant-ask-compact')).toBeInTheDocument();
    expect(container.querySelector('.assistant-chat-scroll')).toBeInTheDocument();
    expect(container.querySelector('.assistant-composer')).toBeInTheDocument();
    expect(screen.getByText(messages.pet.chatWelcome)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: messages.assistant.exampleWord }));

    await waitFor(() => {
      expect(askYumi).toHaveBeenCalledWith(messages.assistant.exampleWord, 'vi');
    });
    expect(await screen.findByText('Halo nghĩa là xin chào.')).toBeInTheDocument();
    expect(onBeat).toHaveBeenCalledTimes(1);
    expect(onQuerySubmitted).toHaveBeenLastCalledWith(messages.assistant.exampleWord);

    const sourceLink = screen.getByRole('link', { name: 'Từ điển Bislama' });
    fireEvent.click(sourceLink);
    expect(onNavigate).toHaveBeenCalledTimes(1);

    const composer = screen.getByRole('textbox', { name: messages.assistant.question });
    expect(composer).toHaveAttribute('placeholder', messages.pet.chatPlaceholder);
    fireEvent.change(composer, { target: { value: 'Tankyu nghĩa là gì?' } });
    fireEvent.keyDown(composer, { key: 'Enter', shiftKey: true });
    expect(askYumi).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(composer, { key: 'Enter' });
    await waitFor(() => {
      expect(askYumi).toHaveBeenCalledWith('Tankyu nghĩa là gì?', 'vi');
    });
    expect(await screen.findByText('Tankyu nghĩa là cảm ơn.')).toBeInTheDocument();
    expect(onBeat).toHaveBeenCalledTimes(2);
    expect(onQuerySubmitted).toHaveBeenLastCalledWith('Tankyu nghĩa là gì?');
  });

  it('ignores answers that arrive after a new request or unmount', async () => {
    const first = createDeferred<AssistantReply>();
    const second = createDeferred<AssistantReply>();
    const onBeat = vi.fn();
    const onQuerySubmitted = vi.fn();

    askYumi
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);

    const { rerender, unmount } = render(
      <NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
        <AssistantWorkspace
          locale="vi"
          compact
          initialQuery="halo"
          initialMode="ask"
          requestKey={1}
          onBeat={onBeat}
          onQuerySubmitted={onQuerySubmitted}
        />
      </NextIntlClientProvider>,
    );

    await waitFor(() => {
      expect(askYumi).toHaveBeenCalledWith('halo', 'vi');
    });
    expect(onQuerySubmitted).toHaveBeenLastCalledWith('halo');

    // Send a second query before the first one returns.
    rerender(
      <NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
        <AssistantWorkspace
          locale="vi"
          compact
          initialQuery="solwota"
          initialMode="ask"
          requestKey={2}
          onBeat={onBeat}
          onQuerySubmitted={onQuerySubmitted}
        />
      </NextIntlClientProvider>,
    );

    await waitFor(() => {
      expect(askYumi).toHaveBeenCalledWith('solwota', 'vi');
    });
    expect(onQuerySubmitted).toHaveBeenLastCalledWith('solwota');

    await act(async () => {
      second.resolve({
        status: 'guide',
        mode: 'keyword',
        answer: 'Solwota nghĩa là biển.',
        sources: [],
      });
    });

    expect(await screen.findByText('Solwota nghĩa là biển.')).toBeInTheDocument();
    expect(onBeat).toHaveBeenCalledTimes(1);

    await act(async () => {
      first.resolve({
        status: 'guide',
        mode: 'keyword',
        answer: 'Halo phản hồi trễ.',
        sources: [],
      });
    });

    expect(screen.queryByText('Halo phản hồi trễ.')).toBeNull();
    expect(onBeat).toHaveBeenCalledTimes(1);

    // A request that finishes after unmount should leave onBeat alone.
    const third = createDeferred<AssistantReply>();
    askYumi.mockReturnValueOnce(third.promise);

    const composer = screen.getByRole('textbox', { name: messages.assistant.question });
    fireEvent.change(composer, { target: { value: 'tata' } });
    fireEvent.keyDown(composer, { key: 'Enter' });

    await waitFor(() => {
      expect(askYumi).toHaveBeenCalledWith('tata', 'vi');
    });

    unmount();

    await act(async () => {
      third.resolve({
        status: 'guide',
        mode: 'keyword',
        answer: 'Tata sau khi đóng.',
        sources: [],
      });
    });

    expect(onBeat).toHaveBeenCalledTimes(1);
  });

  it('keeps the conversation when switching between Ask, Coach and Quiz', async () => {
    const onPoseChange = vi.fn();
    const onNavigate = vi.fn();

    askYumi.mockResolvedValueOnce({
      status: 'guide',
      mode: 'keyword',
      answer: 'Mở trang Ôn tập để luyện từ đến hạn.',
      sources: [{ id: 'review', title: 'Ôn từ đến hạn', href: '/review' }],
    });

    render(
      <NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
        <AssistantWorkspace locale="vi" compact onPoseChange={onPoseChange} onNavigate={onNavigate} />
      </NextIntlClientProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: messages.assistant.exampleReview }));
    expect(await screen.findByText('Mở trang Ôn tập để luyện từ đến hạn.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: messages.assistant.tabCoach }));
    expect(await screen.findByRole('heading', { name: messages.assistant.coachGuestTitle })).toBeInTheDocument();
    await waitFor(() => {
      expect(onPoseChange).toHaveBeenCalledWith('wave');
    });

    const compoundsLink = screen.getByRole('link', { name: messages.assistant.compoundPractice });
    fireEvent.click(compoundsLink);
    expect(onNavigate).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('tab', { name: messages.assistant.tabQuiz }));
    expect(await screen.findByRole('heading', { name: messages.assistant.quizTitle })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: messages.assistant.tabAsk }));
    expect(screen.getByText(messages.assistant.exampleReview)).toBeInTheDocument();
    expect(screen.getByText('Mở trang Ôn tập để luyện từ đến hạn.')).toBeInTheDocument();
    expect(askYumi).toHaveBeenCalledTimes(1);
  });

  it('opens a new question without clearing earlier turns', async () => {
    askYumi
      .mockResolvedValueOnce({
        status: 'guide',
        mode: 'keyword',
        answer: 'Halo là lời chào thân thiện.',
        sources: [],
      })
      .mockResolvedValueOnce({
        status: 'guide',
        mode: 'keyword',
        answer: 'Solwota nghĩa là biển.',
        sources: [],
      });

    const { rerender } = render(
      <NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
        <AssistantWorkspace locale="vi" compact initialQuery="halo" initialMode="ask" requestKey={1} />
      </NextIntlClientProvider>,
    );

    await waitFor(() => {
      expect(askYumi).toHaveBeenCalledWith('halo', 'vi');
    });
    expect(await screen.findByText('Halo là lời chào thân thiện.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: messages.assistant.tabCoach }));
    expect(await screen.findByRole('heading', { name: messages.assistant.coachGuestTitle })).toBeInTheDocument();

    rerender(
      <NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
        <AssistantWorkspace locale="vi" compact initialQuery="solwota" initialMode="ask" requestKey={2} />
      </NextIntlClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: messages.assistant.tabAsk })).toHaveAttribute('aria-selected', 'true');
      expect(askYumi).toHaveBeenCalledWith('solwota', 'vi');
    });
    expect(await screen.findByText('Halo là lời chào thân thiện.')).toBeInTheDocument();
    expect(await screen.findByText('Solwota nghĩa là biển.')).toBeInTheDocument();
    expect(askYumi).toHaveBeenCalledTimes(2);

    rerender(
      <NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
        <AssistantWorkspace locale="vi" compact initialQuery="" initialMode="coach" requestKey={3} />
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole('tab', { name: messages.assistant.tabCoach })).toHaveAttribute('aria-selected', 'true');
    expect(askYumi).toHaveBeenCalledTimes(2);
  });
});

describe('SocraticQuizPanel focus, async weak deck, compact gating, and summary navigation', () => {
  const weakConcept: Concept = {
    concept_id: 'c-weak-1',
    kind: 'word',
    level: 1,
    gloss_en: 'goodbye',
    expressions: [
      { expression_id: 'e-bi', lang: 'bi', text: 'lukim yu', is_primary: true, accepted_variants: [], audio: [] },
      { expression_id: 'e-vi', lang: 'vi', text: 'hẹn gặp lại', is_primary: true, accepted_variants: [], audio: [] },
    ],
  };

  const weakWord: WordStrength = {
    concept_id: 'c-weak-1',
    last_review: '2026-12-04T12:00:00Z',
    skills: [
      { skill: 'produce', retrievability: 0.35, stability_days: 1, due: '2026-12-05T12:00:00Z', reps: 2, lapses: 2 },
    ],
  };

  it('switches to weak words when they load and moves focus to the next card', () => {
    const onPoseChange = vi.fn();
    const onBeat = vi.fn();
    const onClearSeed = vi.fn();

    const { rerender, container } = render(
      <NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
        <SocraticQuizPanel
          locale="vi"
          learnerLang="vi"
          targetLang="bi"
          weakestWords={[]}
          concepts={[]}
          initialSource="weak"
          seed={null}
          compact
          onClearSeed={onClearSeed}
          onPoseChange={onPoseChange}
          onBeat={onBeat}
        />
      </NextIntlClientProvider>,
    );

    const deckSelect = screen.getByRole('combobox', { name: messages.assistant.quizDeck });
    expect(deckSelect).toHaveValue('starter');

    // Persistent aria-live="polite" region exists even before hints are requested
    expect(container.querySelectorAll('[aria-live="polite"]').length).toBeGreaterThanOrEqual(2);

    // The weak-word deck can replace the starter deck until the learner touches the first card.
    rerender(
      <NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
        <SocraticQuizPanel
          locale="vi"
          learnerLang="vi"
          targetLang="bi"
          weakestWords={[weakWord]}
          concepts={[weakConcept]}
          initialSource="weak"
          seed={null}
          compact
          onClearSeed={onClearSeed}
          onPoseChange={onPoseChange}
          onBeat={onBeat}
        />
      </NextIntlClientProvider>,
    );

    expect(deckSelect).toHaveValue('weak');
    expect(screen.getByText('hẹn gặp lại')).toBeInTheDocument();

    const input = screen.getByRole('textbox', { name: new RegExp(messages.assistant.quizAnswerLabel) });
    fireEvent.change(input, { target: { value: 'lukim yu' } });
    fireEvent.click(screen.getByRole('button', { name: messages.assistant.quizCheck }));

    expect(onBeat).toHaveBeenCalledTimes(1);
    expect(emitYumiReaction).not.toHaveBeenCalled();

    const nextButton = screen.getByRole('button', { name: messages.assistant.quizNext });
    expect(nextButton).toHaveFocus();

    fireEvent.click(nextButton);
    const secondInput = screen.getByRole('textbox', { name: new RegExp(messages.assistant.quizAnswerLabel) });
    expect(secondInput).toHaveFocus();
  });

  it('shows quiz reactions and opens review from the summary', () => {
    const onPoseChange = vi.fn();
    const onBeat = vi.fn();
    const onClearSeed = vi.fn();
    const onNavigate = vi.fn();

    const { unmount } = render(
      <NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
        <SocraticQuizPanel
          locale="vi"
          learnerLang="vi"
          targetLang="bi"
          weakestWords={[weakWord]}
          concepts={[weakConcept]}
          initialSource="weak"
          seed={null}
          onClearSeed={onClearSeed}
          onPoseChange={onPoseChange}
          onBeat={onBeat}
          onNavigate={onNavigate}
        />
      </NextIntlClientProvider>,
    );

    const input = screen.getByRole('textbox', { name: new RegExp(messages.assistant.quizAnswerLabel) });
    fireEvent.change(input, { target: { value: 'lukim yu' } });
    fireEvent.click(screen.getByRole('button', { name: messages.assistant.quizCheck }));

    expect(emitYumiReaction).toHaveBeenCalledWith('celebrate');
    unmount();

    const onRestart = vi.fn();
    render(
      <NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
        <SocraticSummaryView
          summary={{ total: 5, independent: 3, scaffolded: 1, revealed: 1, masteryRate: 0.8, pose: 'proud' }}
          onRestart={onRestart}
          onNavigate={onNavigate}
        />
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('heading', { name: messages.assistant.quizSummaryTitle })).toHaveFocus();
    fireEvent.click(screen.getByRole('link', { name: messages.assistant.quizOpenReview }));
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });
});
