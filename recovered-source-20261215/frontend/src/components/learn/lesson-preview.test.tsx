// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import type { Lesson } from '@/features/learn/hooks';
import messages from '@/i18n/messages/en.json';
import { LessonPreview } from './lesson-preview';

const baseVocabulary: Lesson['vocabulary'] = [
  {
    concept_id: 'c-1',
    kind: 'word',
    level: 1,
    gloss_en: 'hello',
    expressions: [
      {
        expression_id: 'e-1',
        lang: 'bi',
        text: 'halo',
        is_primary: true,
        accepted_variants: [],
        audio: [{ audio_id: 'a-1', url: '/media/content-audio/halo.mp4', duration_ms: 800 }],
      },
      {
        expression_id: 'e-2',
        lang: 'vi',
        text: 'xin chào',
        is_primary: true,
        accepted_variants: [],
        audio: [],
      },
    ],
  },
  {
    concept_id: 'c-2',
    kind: 'phrase',
    level: 1,
    gloss_en: 'good morning',
    expressions: [
      {
        expression_id: 'e-3',
        lang: 'bi',
        text: 'gud moning',
        is_primary: true,
        accepted_variants: [],
        audio: [],
      },
      {
        expression_id: 'e-4',
        lang: 'vi',
        text: 'chào buổi sáng',
        is_primary: true,
        accepted_variants: [],
        audio: [],
      },
    ],
  },
];

const thirdConcept: Lesson['vocabulary'][number] = {
  concept_id: 'c-3',
  kind: 'phrase',
  level: 1,
  gloss_en: 'thank you very much',
  expressions: [
    {
      expression_id: 'e-5',
      lang: 'bi',
      text: 'tankyu tumas',
      is_primary: true,
      accepted_variants: [],
      audio: [],
    },
    {
      expression_id: 'e-6',
      lang: 'vi',
      text: 'cảm ơn nhiều',
      is_primary: true,
      accepted_variants: [],
      audio: [],
    },
  ],
};

const mockState = vi.hoisted(() => ({
  vocabulary: [] as Lesson['vocabulary'],
  predecessor: false,
  done: [] as { lesson_id: string; times_completed: number }[],
  courseId: 'course-1',
  issue: '',
  requested: vi.fn(),
  retry: vi.fn(),
  start: vi.fn(),
}));

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, prefetch: _prefetch, ...props }: { href: string; children: ReactNode; prefetch?: boolean; [key: string]: unknown }) => {
    void _prefetch;
    return <a href={href} {...props}>{children}</a>;
  },
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock('@/features/learn/hooks', () => ({
  localized: (value: { vi?: string; en?: string } | undefined, locale: string) =>
    (locale === 'en' ? value?.en ?? value?.vi : value?.vi ?? value?.en) ?? '',
  useLearningPath: (courseId: string) => {
    mockState.requested(courseId);
    const { issue, predecessor } = mockState;
    const item = { id: 'lesson-1', position: 1, title: { en: 'Greetings' } };
    const lessons = issue === 'unpublished' ? [] : issue === 'malformed' ? null
      : issue === 'duplicate' ? [item, { ...item, position: 2 }] : [item];
    return {
      path: {
        isError: issue === 'path',
        refetch: mockState.retry,
        data: {
          course: { id: issue === 'wrong course' ? 'other' : mockState.courseId, target_lang: 'bi' },
          units: [
            {
              id: issue === 'wrong unit' ? 'other' : 'unit-1', position: 2,
              lessons,
            },
            ...(predecessor ? [{
              id: 'intro', position: 1, lessons: [{ id: 'earlier', position: 1, title: { en: 'Introduction' } }],
            }] : []),
          ],
        },
      },
      completions: {
        isError: issue === 'progress',
        refetch: mockState.retry,
        data: issue === 'pending' ? undefined : mockState.done,
      },
    };
  },
  useStartSession: () => ({ isPending: false, isError: false, mutate: mockState.start }),
  useLesson: () => ({
    isError: mockState.issue === 'detail',
    refetch: mockState.retry,
    data: {
      id: mockState.issue === 'wrong lesson' ? 'other' : 'lesson-1',
      course_id: mockState.courseId,
      unit_id: 'unit-1',
      title: { en: 'Greetings' },
      version: 1,
      vocabulary: mockState.vocabulary,
    },
  }),
}));

const originalAudio = globalThis.Audio;

afterEach(() => {
  cleanup();
  mockState.predecessor = false;
  mockState.done = [];
  mockState.issue = '';
  mockState.courseId = 'course-1';
  vi.clearAllMocks();
  Object.defineProperty(globalThis, 'Audio', { value: originalAudio, writable: true, configurable: true });
});

