// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CoursePath } from '@/features/learn/hooks';
import { lessonStates } from '@/features/learn/unlocks';
import messages from '@/i18n/messages/vi.json';
import { IslandJourneyMap, type JourneyLesson } from './island-journey-map';
import { CurriculumGrid } from './curriculum-grid';

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, prefetch, ...props }: { href: string; children: ReactNode; prefetch?: boolean }) => {
    void prefetch;
    return <a href={href} {...props}>{children}</a>;
  },
}));

const units: CoursePath['units'] = [
  { id: 'a', position: 1, title: { vi: 'Chào hỏi' }, lessons: [
    { id: 'hello', position: 1, title: { vi: 'Xin chào' }, concept_count: 4, has_tip: false },
    { id: 'well', position: 2, title: { vi: 'Bạn khỏe không?' }, concept_count: 5, has_tip: false },
  ] },
  { id: 'b', position: 2, title: { vi: 'Nhà cửa' }, lessons: [
    { id: 'food', position: 1, title: { vi: 'Ăn uống' }, concept_count: 6, has_tip: false },
  ] },
];

function map(completed: string[], courseUnits = units) {
  const states = lessonStates(courseUnits, completed);
  const lessons: JourneyLesson[] = courseUnits.flatMap((unit) =>
    unit.lessons.map((lesson) => ({ lesson, unit, state: states.get(lesson.id)! })),
  ).map((entry, i) => ({ ...entry, number: i + 1 }));
  const percent = lessons.length ? Math.round(completed.length * 100 / lessons.length) : 0;
  return render(<NextIntlClientProvider locale="vi" messages={messages} timeZone="UTC">
    <IslandJourneyMap lessons={lessons} percentComplete={percent} locale="vi" />
    <CurriculumGrid courseTitle={{ vi: 'Tiếng Bislama' }} units={courseUnits} lessons={lessons}
      activeUnitId={lessons.find((item) => item.state === 'available')?.unit.id ?? null} locale="vi" />
  </NextIntlClientProvider>);
}

afterEach(cleanup);

describe('IslandJourneyMap', () => {
  it.each([0, 1, 2, 3])('agrees with every course row after %i confirmed lessons', (count) => {
    const ids = ['hello', 'well', 'food'];
    const { container } = map(ids.slice(0, count));
    const stops = container.querySelectorAll('.yumi-map-stops > *');
    expect(stops).toHaveLength(3);
    expect(container.querySelectorAll('.yumi-map-stops [aria-current="step"]')).toHaveLength(count === 3 ? 0 : 1);
    expect(container.querySelectorAll('.yumi-map-stops [href*="expedition"]')).toHaveLength(0);
    expect(screen.getByText(`Hoàn thành ${Math.round(count * 100 / 3)}%`)).toBeVisible();
    stops.forEach((element, i) => {
      const status = i < count ? 'done' : i === count ? 'available' : 'locked';
      const row = container.querySelector(`[data-lesson-row="${i + 1}"] .lesson-card`);
      expect(element).toHaveAttribute('data-lesson-stop', String(i + 1));
      expect(element).toHaveAttribute('data-state', status);
      expect(element).toHaveTextContent('Bài 0' + (i + 1));
      expect(element).toHaveTextContent(i === 2 ? 'Chương 2' : 'Chương 1');
      expect(element).toHaveTextContent(['Xin chào', 'Bạn khỏe không?', 'Ăn uống'][i]);
      expect(element.getAttribute('href')).toBe(row?.getAttribute('href'));
      if (status === 'locked') {
        expect(element).toBeDisabled();
        expect(element).not.toHaveAttribute('href');
      } else {
        expect(element).toHaveAttribute('href', '/lesson/' + ids[i]);
        if (element instanceof HTMLElement) element.focus();
        expect(element).toHaveFocus();
      }
      if (i === count) expect(element).toHaveAttribute('aria-current', 'step');
    });
    expect(container.querySelectorAll('[data-unit-prerequisite="2"]')).toHaveLength(count < 2 ? 1 : 0);
  });

  it('preserves replay without granting a second new lesson across a gap', () => {
    const { container } = map(['food']);
    const stops = container.querySelectorAll('[data-lesson-stop]');
    expect(stops[0]).toHaveAttribute('aria-current', 'step');
    expect(stops[1]).toBeDisabled();
    expect(stops[2]).toHaveAttribute('href', '/lesson/food');
    expect(stops[2]).toHaveAttribute('data-state', 'done');
  });

  it('does not drop late lessons or reuse the first five positions of the scenery', () => {
    const expanded = Array.from({ length: 7 }, (_, i) => ({
      ...units[1], id: 'unit' + i, position: i + 1, lessons: [{ ...units[1].lessons[0], id: 'lesson' + i }],
    }));
    const { container } = map(expanded.slice(0, 5).map((unit) => unit.lessons[0].id), expanded);
    expect(container.querySelectorAll('[data-lesson-stop]')).toHaveLength(7);
    expect(container.querySelector('[aria-current="step"]')).toHaveAttribute('href', '/lesson/lesson5');
    expect(container.querySelector('[data-lesson-stop="7"]')).toBeDisabled();
  });

  it('does not create fictitious stages for an empty course', () => {
    const { container } = map([], []);
    expect(container.querySelector('.yumi-map-frame')).toBeNull();
    expect(screen.getByText('Khóa học này chưa có bài học.')).toBeVisible();
  });
});
