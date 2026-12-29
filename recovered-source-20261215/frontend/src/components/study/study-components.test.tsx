// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/api/client';
import { isSoundEffectsEnabled } from '@/features/audio/tactile-chimes';
import type { Concept } from '@/features/study/hooks';
import messages from '@/i18n/messages/vi.json';
import { ConceptView } from './concept-view';
import { DictionaryPage } from './dictionary-page';
import { LeaderboardPage } from './leaderboard-page';
import { MistakeRound, type MistakePracticeRound } from './mistake-round';
import { MistakesPage } from './mistakes-page';
import { NotebookBackupCard } from './notebook-backup-card';
import { ProfilePage } from './profile-page';
import { ReviewPage } from './review-page';
import { WordsPage } from './words-page';

const hooks = vi.hoisted(() => ({
  useDictionary: vi.fn(),
  useWeeklyLeaderboard: vi.fn(),
  useXpHistory: vi.fn(),
  useCurrentUser: vi.fn(),
  useProgressSummary: vi.fn(),
  useMyWords: vi.fn(),
  useWordStrengths: vi.fn(),
  useReviewStats: vi.fn(),
  useStartSession: vi.fn(),
  useMistakes: vi.fn(),
  playChime: vi.fn(),
}));

vi.mock('@/features/study/hooks', async () => {
  const actual = await vi.importActual<typeof import('@/features/study/hooks')>('@/features/study/hooks');
  return {
    ...actual,
    useDictionary: (...args: unknown[]) => hooks.useDictionary(...args),
    useWeeklyLeaderboard: (...args: unknown[]) => hooks.useWeeklyLeaderboard(...args),
    useXpHistory: (...args: unknown[]) => hooks.useXpHistory(...args),
    useMyWords: (...args: unknown[]) => hooks.useMyWords(...args),
    useWordStrengths: (...args: unknown[]) => hooks.useWordStrengths(...args),
    useReviewStats: (...args: unknown[]) => hooks.useReviewStats(...args),
    useChangePassword: () => ({ mutate: vi.fn(), isPending: false, isError: false, isSuccess: false, error: null }),
  };
});

vi.mock('@/features/study/mnemonic-hooks', () => ({
  useMnemonics: () => ({ data: [] }),
  useSaveMnemonic: () => ({ mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: false }),
  useDeleteMnemonic: () => ({ mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: false }),
  useSavedWords: () => ({ data: [] }),
  useSaveWord: () => ({ mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: false }),
  useDeleteSavedWord: () => ({ mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: false }),
}));

vi.mock('@/features/mistakes/hooks', () => ({
  useMistakes: (...args: unknown[]) => hooks.useMistakes(...args),
}));

vi.mock('@/features/audio/tactile-chimes', async () => {
  const actual = await vi.importActual<typeof import('@/features/audio/tactile-chimes')>('@/features/audio/tactile-chimes');
  return {
    ...actual,
    playChime: (...args: unknown[]) => hooks.playChime(...args),
  };
});

vi.mock('@/features/auth/hooks', () => ({
  useCurrentUser: () => hooks.useCurrentUser(),
  useUpdateProfile: () => ({ mutate: vi.fn(), isPending: false, isError: false, isSuccess: false }),
}));

vi.mock('@/features/learn/hooks', () => ({
  useProgressSummary: () => hooks.useProgressSummary(),
  useStartSession: () => hooks.useStartSession(),
}));

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, prefetch: _prefetch, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; prefetch?: boolean }) => {
    void _prefetch;
    return <a href={href} {...rest}>{children}</a>;
  },
  usePathname: () => '/profile',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

vi.mock('@/components/yumi/art', () => ({
  YumiArtHeader: ({ title, children }: { title: string; children?: ReactNode }) => <header><h1>{title}</h1>{children}</header>,
  YumiProp: () => null,
}));

const sampleConcept: Concept = {
  concept_id: 'c-1',
  kind: 'word',
  level: 1,
  expressions: [
    { expression_id: 'e-bi', lang: 'bi', text: 'halo', is_primary: true, accepted_variants: [], audio: [] },
    { expression_id: 'e-vi', lang: 'vi', text: 'xin chào', is_primary: true, accepted_variants: [], audio: [] },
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
  window.localStorage.clear();
});