it('links lesson words to Ask Yumi and plays available recordings', () => {
  mockState.vocabulary = baseVocabulary;
  const pause = vi.fn();
  const play = vi.fn().mockResolvedValue(undefined);
  class FakeAudio {
    src: string;
    onended: (() => void) | null = null;
    onerror: (() => void) | null = null;
    pause = pause;
    play = play;
    constructor(src: string) {
      this.src = src;
    }
  }
  Object.defineProperty(globalThis, 'Audio', { value: FakeAudio, writable: true, configurable: true });

  const { unmount } = render(
    <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
      <LessonPreview lessonId="lesson-1" />
    </NextIntlClientProvider>,
  );

  const term = screen.getByText('halo');
  const translation = screen.getByText('xin chào');
  expect(term.tagName).toBe('STRONG');
  expect(term).toHaveClass('lesson-vocab-term');
  expect(translation).toHaveClass('lesson-vocab-meaning');

  const askHalo = screen.getByRole('link', { name: 'Ask Yumi: halo' });
  expect(askHalo).toHaveAttribute('href', '/assistant?q=halo');
  const askMorning = screen.getByRole('link', { name: 'Ask Yumi: gud moning' });
  expect(askMorning).toHaveAttribute('href', '/assistant?q=gud%20moning');

  expect(screen.queryByRole('button', { name: '30-sec guess first' })).toBeNull();

  const playButtons = screen.getAllByRole('button', { name: /Play pronunciation/ });
  expect(playButtons).toHaveLength(1);
  fireEvent.click(playButtons[0]);
  expect(play).toHaveBeenCalledTimes(1);
  expect(playButtons[0]).toHaveAttribute('aria-pressed', 'true');

  unmount();
  expect(pause).toHaveBeenCalledTimes(1);
});

it('runs an opt-in collapsed pretest warm-up and summarizes results without blocking lesson start', async () => {
  mockState.vocabulary = [...baseVocabulary, thirdConcept];

  render(
    <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
      <LessonPreview lessonId="lesson-1" />
    </NextIntlClientProvider>,
  );

  const startButton = screen.getByRole('button', { name: 'Start lesson' });
  expect(startButton).toBeEnabled();

  const toggle = screen.getByRole('button', { name: '30-sec guess first' });
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(screen.getByText('xin chào')).toBeVisible();

  fireEvent.click(toggle);
  expect(await screen.findByRole('heading', { name: 'Guess before you learn' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Hide warm-up' })).toHaveAttribute('aria-expanded', 'true');
  // The vocabulary list would give away the answer.
  expect(screen.queryByText('xin chào')).toBeNull();

  const wrongChoice = screen.getByRole('button', { name: 'good morning' });
  const rightChoice = screen.getByRole('button', { name: 'hello' });
  fireEvent.click(wrongChoice);
  expect(wrongChoice).toHaveAttribute('data-state', 'incorrect');
  expect(rightChoice).toHaveAttribute('data-state', 'correct');
  expect(screen.getByText('Good try — it means hello.')).toBeVisible();

  fireEvent.click(screen.getByRole('button', { name: 'Next word' }));
  fireEvent.click(screen.getByRole('button', { name: 'good morning' }));
  expect(screen.getByText('Nice guess!')).toBeVisible();

  fireEvent.click(screen.getByRole('button', { name: 'Next word' }));
  fireEvent.click(screen.getByRole('button', { name: 'thank you very much' }));
  fireEvent.click(screen.getByRole('button', { name: 'See warm-up result' }));

  expect(screen.getByRole('heading', { name: 'Warm-up ready' })).toBeVisible();
  expect(screen.getByText('You got 2 out of 3 right. Let’s try those words in the lesson.')).toBeVisible();
  expect(screen.getByText('xin chào')).toBeVisible();

  fireEvent.click(screen.getByRole('button', { name: 'Guess again' }));
  expect(screen.getByRole('heading', { name: 'Guess before you learn' })).toBeVisible();
});

it('hides the warm-up when fewer than three meanings are distinct', async () => {
  const duplicateMeaningConcept: Lesson['vocabulary'][number] = {
    concept_id: 'c-dup',
    kind: 'word',
    level: 1,
    gloss_en: 'hello',
    expressions: [
      { expression_id: 'e-dup-1', lang: 'bi', text: 'alo', is_primary: true, accepted_variants: [], audio: [] },
      { expression_id: 'e-dup-2', lang: 'vi', text: 'xin chào', is_primary: true, accepted_variants: [], audio: [] },
    ],
  };
  mockState.vocabulary = [...baseVocabulary, duplicateMeaningConcept];

  const { unmount } = render(
    <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
      <LessonPreview lessonId="lesson-1" />
    </NextIntlClientProvider>,
  );

  expect(screen.queryByRole('button', { name: '30-sec guess first' })).toBeNull();
  expect(screen.getByText('alo')).toBeVisible();
  unmount();

  const pause = vi.fn();
  const play = vi.fn().mockResolvedValue(undefined);
  class FakeAudio {
    src: string;
    onended: (() => void) | null = null;
    onerror: (() => void) | null = null;
    pause = pause;
    play = play;
    constructor(src: string) {
      this.src = src;
    }
  }
  Object.defineProperty(globalThis, 'Audio', { value: FakeAudio, writable: true, configurable: true });
  mockState.vocabulary = [...baseVocabulary, thirdConcept];

  render(
    <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
      <LessonPreview lessonId="lesson-1" />
    </NextIntlClientProvider>,
  );

  fireEvent.click(screen.getByRole('button', { name: /Play pronunciation/ }));
  expect(play).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: '30-sec guess first' }));
  expect(pause).toHaveBeenCalledTimes(1);
  expect(await screen.findByRole('heading', { name: 'Guess before you learn' })).toBeVisible();
});

