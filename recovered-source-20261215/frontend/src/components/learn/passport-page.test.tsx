// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import messages from '@/i18n/messages/vi.json';
import { PassportPage } from './passport-page';

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...props }: { href: string; children: ReactNode; [key: string]: unknown }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

vi.mock('@/features/auth/hooks', () => ({
  useCurrentUser: () => ({ data: { active_course_id: 'course-1' } }),
}));

vi.mock('@/features/learn/hooks', () => ({
  localized: (value: { vi?: string; en?: string } | undefined, locale: string) =>
    (locale === 'en' ? value?.en ?? value?.vi : value?.vi ?? value?.en) ?? '',
  useLearningPath: () => ({
    path: {
      isError: false,
      refetch: vi.fn(),
      data: {
        course: { id: 'course-1', title: { vi: 'Tiếng Việt → Bislama' } },
        units: [
          {
            id: 'unit-1',
            position: 1,
            title: { vi: 'Chào hỏi' },
            description: { vi: 'Lời chào cơ bản' },
            lessons: [
              { id: 'lesson-1', position: 1, title: { vi: 'Bài 1' }, concept_count: 3, has_tip: true },
              { id: 'lesson-2', position: 2, title: { vi: 'Bài 2' }, concept_count: 3, has_tip: false },
            ],
          },
          {
            id: 'unit-2',
            position: 2,
            title: { vi: 'Ăn uống' },
            lessons: [
              { id: 'lesson-3', position: 1, title: { vi: 'Bài 3' }, concept_count: 3, has_tip: false },
            ],
          },
        ],
      },
    },
    completions: {
      isError: false,
      refetch: vi.fn(),
      data: [{ lesson_id: 'lesson-1', times_completed: 1 }],
    },
  }),
}));

afterEach(cleanup);

it('renders progress meters and consistent status badges for each passport unit', () => {
  render(
    <NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
      <PassportPage />
    </NextIntlClientProvider>,
  );

  expect(screen.getByText('0/2 dấu')).toBeVisible();
  expect(screen.getByText('1/2 bài đã xong')).toBeVisible();
  expect(screen.getByText('0/1 bài đã xong')).toBeVisible();

  const meters = screen.getAllByRole('progressbar');
  expect(meters).toHaveLength(2);
  expect(meters[0]).toHaveAttribute('value', '1');
  expect(meters[0]).toHaveAttribute('max', '2');
  expect(meters[1]).toHaveAttribute('value', '0');
  expect(meters[1]).toHaveAttribute('max', '1');

  expect(screen.getByText('Đang mở')).toHaveClass('yumi-badge-open');
  expect(screen.getByText('Chưa mở')).toHaveClass('yumi-badge-locked');
});
