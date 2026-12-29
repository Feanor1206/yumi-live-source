// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { Profiler, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CoachPlan } from '@/features/assistant/coach';
import {
  emitYumiReaction,
  openYumiChat,
  YUMI_CHAT_OPEN_EVENT,
} from '@/features/yumi/pet-events';
import { PET_PREFS_STORAGE_KEY } from '@/features/yumi/pet-state';
import messages from '@/i18n/messages/en.json';
import { YUMI_POSE_ART_MAP, YumiCharacter } from './yumi-character';
import { YumiPet } from './yumi-pet';
import { YumiPetLoader } from './yumi-pet-loader';

let currentPathname = '/learn';

const askYumi = vi.fn();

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

vi.mock('@/features/assistant/actions', () => ({
  askYumi: (...args: unknown[]) => askYumi(...args),
}));

vi.mock('@/features/assistant/hooks', () => ({
  useYumiCoach: () => ({
    plan: guestPlan,
    isLoading: false,
    isSignedIn: false,
    userId: null,
    courseId: null,
    direction: { learnerLang: 'vi', targetLang: 'bi' },
    weakestWords: [],
    concepts: [],
  }),
}));

vi.mock('@/i18n/navigation', () => ({
  usePathname: () => currentPathname,
  Link: ({
    href,
    children,
    className,
    onClick,
    title,
    'aria-label': ariaLabel,
  }: {
    href: string;
    children: ReactNode;
    className?: string;
    prefetch?: boolean;
    onClick?: () => void;
    title?: string;
    'aria-label'?: string;
  }) => (
    <a href={href} className={className} onClick={onClick} title={title} aria-label={ariaLabel}>
      {children}
    </a>
  ),
}));

function mockViewport(width: number, height: number) {
  Object.defineProperty(window, 'innerWidth', { value: width, writable: true, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: height, writable: true, configurable: true });
}