describe('Study components', () => {
  it('renders ConceptView language pills as siblings while keeping exact term text intact', () => {
    renderWithIntl(<ConceptView concept={sampleConcept} />);

    expect(screen.getByText('Bislama', { exact: true })).toHaveClass('concept-lang-pill');
    expect(screen.getByText('Tiếng Việt', { exact: true })).toHaveClass('concept-lang-pill');
    expect(screen.getByText('halo', { exact: true })).toHaveAttribute('lang', 'bi');
    expect(screen.getByText('xin chào', { exact: true })).toHaveAttribute('lang', 'vi');
  });

  it('shows starter lookup chips when dictionary query is empty and searches on click', () => {
    hooks.useCurrentUser.mockReturnValue({ data: null });
    hooks.useDictionary.mockImplementation((text: string) => ({
      data: text ? [sampleConcept] : undefined,
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    }));

    renderWithIntl(<DictionaryPage starterTerms={['halo', 'tankyu tumas']} />);

    expect(screen.getByText('Thử tra nhanh')).toBeInTheDocument();
    expect(hooks.useDictionary).toHaveBeenLastCalledWith('', '');

    fireEvent.click(screen.getByRole('button', { name: 'halo' }));

    expect(screen.getByRole('searchbox', { name: 'Từ hoặc cụm từ' })).toHaveValue('halo');
    expect(hooks.useDictionary).toHaveBeenLastCalledWith('halo', '');
    expect(screen.getByText('xin chào', { exact: true })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: `${messages.common.askYumi}: halo` })).toHaveAttribute('href', '/assistant?q=halo');
  });

  it('shows the word but never permits saving to an anonymous notebook before identity resolves', () => {
    hooks.useCurrentUser.mockReturnValue({ data: undefined, isPending: true });
    hooks.useDictionary.mockReturnValue({ data: [sampleConcept], isSuccess: true });
    renderWithIntl(<DictionaryPage initialQuery="halo" />);
    expect(screen.getByText('xin chào', { exact: true })).toBeVisible();
    expect(screen.getByRole('button', { name: messages.study.saveToRecall })).toBeDisabled();
    expect(screen.getByRole('button', { name: messages.mnemonics.add })).toBeDisabled();
  });

  it('loads the 50-entry cap only on request and never presents it as the total number of matches', () => {
    const many = Array.from({ length: 54 }, (_, n) => ({ ...sampleConcept, concept_id: `c-${n}` }));
    hooks.useCurrentUser.mockReturnValue({ data: null });
    hooks.useDictionary.mockImplementation((_text, _lang, limit: number = 20) => ({
      data: many.slice(0, limit), isPending: false, isError: false, isSuccess: true,
    }));
    renderWithIntl(<DictionaryPage initialQuery="a" />);
    expect(screen.getAllByRole('listitem')).toHaveLength(20);
    expect(hooks.useDictionary.mock.calls.some((args) => args[2] === 50)).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: messages.study.dictionaryMore }));
    expect(hooks.useDictionary).toHaveBeenLastCalledWith('a', '', 50);
    expect(screen.getAllByRole('listitem')).toHaveLength(50);
    expect(screen.getByText(messages.study.dictionaryCap)).toBeVisible();
  });

  it('does not mount the notebook or rerender search results for unsubmitted dictionary edits', () => {
    hooks.useCurrentUser.mockReturnValue({ data: null });
    hooks.useDictionary.mockImplementation((text: string) => ({
      data: text ? [sampleConcept] : undefined, isPending: false, isError: false,
    }));
    renderWithIntl(<DictionaryPage starterTerms={['halo']} />);
    expect(hooks.useCurrentUser).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'bi' } });
    fireEvent.click(screen.getByRole('button', { name: 'halo' }));
    expect(hooks.useDictionary).toHaveBeenLastCalledWith('halo', 'bi');
    const renders = hooks.useDictionary.mock.calls.length;
    const notebookRenders = hooks.useCurrentUser.mock.calls.length;
    expect(notebookRenders).toBeGreaterThan(0);
    const search = screen.getByRole('searchbox');
    for (const draft of ['x', 'xi', 'xin', ' xin ']) fireEvent.change(search, { target: { value: draft } });
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'vi' } });
    expect(hooks.useDictionary).toHaveBeenCalledTimes(renders);
    expect(hooks.useCurrentUser).toHaveBeenCalledTimes(notebookRenders);
    fireEvent.click(screen.getByRole('button', { name: messages.study.search }));
    expect(hooks.useDictionary).toHaveBeenLastCalledWith('xin', 'vi');
  });

  it('shows the ISO week and highlights the current learner', () => {
    hooks.useWeeklyLeaderboard.mockReturnValue({
      data: {
        week: '2026-W49',
        me: { user_id: 'u-2', display_name: 'Minh', rank: 2, xp: 45 },
        items: [
          { user_id: 'u-1', display_name: 'Lan', rank: 1, xp: 80 },
          { user_id: 'u-2', display_name: 'Minh', rank: 2, xp: 45 },
        ],
      },
      isError: false,
      refetch: vi.fn(),
    });

    const { rerender } = renderWithIntl(<LeaderboardPage />);

    expect(screen.getByText(messages.leaderboard.week)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Tuần 49, 2026' })).toBeInTheDocument();
    const meRow = screen.getByRole('row', { name: /Minh/ });
    expect(meRow).toHaveAttribute('data-current-user', 'true');
    expect(screen.getByText('Bạn', { exact: true })).toBeInTheDocument();
    expect(meRow.querySelectorAll('td')[1]).toHaveClass('leaderboard-xp', 'mono-value');

    hooks.useWeeklyLeaderboard.mockReturnValue({
      data: { week: '2026-W49', me: null, items: [] },
      isError: false,
      refetch: vi.fn(),
    });
    rerender(
      <NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
        <LeaderboardPage />
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole('link', { name: messages.leaderboard.emptyCta })).toHaveAttribute('href', '/learn');
  });

  it('renders profile 28-day heatmap, XP bars, FSRS forecast, and sound effects toggle', () => {
    hooks.useCurrentUser.mockReturnValue({
      data: {
        id: 'u-1',
        email: 'learner@example.test',
        display_name: 'An',
        timezone: 'Asia/Ho_Chi_Minh',
        ui_lang: 'vi',
        daily_goal_xp: 20,
        active_course_id: 'course-1',
        roles: ['learner'],
      },
    });
    hooks.useProgressSummary.mockReturnValue({
      data: { xp_total: 35, daily_goal_xp: 20, today: '2026-12-04' },
    });
    hooks.useXpHistory.mockReturnValue({
      data: [
        { day: '2026-12-03', xp: 0, goal_met: false },
        { day: '2026-12-04', xp: 25, goal_met: true },
      ],
      isError: false,
      refetch: vi.fn(),
    });
    hooks.useWordStrengths.mockReturnValue([]);

    renderWithIntl(<ProfilePage />);

    expect(hooks.useXpHistory).toHaveBeenCalledWith(28);
    expect(screen.getByRole('heading', { level: 2, name: 'Thông tin tài khoản' })).toBeInTheDocument();
    expect(screen.getByText('learner@example.test')).toBeInTheDocument();
    expect(screen.getByRole('grid', { name: messages.analytics.heatmapTitle })).toBeInTheDocument();
    expect(screen.getAllByRole('gridcell')).toHaveLength(28);
    expect(screen.getByRole('heading', { level: 2, name: messages.analytics.forecastTitle })).toBeInTheDocument();

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    const activeRow = rows.find((row) => row.getAttribute('data-goal-met') === 'true');
    expect(activeRow).toBeDefined();
    const formattedDate = activeRow?.querySelector('time[datetime="2026-12-04"]')?.textContent?.trim() ?? '';
    expect(formattedDate.length).toBeGreaterThan(0);
    expect(formattedDate).not.toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(activeRow?.querySelector('.xp-bar-fill[data-goal-met="true"]')).toHaveStyle({ transform: 'scaleX(1)' });
    const zeroRow = rows.find((row) => row.getAttribute('data-goal-met') === 'false');
    expect(zeroRow?.querySelector('.xp-bar-fill[data-goal-met="false"]')).toHaveStyle({ transform: 'scaleX(0)' });

    const soundToggle = screen.getByRole('button', { name: messages.common.soundOn });
    expect(soundToggle).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(soundToggle);
    expect(isSoundEffectsEnabled()).toBe(false);
    expect(screen.getByRole('button', { name: messages.common.soundOff })).toHaveAttribute('aria-pressed', 'false');
  });

  it('supports Study Cover masking, Mastery Lens filtering, and empty-state CTA on WordsPage', () => {
    hooks.useCurrentUser.mockReturnValue({
      data: { id: 'u-1', active_course_id: 'course-1' },
    });
    hooks.useMyWords.mockReturnValue({
      data: {
        pages: [{
          items: [{
            concept_id: 'c-1',
            last_review: '2026-12-04T00:00:00Z',
            skills: [
              { skill: 'recognize', retrievability: 0.9, stability_days: 10, due: '2026-12-10T00:00:00Z', reps: 4, lapses: 0 },
              { skill: 'produce', retrievability: 0.45, stability_days: 2, due: '2026-12-04T00:00:00Z', reps: 3, lapses: 2 },
            ],
          }],
          concepts: [sampleConcept],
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

    const { rerender } = renderWithIntl(<WordsPage />);

    expect(screen.getByText(messages.study.gapBadge)).toBeInTheDocument();
    expect(screen.getByText(messages.study.leechBadge)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: messages.study.drillThese })).toHaveClass('button-primary');
    expect(screen.getByRole('link', { name: messages.common.openCoach })).toHaveClass('button-secondary');

    fireEvent.click(screen.getByRole('button', { name: messages.study.coverBi }));
    expect(screen.queryByText('halo', { exact: true })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: messages.study.tapToReveal }));
    expect(screen.getByText('halo', { exact: true })).toBeInTheDocument();

    hooks.useMyWords.mockReturnValue({
      data: { pages: [{ items: [], concepts: [], next_cursor: null }] },
      isPending: false,
      isError: false,
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
      refetch: vi.fn(),
    });
    rerender(
      <NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
        <WordsPage />
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole('link', { name: messages.study.drillThese })).toHaveClass('button-secondary');
    expect(screen.getByRole('link', { name: messages.study.emptyWordsCta })).toHaveAttribute('href', '/learn');
  });

  it('shows the review forecast when retention is unavailable', () => {
    hooks.useCurrentUser.mockReturnValue({
      data: { id: 'u-1', active_course_id: 'course-1' },
    });
    hooks.useReviewStats.mockReturnValue({
      data: { due_now: 2, due_today: 4, learned: 10, mature: 3, reviews_7d: 25, retention_7d: 0.88 },
      isError: false,
      refetch: vi.fn(),
    });
    hooks.useWordStrengths.mockReturnValue([{
      concept_id: 'c-1', last_review: '2026-12-04T00:00:00Z',
      skills: [{ skill: 'recognize', retrievability: 0.85, stability_days: 10, due: new Date(Date.now() - 1000).toISOString(), reps: 3, lapses: 0 }],
    }]);
    hooks.useStartSession.mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
      isError: false,
      error: null,
    });

    const { rerender } = renderWithIntl(<ReviewPage />);

    expect(screen.getByText(messages.study.mature)).toBeInTheDocument();
    expect(screen.getByText(messages.study.retention7d)).toBeInTheDocument();
    expect(screen.getByText('88%')).toBeInTheDocument();
    expect(screen.getByText(messages.study.reviewReady.replace('{count}', '2'))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: messages.study.startSprintCta })).toHaveAttribute('href', '/play/recall');
    expect(screen.getByRole('heading', { level: 2, name: messages.analytics.forecastTitle })).toBeInTheDocument();
    expect(screen.getByText(messages.analytics.skillSpeakNote)).toBeInTheDocument();

    hooks.useReviewStats.mockReturnValue({
      data: { due_now: 0, due_today: 0, learned: 2, mature: 0, reviews_7d: 4, retention_7d: null },
      isError: false,
      refetch: vi.fn(),
    });
    rerender(
      <NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
        <ReviewPage />
      </NextIntlClientProvider>,
    );
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText(messages.study.retentionNeedsMore)).toHaveClass('review-stat-caption');
  });

  it('handles NOTHING_TO_REVIEW errors on ReviewPage by refetching stats and rendering alert feedback', () => {
    const refetch = vi.fn();
    const nothingError = new ApiError(409, { code: 'NOTHING_TO_REVIEW', detail: 'Nothing due' });
    const mutate = vi.fn((_input: unknown, options?: { onError?: (err: unknown) => void }) => {
      options?.onError?.(nothingError);
    });
    hooks.useCurrentUser.mockReturnValue({
      data: { id: 'u-1', active_course_id: 'course-1' },
    });
    hooks.useReviewStats.mockReturnValue({
      data: { due_now: 2, due_today: 2, learned: 10, mature: 3, reviews_7d: 25, retention_7d: 0.88 },
      isError: false,
      refetch,
    });
    hooks.useWordStrengths.mockReturnValue([]);
    hooks.useStartSession.mockReturnValue({
      mutate,
      isPending: false,
      isError: true,
      error: nothingError,
    });

    renderWithIntl(<ReviewPage />);

    fireEvent.click(screen.getByRole('button', { name: messages.study.startReview }));
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alert')).toHaveTextContent(messages.study.nothingDue);
  });

  it('opens a memory aid after a mistake and focuses Continue', () => {
    const round: MistakePracticeRound = {
      category: 'spelling',
      cards: [{
        type: 'translate_typing',
        promptLang: 'vi',
        answerLang: 'bi',
        cue: 'xin chào',
        answer: 'halo',
      }],
    };

    renderWithIntl(<MistakeRound round={round} userId="u-1" exit={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: messages.mistakes.modeRecall }));
    const answerInput = screen.getByRole('textbox', { name: messages.player.answer });
    fireEvent.change(answerInput, { target: { value: 'halo' } });
    fireEvent.click(screen.getByRole('button', { name: messages.mistakes.check }));

    expect(hooks.playChime).toHaveBeenCalledWith('correct');
    const continueButton = screen.getByRole('button', { name: messages.common.continue });
    expect(continueButton).toHaveFocus();

    const hookButton = screen.getByRole('button', { name: messages.mnemonics.addHookInline });
    expect(hookButton).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(hookButton);
    expect(hookButton).toHaveAttribute('aria-expanded', 'true');
    const controlledId = hookButton.getAttribute('aria-controls');
    expect(controlledId).toBeTruthy();
    expect(document.getElementById(controlledId!)).not.toBeNull();
  });

  it('renders ArrowLeftIcon inside MistakesPage back-link', () => {
    hooks.useCurrentUser.mockReturnValue({
      data: { id: 'u-1', active_course_id: 'course-1' },
    });
    hooks.useMistakes.mockReturnValue({ data: [], isError: false, refetch: vi.fn() });

    renderWithIntl(<MistakesPage />);

    const backLink = screen.getByRole('link', { name: messages.common.review });
    expect(backLink).toHaveAttribute('href', '/review');
    expect(backLink.querySelector('svg')).not.toBeNull();
  });

  it('validates uploaded JSON and displays dry-run diff preview in NotebookBackupCard', async () => {
    renderWithIntl(<NotebookBackupCard userId="u-1" />);

    const fileInput = screen.getByLabelText(messages.backup.importBtn) as HTMLInputElement;

    const badFile = new File(['{not valid json'], 'bad.json', { type: 'application/json' });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(messages.backup.invalidFile);
    });

    const validPayload = JSON.stringify({
      version: 1,
      exportedAt: '2026-12-05T00:00:00Z',
      mnemonics: [{ conceptId: 'greet.halo', keyword: 'hello', imagery: '', updatedAt: 100 }],
      savedWords: [{ conceptId: 'food.wota', bi: 'wota', vi: 'nước', savedAt: 100 }],
      mistakes: [],
    });
    const goodFile = new File([validPayload], 'backup.json', { type: 'application/json' });
    fireEvent.change(fileInput, { target: { files: [goodFile] } });

    await waitFor(() => {
      expect(screen.getByText(messages.backup.previewTitle)).toBeInTheDocument();
      expect(screen.getByText('1 mẹo nhớ · 1 từ đã lưu · 0 mục lỗi')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: messages.backup.confirmImport })).toBeInTheDocument();
  });
});