it('cancels pending post-pretest focus animation frame on unmount', async () => {
  mockState.vocabulary = [...baseVocabulary, thirdConcept];
  const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame');
  const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 4242);

  try {
    const { unmount } = render(
      <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
        <LessonPreview lessonId="lesson-1" />
      </NextIntlClientProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: '30-sec guess first' }));
    await screen.findByRole('heading', { name: 'Guess before you learn' });

    fireEvent.keyDown(document.activeElement ?? document.body, { key: '1' });
    fireEvent.click(screen.getByRole('button', { name: 'Next word' }));
    fireEvent.keyDown(document.activeElement ?? document.body, { key: '1' });
    fireEvent.click(screen.getByRole('button', { name: 'Next word' }));
    fireEvent.keyDown(document.activeElement ?? document.body, { key: '1' });
    fireEvent.click(screen.getByRole('button', { name: 'See warm-up result' }));

    expect(rafSpy).toHaveBeenCalled();
    unmount();
    expect(cancelSpy).toHaveBeenCalledWith(4242);
  } finally {
    rafSpy.mockRestore();
    cancelSpy.mockRestore();
  }
});

function preview() {
  return <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
    <LessonPreview lessonId="lesson-1" />
  </NextIntlClientProvider>;
}

it('blocks both start paths on a direct URL and points to the next available lesson across units', () => {
  mockState.predecessor = true;
  mockState.vocabulary = [...baseVocabulary, thirdConcept];
  mockState.done = [{ lesson_id: 'earlier', times_completed: 0 }, { lesson_id: 'unrelated', times_completed: 1 }];
  const view = render(preview());
  expect(screen.getByText('Locked')).toBeVisible();
  expect(screen.queryByText('hello')).not.toBeInTheDocument();
  expect(screen.queryByText('halo')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '30-sec guess first' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Start lesson' })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Introduction/ })).toHaveAttribute('href', '/lesson/earlier');
  expect(screen.getByRole('link', { name: 'Back to learning path' })).toHaveAttribute('href', '/learn');
  expect(mockState.start).not.toHaveBeenCalled();

  mockState.done = [{ lesson_id: 'earlier', times_completed: 1 }];
  view.rerender(preview());
  fireEvent.click(screen.getByRole('button', { name: 'Start lesson' }));
  expect(mockState.start).toHaveBeenCalledWith(
    { kind: 'lesson', course_id: 'course-1', lesson_id: 'lesson-1' }, expect.anything(),
  );
});

it('allows replay using progress for the lesson’s own course, not the last course selected', () => {
  mockState.courseId = 'previous-course';
  mockState.predecessor = true;
  mockState.done = [{ lesson_id: 'lesson-1', times_completed: 2 }];
  render(preview());
  expect(mockState.requested).toHaveBeenCalledWith('previous-course');
  fireEvent.click(screen.getByRole('button', { name: 'Start lesson' }));
  expect(mockState.start).toHaveBeenCalledWith(
    { kind: 'lesson', course_id: 'previous-course', lesson_id: 'lesson-1' }, expect.anything(),
  );
});

it.each(['detail', 'path', 'progress', 'wrong lesson', 'wrong unit', 'wrong course', 'unpublished', 'malformed', 'duplicate'])(
  'fails closed with retry and a way back if verification fails: %s',
  (issue) => {
    mockState.issue = issue;
    mockState.vocabulary = [...baseVocabulary, thirdConcept];
    render(preview());
    expect(screen.getByRole('alert')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Start lesson' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '30-sec guess first' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to learning path' })).toHaveAttribute('href', '/learn');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(mockState.retry).toHaveBeenCalled();
    expect(mockState.start).not.toHaveBeenCalled();
  },
);

it('does not flash learning actions while progress is loading', () => {
  mockState.issue = 'pending';
  render(preview());
  expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
  expect(screen.queryByRole('button', { name: 'Start lesson' })).not.toBeInTheDocument();
  expect(mockState.start).not.toHaveBeenCalled();
});