function mockMediaQueries(options?: { reducedMotion?: boolean; finePointer?: boolean }) {
  const reducedMotion = options?.reducedMotion ?? false;
  const finePointer = options?.finePointer ?? true;
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn((query: string) => ({
      matches: query.includes('prefers-reduced-motion')
        ? reducedMotion
        : query.includes('pointer: fine')
          ? finePointer
          : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function mockVisibilityState(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', {
    value: state,
    writable: true,
    configurable: true,
  });
}

function renderPet(extra?: ReactNode) {
  return render(
    <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
      {extra}
      <YumiPet />
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  currentPathname = '/learn';
  window.localStorage.clear();
  askYumi.mockReset();
  mockViewport(1280, 800);
  mockMediaQueries({ reducedMotion: false, finePointer: true });
  mockVisibilityState('visible');
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('YumiPet interactive floating mascot', () => {
  it('clears the reaction particles 800 ms after a tap', () => {
    vi.useFakeTimers();
    const { container } = renderPet();

    const landmark = screen.getByRole('complementary', { name: messages.pet.regionLabel });
    expect(landmark).toBeInTheDocument();

    const trigger = screen.getByRole('button', { name: messages.pet.openButton });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('dialog')).toBeNull();

    const character = container.querySelector('.yumi-char');
    const sprite = container.querySelector('.yumi-char-img');
    expect(character).toHaveAttribute('data-pose-art', 'wave');
    expect(sprite).toHaveAttribute('src', YUMI_POSE_ART_MAP.wave);

    fireEvent.click(trigger);

    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByText('Petted 1 time')).toBeInTheDocument();
    expect(within(dialog).getByText(messages.pet.reactPet)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: messages.pet.askYumiAction })).toBeInTheDocument();
    expect(within(dialog).queryByRole('link', { name: messages.pet.askYumiAction })).toBeNull();

    expect(character).toHaveAttribute('data-expression', 'happy');
    expect(character).toHaveAttribute('data-activity', 'petted');
    expect(character).toHaveAttribute('data-pose-art', 'proud');
    expect(character?.querySelector('.yumi-char-img')).toHaveAttribute('src', YUMI_POSE_ART_MAP.proud);
    expect(character).toHaveAttribute('data-talking', 'true');
    expect(container.querySelector('.yumi-pet-particles')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(850);
    });
    expect(container.querySelector('.yumi-pet-particles')).toBeNull();

    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(character).toHaveAttribute('data-talking', 'false');
  });

  it('triggers combo cheer and golden burst after 3 rapid pets', () => {
    vi.useFakeTimers();
    const { container } = renderPet();

    fireEvent.click(screen.getByRole('button', { name: messages.pet.openButton }));
    const dialog = screen.getByRole('dialog');
    const petButton = within(dialog).getByRole('button', { name: messages.pet.petAction });

    // Keep both taps within the four-second combo window.
    act(() => {
      vi.advanceTimersByTime(250);
    });
    fireEvent.click(petButton);
    expect(within(dialog).getByText('Petted 2 times')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(250);
    });
    fireEvent.click(petButton);

    expect(within(dialog).getByText('Petted 3 times')).toBeInTheDocument();
    expect(within(dialog).getByText(messages.pet.comboCheer)).toBeInTheDocument();
    expect(container.querySelector('.yumi-pet-combo-ring')).toBeInTheDocument();
    expect(container.querySelector('.yumi-char')).toHaveAttribute('data-expression', 'excited');
    expect(container.querySelector('.yumi-char')).toHaveAttribute('data-activity', 'celebrating');
    expect(container.querySelector('.yumi-char')).toHaveAttribute('data-pose-art', 'proud');
    expect(container.querySelector('.yumi-char-img')).toHaveAttribute('src', YUMI_POSE_ART_MAP.proud);
  });

  it('updates GPU translate3d roam offset and distance-based walk duration when clicking Hop around', () => {
    const { container } = renderPet();

    const mover = container.querySelector('.yumi-pet-mover');
    expect(mover).toHaveStyle({ transform: 'translate3d(0px, 0px, 0)' });

    fireEvent.click(screen.getByRole('button', { name: messages.pet.openButton }));
    const roamButton = screen.getByRole('button', { name: messages.pet.roamAction });
    fireEvent.click(roamButton);

    expect(mover).not.toHaveStyle({ transform: 'translate3d(0px, 0px, 0)' });
    expect(mover).toHaveAttribute('data-hopping', 'true');
    expect(container.querySelector('.yumi-char')).toHaveAttribute('data-activity', 'walking');
    expect(screen.getByText(messages.pet.reactRoam)).toBeInTheDocument();
    if (mover instanceof HTMLElement) {
      const durationMs = Number.parseInt(mover.style.transitionDuration, 10);
      expect(durationMs).toBeGreaterThanOrEqual(420);
      expect(durationMs).toBeLessThanOrEqual(1100);
    }
  });

  it('switches between the 48px resting button and the active pet', () => {
    const { container } = renderPet();

    fireEvent.click(screen.getByRole('button', { name: messages.pet.openButton }));
    fireEvent.click(screen.getByRole('button', { name: messages.pet.restAction }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: messages.pet.openButton })).toBeNull();

    const wakeButton = screen.getByRole('button', { name: messages.pet.wakeButton });
    expect(wakeButton).toBeInTheDocument();
    expect(wakeButton).not.toHaveAttribute('data-reacting');
    expect(container.querySelector('.yumi-pet-particles')).toBeNull();
    const sleepingChar = container.querySelector('.yumi-char');
    expect(sleepingChar).toHaveAttribute('data-expression', 'sleepy');
    expect(sleepingChar).toHaveAttribute('data-activity', 'sleeping');
    expect(sleepingChar).toHaveAttribute('data-pose-art', 'sleepy');
    expect(container.querySelector('.yumi-char-img')).toHaveAttribute('src', YUMI_POSE_ART_MAP.sleepy);
    expect(window.localStorage.getItem(PET_PREFS_STORAGE_KEY)).toContain('"resting":true');

    fireEvent.click(wakeButton);

    expect(screen.getByRole('button', { name: messages.pet.openButton })).toBeInTheDocument();
    expect(container.querySelector('.yumi-char')).toHaveAttribute('data-activity', 'perched');
    expect(container.querySelector('.yumi-char')).toHaveAttribute('data-pose-art', 'wave');
    expect(container.querySelector('.yumi-char-img')).toHaveAttribute('src', YUMI_POSE_ART_MAP.wave);
    expect(window.localStorage.getItem(PET_PREFS_STORAGE_KEY)).toContain('"resting":false');
  });

  it('auto-rests on active /session/* routes with sleeping character and stays awake on /session/*/done', () => {
    currentPathname = '/session/abc-123';
    const { container, rerender } = renderPet();

    expect(screen.getByRole('button', { name: messages.pet.wakeButton })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: messages.pet.openButton })).toBeNull();
    expect(container.querySelector('.yumi-char')).toHaveAttribute('data-activity', 'sleeping');
    expect(container.querySelector('.yumi-char')).toHaveAttribute('data-expression', 'sleepy');

    currentPathname = '/session/abc-123/done';
    rerender(
      <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
        <YumiPet />
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('button', { name: messages.pet.openButton })).toBeInTheDocument();
    expect(container.querySelector('.yumi-char')).toHaveAttribute('data-activity', 'perched');
  });

  it('reacts with celebrating pose, sparkle burst, and live cheer when emitYumiReaction("celebrate") fires', () => {
    vi.useFakeTimers();
    const { container } = renderPet();

    act(() => {
      emitYumiReaction('celebrate', { phrase: 'Tankyu tumas!' });
    });

    const status = screen.getByRole('status');
    expect(within(status).getByText('Tankyu tumas!')).toBeInTheDocument();
    expect(within(status).getByText(messages.pet.reactCelebrate)).toBeInTheDocument();
    expect(container.querySelector('.yumi-char')).toHaveAttribute('data-expression', 'excited');
    expect(container.querySelector('.yumi-char')).toHaveAttribute('data-activity', 'celebrating');
    expect(container.querySelector('.yumi-char')).toHaveAttribute('data-pose-art', 'proud');
    expect(container.querySelector('.yumi-char-img')).toHaveAttribute('src', YUMI_POSE_ART_MAP.proud);
    expect(container.querySelector('.yumi-char')).toHaveAttribute('data-talking', 'true');
    expect(container.querySelector('.yumi-pet-particles')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(850);
    });
    expect(container.querySelector('.yumi-pet-particles')).toBeNull();
  });

  it('dismisses the speech bubble on Escape and returns focus to the Yumi trigger', () => {
    renderPet();

    const trigger = screen.getByRole('button', { name: messages.pet.openButton });
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveFocus();
  });

  it('dismisses the speech bubble on outside pointerdown', () => {
    renderPet();

    fireEvent.click(screen.getByRole('button', { name: messages.pet.openButton }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('saves a drag inside the viewport without opening the bubble', () => {
    const { container } = renderPet();
    const trigger = screen.getByRole('button', { name: messages.pet.openButton });
    const mover = container.querySelector('.yumi-pet-mover');

    fireEvent.pointerDown(trigger, { pointerId: 1, button: 0, pointerType: 'mouse', clientX: 1200, clientY: 740 });
    fireEvent.pointerMove(trigger, { pointerId: 1, clientX: 1080, clientY: 660 });
    expect(mover).toHaveAttribute('data-dragging', 'true');
    expect(mover).toHaveStyle({ transform: 'translate3d(-120px, -80px, 0)' });
    expect(container.querySelector('.yumi-char')).toHaveAttribute('data-activity', 'flying');
    expect(container.querySelector('.yumi-char')).toHaveAttribute('data-expression', 'excited');
    expect(container.querySelector('.yumi-char')).toHaveAttribute('data-pose-art', 'flying');
    expect(container.querySelector('.yumi-char-img')).toHaveAttribute('src', YUMI_POSE_ART_MAP.flying);
    expect(screen.getByText(messages.pet.flyingWhisper)).toBeInTheDocument();

    fireEvent.pointerUp(trigger, { pointerId: 1, clientX: 1080, clientY: 660 });
    fireEvent.click(trigger);

    expect(mover).toHaveAttribute('data-dragging', 'false');
    expect(container.querySelector('.yumi-char')).toHaveAttribute('data-activity', 'perched');
    expect(container.querySelector('.yumi-char')).toHaveAttribute('data-pose-art', 'wave');
    expect(container.querySelector('.yumi-char-img')).toHaveAttribute('src', YUMI_POSE_ART_MAP.wave);
    expect(screen.queryByText(messages.pet.flyingWhisper)).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(window.localStorage.getItem(PET_PREFS_STORAGE_KEY)).toContain('"offsetX":-120');
    expect(window.localStorage.getItem(PET_PREFS_STORAGE_KEY)).toContain('"offsetY":-80');
  });

  it('does not autonomously roam when prefers-reduced-motion is reduce', () => {
    vi.useFakeTimers();
    mockMediaQueries({ reducedMotion: true, finePointer: true });
    const { container } = renderPet();
    const mover = container.querySelector('.yumi-pet-mover');

    act(() => {
      vi.advanceTimersByTime(30_000);
    });

    expect(mover).toHaveStyle({ transform: 'translate3d(0px, 0px, 0)' });
  });

  it('closes the bubble and clears customPhrase across route revisit without ghost-reopening', () => {
    currentPathname = '/learn';
    const { rerender } = renderPet();

    fireEvent.click(screen.getByRole('button', { name: messages.pet.openButton }));
    act(() => {
      emitYumiReaction('celebrate', { phrase: 'Solwota!' });
    });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Solwota!')).toBeInTheDocument();

    currentPathname = '/play';
    rerender(
      <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
        <YumiPet />
      </NextIntlClientProvider>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText('Solwota!')).toBeNull();

    currentPathname = '/learn';
    rerender(
      <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
        <YumiPet />
      </NextIntlClientProvider>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText('Solwota!')).toBeNull();
  });

  it('does not swallow the next click after pointercancel, lostpointercapture, or clickless touch drag', () => {
    vi.useFakeTimers();
    const { container } = renderPet();
    const trigger = screen.getByRole('button', { name: messages.pet.openButton });
    const mover = container.querySelector('.yumi-pet-mover');

    fireEvent.pointerDown(trigger, { pointerId: 2, button: 0, pointerType: 'touch', clientX: 1200, clientY: 740 });
    fireEvent.pointerMove(trigger, { pointerId: 2, pointerType: 'touch', clientX: 1120, clientY: 700 });
    expect(mover).toHaveAttribute('data-dragging', 'true');
    fireEvent.pointerCancel(trigger, { pointerId: 2, pointerType: 'touch' });
    expect(mover).toHaveAttribute('data-dragging', 'false');

    fireEvent.click(trigger);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.pointerDown(trigger, { pointerId: 3, button: 0, pointerType: 'mouse', clientX: 1120, clientY: 700 });
    fireEvent.pointerMove(trigger, { pointerId: 3, pointerType: 'mouse', clientX: 1060, clientY: 680 });
    expect(mover).toHaveAttribute('data-dragging', 'true');
    fireEvent.lostPointerCapture(trigger, { pointerId: 3 });
    expect(mover).toHaveAttribute('data-dragging', 'false');

    // A touch release can arrive without a click. The next tap should still work.
    fireEvent.pointerDown(trigger, { pointerId: 4, button: 0, pointerType: 'touch', clientX: 1060, clientY: 680 });
    fireEvent.pointerMove(trigger, { pointerId: 4, pointerType: 'touch', clientX: 1000, clientY: 660 });
    fireEvent.pointerUp(trigger, { pointerId: 4, pointerType: 'touch', clientX: 1000, clientY: 660 });
    act(() => {
      vi.advanceTimersByTime(0);
    });
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('does not resurrect a route-cancelled reaction toast when autonomous ROAM fires later', () => {
    vi.useFakeTimers();
    currentPathname = '/play';
    const { container, rerender } = renderPet();

    act(() => {
      emitYumiReaction('celebrate', { phrase: 'Tankyu tumas!' });
    });
    expect(container.querySelector('.yumi-pet-whisper')).toBeInTheDocument();

    currentPathname = '/learn';
    rerender(
      <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
        <YumiPet />
      </NextIntlClientProvider>,
    );
    expect(container.querySelector('.yumi-pet-whisper')).toBeNull();

    // Roaming starts after 14 seconds and must leave the old toast closed.
    const mover = container.querySelector('.yumi-pet-mover');
    act(() => {
      vi.advanceTimersByTime(15_000);
    });
    expect(mover).not.toHaveStyle({ transform: 'translate3d(0px, 0px, 0)' });
    expect(container.querySelector('.yumi-pet-whisper')).toBeNull();
  });

  it('covers eyes in shy mode and shows shyWhisper when a password input is focused', () => {
    vi.useFakeTimers();
    currentPathname = '/login';
    const { container } = renderPet(
      <form>
        <label htmlFor="pw-field">Password</label>
        <input id="pw-field" type="password" />
      </form>,
    );

    const passwordInput = screen.getByLabelText('Password');
    const character = container.querySelector('.yumi-char');
    expect(character).toHaveAttribute('data-expression', 'idle');
    expect(character).toHaveAttribute('data-pose-art', 'wave');

    fireEvent.pointerMove(window, { clientX: 400, clientY: 200 });
    act(() => {
      vi.advanceTimersByTime(20);
    });
    const rigBefore = container.querySelector('.yumi-char-rig');
    expect(rigBefore).not.toHaveStyle({
      transform: 'translate3d(0.00px, 0.00px, 0) rotate(0.00deg)',
    });

    fireEvent.focus(passwordInput);

    expect(character).toHaveAttribute('data-expression', 'shy');
    expect(character).toHaveAttribute('data-activity', 'perched');
    expect(character).toHaveAttribute('data-pose-art', 'shy');
    expect(container.querySelector('.yumi-char-img')).toHaveAttribute('src', YUMI_POSE_ART_MAP.shy);
    expect(character).toHaveAttribute('data-talking', 'true');
    expect(screen.getByText(messages.pet.shyWhisper)).toBeInTheDocument();
    expect(container.querySelector('.yumi-char-rig')).toHaveStyle({
      transform: 'translate3d(0.00px, 0.00px, 0) rotate(0.00deg)',
    });

    fireEvent.blur(passwordInput);

    expect(character).toHaveAttribute('data-expression', 'idle');
    expect(character).toHaveAttribute('data-pose-art', 'wave');
    expect(container.querySelector('.yumi-char-img')).toHaveAttribute('src', YUMI_POSE_ART_MAP.wave);
    expect(screen.queryByText(messages.pet.shyWhisper)).toBeNull();
  });

  it('switches to curious expression when an email input is focused and settles on blur', () => {
    currentPathname = '/login';
    const { container } = renderPet(
      <form>
        <label htmlFor="email-field">Email</label>
        <input id="email-field" type="email" />
      </form>,
    );

    const emailInput = screen.getByLabelText('Email');
    const character = container.querySelector('.yumi-char');
    expect(character).toHaveAttribute('data-expression', 'idle');
    expect(character).toHaveAttribute('data-pose-art', 'wave');

    fireEvent.focus(emailInput);
    expect(character).toHaveAttribute('data-expression', 'curious');
    expect(character).toHaveAttribute('data-activity', 'perched');
    expect(character).toHaveAttribute('data-pose-art', 'curious');
    expect(container.querySelector('.yumi-char-img')).toHaveAttribute('src', YUMI_POSE_ART_MAP.curious);

    fireEvent.blur(emailInput);
    expect(character).toHaveAttribute('data-expression', 'idle');
    expect(character).toHaveAttribute('data-pose-art', 'wave');
    expect(container.querySelector('.yumi-char-img')).toHaveAttribute('src', YUMI_POSE_ART_MAP.wave);
  });

  it('tracks the pointer once per frame and recenters on leave or blur', () => {
    vi.useFakeTimers();
    const rectSpy = vi.spyOn(Element.prototype, 'getBoundingClientRect');
    const { container } = renderPet();

    const rig = container.querySelector('.yumi-char-rig');
    expect(rig).toBeInTheDocument();
    expect(rig).toHaveStyle({ transform: 'translate3d(0.00px, 0.00px, 0) rotate(0.00deg)' });

    fireEvent.pointerMove(window, { clientX: 600, clientY: 400 });
    fireEvent.pointerMove(window, { clientX: 300, clientY: 180 });
    act(() => {
      vi.advanceTimersByTime(20);
    });

    expect(rectSpy).not.toHaveBeenCalled();
    expect(rig).not.toHaveStyle({ transform: 'translate3d(0.00px, 0.00px, 0) rotate(0.00deg)' });

    fireEvent.pointerLeave(document.documentElement);
    expect(rig).toHaveStyle({ transform: 'translate3d(0.00px, 0.00px, 0) rotate(0.00deg)' });

    fireEvent.pointerMove(window, { clientX: 250, clientY: 150 });
    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(rig).not.toHaveStyle({ transform: 'translate3d(0.00px, 0.00px, 0) rotate(0.00deg)' });

    fireEvent.blur(window);
    expect(rig).toHaveStyle({ transform: 'translate3d(0.00px, 0.00px, 0) rotate(0.00deg)' });
  });

  it('disables cursor rig tracking when prefers-reduced-motion is reduce or on coarse pointer devices', () => {
    vi.useFakeTimers();
    mockMediaQueries({ reducedMotion: false, finePointer: false });
    const { container } = renderPet();

    fireEvent.pointerMove(window, { clientX: 200, clientY: 100 });
    act(() => {
      vi.advanceTimersByTime(30);
    });
    expect(container.querySelector('.yumi-char-rig')).toHaveStyle({
      transform: 'translate3d(0.00px, 0.00px, 0) rotate(0.00deg)',
    });
  });

  it('tracks distinct pointer frames without committing a single React render', () => {
    vi.useFakeTimers();
    const onRender = vi.fn();
    const { container } = render(
      <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
        <Profiler id="pet" onRender={onRender}><YumiPet /></Profiler>
      </NextIntlClientProvider>,
    );
    const rig = container.querySelector<HTMLElement>('.yumi-char-rig')!;
    onRender.mockClear();
    const painted = new Set<string>();
    for (let frame = 0; frame < 12; frame++) {
      const angle = (frame / 12) * Math.PI * 2;
      fireEvent.pointerMove(window, {
        pointerType: 'mouse',
        clientX: 1200 + 60 * Math.cos(angle),
        clientY: 720 + 60 * Math.sin(angle),
      });
      act(() => vi.advanceTimersByTime(20));
      painted.add(rig.style.transform);
    }
    expect(painted.size).toBe(12);
    expect(onRender).not.toHaveBeenCalled();
  });

  it('pauses blinking in hidden tabs and with reduced motion', () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const { container } = renderPet();
    const character = container.querySelector('.yumi-char');

    expect(character).toHaveAttribute('data-blinking', 'false');

    // With random fixed at 0.5, the first blink starts after 4.5 seconds.
    act(() => {
      vi.advanceTimersByTime(4450);
    });
    expect(character).toHaveAttribute('data-blinking', 'false');

    act(() => {
      vi.advanceTimersByTime(60);
    });
    expect(character).toHaveAttribute('data-blinking', 'true');

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(character).toHaveAttribute('data-blinking', 'false');

    mockVisibilityState('hidden');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(container.querySelector('.yumi-pet-mover')).toHaveAttribute('data-hidden', 'true');

    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(character).toHaveAttribute('data-blinking', 'false');
  });

  it('opens chat from the bubble and closes it with Escape', async () => {
    askYumi.mockResolvedValueOnce({
      status: 'dictionary',
      mode: 'keyword',
      matches: [{ id: 'c-halo', bi: 'halo', vi: 'xin chào', en: 'hello' }],
      sources: [{ id: 'dict-halo', title: 'halo · xin chào', href: '/dictionary/c-halo' }],
    });

    const { container } = renderPet();
    const trigger = screen.getByRole('button', { name: messages.pet.openButton });

    fireEvent.click(trigger);
    const bubble = screen.getByRole('dialog');
    const askButton = within(bubble).getByRole('button', { name: messages.pet.askYumiAction });
    fireEvent.click(askButton);

    const chatDialog = await screen.findByRole('dialog', { name: messages.pet.chatTitle });
    expect(chatDialog).toHaveAttribute('aria-modal', 'false');
    expect(chatDialog).toHaveAttribute('data-side', 'right');
    expect(chatDialog.querySelector('.yumi-pet-chat-avatar')).toHaveAttribute(
      'src',
      YUMI_POSE_ART_MAP.wave,
    );
    expect(within(chatDialog).getByRole('tab', { name: messages.assistant.tabAsk })).toHaveAttribute('aria-selected', 'true');
    expect(within(chatDialog).getByRole('tab', { name: messages.assistant.tabCoach })).toBeInTheDocument();
    expect(within(chatDialog).getByRole('tab', { name: messages.assistant.tabQuiz })).toBeInTheDocument();
    expect(within(chatDialog).getByRole('link', { name: messages.pet.expandAssistant })).toHaveAttribute('href', '/assistant');

    // The chat is nonmodal. Clicking elsewhere should leave it open.
    fireEvent.pointerDown(document.body);
    expect(screen.getByRole('dialog', { name: messages.pet.chatTitle })).toBeInTheDocument();

    const input = within(chatDialog).getByRole('textbox', { name: messages.assistant.question });
    fireEvent.change(input, { target: { value: 'halo' } });
    fireEvent.click(within(chatDialog).getByRole('button', { name: messages.assistant.send }));

    await waitFor(() => {
      expect(askYumi).toHaveBeenCalledWith('halo', 'en');
    });
    expect(await within(chatDialog).findByText('xin chào')).toBeInTheDocument();
    expect(container.querySelector('.yumi-char')).toHaveAttribute('data-talking', 'true');

    fireEvent.click(within(chatDialog).getByRole('button', { name: messages.pet.backToPet }));
    expect(screen.queryByRole('dialog', { name: messages.pet.chatTitle })).toBeNull();
    const reopenedBubble = screen.getByRole('dialog');
    expect(within(reopenedBubble).getByRole('button', { name: messages.pet.petAction })).toBeInTheDocument();

    fireEvent.click(within(reopenedBubble).getByRole('button', { name: messages.pet.askYumiAction }));
    expect(await screen.findByRole('dialog', { name: messages.pet.chatTitle })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveFocus();
  });

  it('wakes a resting Yumi and immediately queries when openYumiChat fires', async () => {
    askYumi.mockResolvedValueOnce({
      status: 'dictionary',
      mode: 'keyword',
      matches: [{ id: 'c-halo', bi: 'halo', vi: 'xin chào', en: 'hello' }],
      sources: [],
    });

    window.localStorage.setItem(PET_PREFS_STORAGE_KEY, JSON.stringify({ resting: true, offsetX: 0, offsetY: 0 }));
    renderPet();

    expect(screen.getByRole('button', { name: messages.pet.wakeButton })).toBeInTheDocument();

    act(() => {
      openYumiChat({ query: 'halo', mode: 'ask' });
    });

    const chatDialog = await screen.findByRole('dialog', { name: messages.pet.chatTitle });
    expect(screen.getByRole('button', { name: messages.pet.openButton })).toBeInTheDocument();
    await waitFor(() => {
      expect(askYumi).toHaveBeenCalledWith('halo', 'en');
    });
    expect(await within(chatDialog).findByText('xin chào')).toBeInTheDocument();
    expect(window.localStorage.getItem(PET_PREFS_STORAGE_KEY)).toContain('"resting":false');
  });

  it('wakes YumiPetLoader immediately when openYumiChat fires before the 900ms idle timer', async () => {
    askYumi.mockResolvedValueOnce({
      status: 'dictionary',
      mode: 'keyword',
      matches: [{ id: 'c-solwota', bi: 'solwota', vi: 'biển', en: 'ocean' }],
      sources: [],
    });

    const setTimeoutSpy = vi.spyOn(window, 'setTimeout');

    render(
      <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
        <YumiPetLoader />
      </NextIntlClientProvider>,
    );

    expect(screen.queryByRole('complementary', { name: messages.pet.regionLabel })).toBeNull();
    expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), 900);

    act(() => {
      openYumiChat({ query: 'solwota', mode: 'ask' });
    });

    const chatDialog = await screen.findByRole('dialog', { name: messages.pet.chatTitle });
    expect(screen.getByRole('complementary', { name: messages.pet.regionLabel })).toBeInTheDocument();
    await waitFor(() => {
      expect(askYumi).toHaveBeenCalledWith('solwota', 'en');
    });
    expect(await within(chatDialog).findByText('biển')).toBeInTheDocument();
  });

  it('wakes for follow-up questions and closes chat on navigation', async () => {
    askYumi
      .mockResolvedValueOnce({
        status: 'dictionary',
        mode: 'keyword',
        matches: [{ id: 'c-halo', bi: 'halo', vi: 'xin chào', en: 'hello' }],
        sources: [],
      })
      .mockResolvedValueOnce({
        status: 'dictionary',
        mode: 'keyword',
        matches: [{ id: 'c-tata', bi: 'tata', vi: 'tạm biệt', en: 'goodbye' }],
        sources: [],
      });

    currentPathname = '/session/abc-123';
    window.localStorage.setItem(PET_PREFS_STORAGE_KEY, JSON.stringify({ resting: false, offsetX: -900, offsetY: 0 }));
    const { rerender } = renderPet();

    expect(screen.getByRole('button', { name: messages.pet.wakeButton })).toBeInTheDocument();

    act(() => {
      openYumiChat({ query: 'halo', mode: 'ask' });
    });

    const chatDialog = await screen.findByRole('dialog', { name: messages.pet.chatTitle });
    expect(chatDialog).toHaveAttribute('data-side', 'left');
    expect(await within(chatDialog).findByText('xin chào')).toBeInTheDocument();

    act(() => {
      openYumiChat({ query: 'tata', mode: 'ask' });
    });
    expect(await within(chatDialog).findByText('tạm biệt')).toBeInTheDocument();
    expect(within(chatDialog).getByText('xin chào')).toBeInTheDocument();

    currentPathname = '/learn';
    rerender(
      <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
        <YumiPet />
      </NextIntlClientProvider>,
    );
    expect(screen.queryByRole('dialog', { name: messages.pet.chatTitle })).toBeNull();

    currentPathname = '/session/abc-123';
    rerender(
      <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
        <YumiPet />
      </NextIntlClientProvider>,
    );
    expect(screen.queryByRole('dialog', { name: messages.pet.chatTitle })).toBeNull();
  });

  it('maps all 7 poses but warms only click and drag poses, once, on mascot intent', () => {
    const preloadedSrcs: string[] = [];
    const OriginalImage = window.Image;
    class MockPreloadImage {
      decoding = '';
      set src(value: string) {
        preloadedSrcs.push(value);
      }
    }
    vi.stubGlobal('Image', MockPreloadImage);

    try {
      const { container } = renderPet();
      const trigger = screen.getByRole('button', { name: messages.pet.openButton });
      expect(preloadedSrcs).toEqual([]);
      fireEvent.pointerEnter(trigger);
      fireEvent.focus(trigger);
      expect(preloadedSrcs).toEqual([YUMI_POSE_ART_MAP.proud, YUMI_POSE_ART_MAP.flying]);

      act(() => {
        emitYumiReaction('listen');
      });
      expect(container.querySelector('.yumi-char')).toHaveAttribute('data-expression', 'listening');
      expect(container.querySelector('.yumi-char')).toHaveAttribute('data-pose-art', 'listen');
      expect(container.querySelector('.yumi-char-img')).toHaveAttribute('src', YUMI_POSE_ART_MAP.listen);
    } finally {
      vi.stubGlobal('Image', OriginalImage);
    }

    const cases = [
      { expression: 'idle', activity: 'perched', pose: 'wave' },
      { expression: 'idle', activity: 'walking', pose: 'wave' },
      { expression: 'happy', activity: 'petted', pose: 'proud' },
      { expression: 'excited', activity: 'celebrating', pose: 'proud' },
      { expression: 'curious', activity: 'perched', pose: 'curious' },
      { expression: 'listening', activity: 'perched', pose: 'listen' },
      { expression: 'excited', activity: 'flying', pose: 'flying' },
      { expression: 'shy', activity: 'perched', pose: 'shy' },
      { expression: 'sleepy', activity: 'sleeping', pose: 'sleepy' },
    ] as const;

    for (const item of cases) {
      const { container, unmount } = render(
        <YumiCharacter expression={item.expression} activity={item.activity} />,
      );
      const root = container.querySelector('.yumi-char');
      const img = container.querySelector('.yumi-char-img');
      expect(root).toHaveAttribute('aria-hidden', 'true');
      expect(root).toHaveAttribute('data-pose-art', item.pose);
      expect(img).toHaveAttribute('src', YUMI_POSE_ART_MAP[item.pose]);
      expect(img).toHaveAttribute('width', '512');
      expect(img).toHaveAttribute('height', '468');
      expect(img).toHaveAttribute('draggable', 'false');
      unmount();
    }
  });

  it('does not speculate on pose images when the visitor has enabled data saving', () => {
    const image = vi.spyOn(window, 'Image');
    const original = Object.getOwnPropertyDescriptor(navigator, 'connection');
    Object.defineProperty(navigator, 'connection', { configurable: true, value: { saveData: true } });
    try {
      renderPet();
      const trigger = screen.getByRole('button', { name: messages.pet.openButton });
      fireEvent.pointerEnter(trigger);
      fireEvent.focus(trigger);
      expect(image).not.toHaveBeenCalled();
    } finally {
      if (original) Object.defineProperty(navigator, 'connection', original);
      else Reflect.deleteProperty(navigator, 'connection');
    }
  });

  it('moves focus between the pet, bubble and chat in reading order', async () => {
    const { container } = renderPet();
    const mover = container.querySelector('.yumi-pet-mover');
    const trigger = screen.getByRole('button', { name: messages.pet.openButton });
    expect(mover).not.toBeNull();

    fireEvent.click(trigger);
    const bubble = screen.getByRole('dialog');
    expect(bubble).toHaveAttribute('aria-modal', 'false');
    expect(Boolean(mover!.compareDocumentPosition(bubble) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    const askButton = within(bubble).getByRole('button', { name: messages.pet.askYumiAction });
    expect(askButton).toHaveFocus();

    const petButton = within(bubble).getByRole('button', { name: messages.pet.petAction });
    petButton.focus();
    fireEvent.click(petButton);
    expect(petButton).toHaveFocus();

    fireEvent.click(askButton);
    const chatDialog = await screen.findByRole('dialog', { name: messages.pet.chatTitle });
    expect(Boolean(mover!.compareDocumentPosition(chatDialog) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    const chatHeading = within(chatDialog).getByRole('heading', { name: messages.pet.chatTitle });
    expect(chatHeading).toHaveAttribute('tabindex', '-1');
    expect(chatHeading).toHaveFocus();

    fireEvent.click(within(chatDialog).getByRole('button', { name: messages.pet.backToPet }));
    const reopenedBubble = screen.getByRole('dialog');
    expect(within(reopenedBubble).getByRole('button', { name: messages.pet.askYumiAction })).toHaveFocus();

    fireEvent.click(within(reopenedBubble).getByRole('button', { name: messages.pet.askYumiAction }));
    expect(await screen.findByRole('dialog', { name: messages.pet.chatTitle })).toBeInTheDocument();
    const backdrop = container.querySelector('.yumi-pet-chat-backdrop');
    expect(backdrop).not.toBeNull();
    fireEvent.pointerDown(backdrop!);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger).toHaveFocus();

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('button', { name: messages.pet.restAction }));
    const wakeButton = screen.getByRole('button', { name: messages.pet.wakeButton });
    expect(wakeButton).toHaveFocus();

    fireEvent.click(wakeButton);
    const wokeTrigger = screen.getByRole('button', { name: messages.pet.openButton });
    expect(wokeTrigger).toHaveFocus();
  });

  it('clears speech, notifications and the wake state on navigation', () => {
    vi.useFakeTimers();
    currentPathname = '/session/abc-123';
    const { container, rerender } = renderPet();

    fireEvent.click(screen.getByRole('button', { name: messages.pet.wakeButton }));
    act(() => {
      emitYumiReaction('celebrate', { phrase: 'Tankyu tumas!' });
    });
    expect(container.querySelector('.yumi-char')).toHaveAttribute('data-talking', 'true');
    expect(container.querySelector('.yumi-pet-whisper')).toBeInTheDocument();

    currentPathname = '/learn';
    rerender(
      <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
        <YumiPet />
      </NextIntlClientProvider>,
    );
    expect(container.querySelector('.yumi-char')).toHaveAttribute('data-talking', 'false');
    expect(container.querySelector('.yumi-pet-whisper')).toBeNull();

    currentPathname = '/session/abc-123';
    rerender(
      <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
        <YumiPet />
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole('button', { name: messages.pet.wakeButton })).toBeInTheDocument();
  });

  it('stops blinking as soon as chat opens', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const { container } = renderPet();
    const character = container.querySelector('.yumi-char');

    act(() => {
      vi.advanceTimersByTime(4510);
    });
    expect(character).toHaveAttribute('data-blinking', 'true');

    act(() => {
      openYumiChat({ mode: 'ask' });
    });
    expect(character).toHaveAttribute('data-blinking', 'false');

    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(character).toHaveAttribute('data-blinking', 'false');
  });

  it('keeps the pet in place after a drag on desktop and mobile', () => {
    // At 1280 × 800, subtract the 96px sprite and 16px on each side.
    mockViewport(1280, 800);
    const { container, unmount } = renderPet();
    const desktopTrigger = screen.getByRole('button', { name: messages.pet.openButton });
    const desktopMover = container.querySelector('.yumi-pet-mover');

    fireEvent.pointerDown(desktopTrigger, { pointerId: 10, button: 0, pointerType: 'mouse', clientX: 1200, clientY: 740 });
    fireEvent.pointerMove(desktopTrigger, { pointerId: 10, clientX: -3000, clientY: -3000 });
    expect(desktopMover).toHaveStyle({ transform: 'translate3d(-1152px, -672px, 0)' });
    fireEvent.pointerUp(desktopTrigger, { pointerId: 10, clientX: -3000, clientY: -3000 });
    expect(desktopMover).toHaveStyle({ transform: 'translate3d(-1152px, -672px, 0)' });
    expect(window.localStorage.getItem(PET_PREFS_STORAGE_KEY)).toContain('"offsetX":-1152');
    expect(window.localStorage.getItem(PET_PREFS_STORAGE_KEY)).toContain('"offsetY":-672');
    unmount();

    // On mobile the sprite shrinks to 78px.
    window.localStorage.clear();
    mockViewport(390, 844);
    const mobileRender = renderPet();
    const mobileTrigger = screen.getByRole('button', { name: messages.pet.openButton });
    const mobileMover = mobileRender.container.querySelector('.yumi-pet-mover');

    fireEvent.pointerDown(mobileTrigger, { pointerId: 11, button: 0, pointerType: 'touch', clientX: 350, clientY: 780 });
    fireEvent.pointerMove(mobileTrigger, { pointerId: 11, pointerType: 'touch', clientX: -500, clientY: 780 });
    expect(mobileMover).toHaveStyle({ transform: 'translate3d(-280px, 0px, 0)' });
    fireEvent.pointerUp(mobileTrigger, { pointerId: 11, pointerType: 'touch', clientX: -500, clientY: 780 });
    expect(window.localStorage.getItem(PET_PREFS_STORAGE_KEY)).toContain('"offsetX":-280');
  });

  it('handles each chat request once after the pet mounts', async () => {
    askYumi
      .mockResolvedValueOnce({
        status: 'dictionary',
        mode: 'keyword',
        matches: [{ id: 'c-solwota', bi: 'solwota', vi: 'biển', en: 'ocean' }],
        sources: [],
      })
      .mockResolvedValueOnce({
        status: 'dictionary',
        mode: 'keyword',
        matches: [{ id: 'c-halo', bi: 'halo', vi: 'xin chào', en: 'hello' }],
        sources: [],
      });

    const addSpy = vi.spyOn(window, 'addEventListener');
    const removeSpy = vi.spyOn(window, 'removeEventListener');
    const countEventCalls = (spy: { mock: { calls: unknown[][] } }) =>
      spy.mock.calls.filter(([type]) => type === YUMI_CHAT_OPEN_EVENT).length;

    render(
      <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
        <YumiPetLoader />
      </NextIntlClientProvider>,
    );

    expect(countEventCalls(addSpy)).toBe(1);
    expect(countEventCalls(removeSpy)).toBe(0);

    act(() => {
      openYumiChat({ query: 'solwota', mode: 'ask' });
    });

    const chatDialog = await screen.findByRole('dialog', { name: messages.pet.chatTitle });
    expect(await within(chatDialog).findByText('biển')).toBeInTheDocument();

    // After mount, only YumiPet should handle the event.
    await waitFor(() => {
      expect(countEventCalls(addSpy)).toBe(2);
      expect(countEventCalls(removeSpy)).toBe(1);
    });

    act(() => {
      openYumiChat({ query: 'halo', mode: 'ask' });
    });
    expect(await within(chatDialog).findByText('xin chào')).toBeInTheDocument();
  });

  it('updates YumiPetChat fullPageHref dynamically when the learner submits a newer query', async () => {
    askYumi
      .mockResolvedValueOnce({
        status: 'dictionary',
        mode: 'keyword',
        matches: [{ id: 'c-halo', bi: 'halo', vi: 'xin chào', en: 'hello' }],
        sources: [],
      })
      .mockResolvedValueOnce({
        status: 'dictionary',
        mode: 'keyword',
        matches: [{ id: 'c-solwota', bi: 'solwota', vi: 'biển', en: 'ocean' }],
        sources: [],
      });

    renderPet();
    fireEvent.click(screen.getByRole('button', { name: messages.pet.openButton }));
    fireEvent.click(screen.getByRole('button', { name: messages.pet.askYumiAction }));

    const chatDialog = await screen.findByRole('dialog', { name: messages.pet.chatTitle });
    const expandLink = within(chatDialog).getByRole('link', { name: messages.pet.expandAssistant });
    expect(expandLink).toHaveAttribute('href', '/assistant');

    const input = within(chatDialog).getByRole('textbox', { name: messages.assistant.question });
    fireEvent.change(input, { target: { value: 'halo' } });
    fireEvent.click(within(chatDialog).getByRole('button', { name: messages.assistant.send }));
    await waitFor(() => {
      expect(expandLink).toHaveAttribute('href', '/assistant?q=halo');
    });

    fireEvent.change(input, { target: { value: 'solwota' } });
    fireEvent.click(within(chatDialog).getByRole('button', { name: messages.assistant.send }));
    await waitFor(() => {
      expect(expandLink).toHaveAttribute('href', '/assistant?q=solwota');
    });
  });
});
