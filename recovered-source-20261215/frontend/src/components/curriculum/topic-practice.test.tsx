// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { sampleUnits } from '@/features/curriculum/seed';
import { TopicPractice } from './topic-practice';

afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

it('reveals one answer, defers misses, recalls in reverse and restarts without saving progress', () => {
  vi.stubEnv('NEXT_PUBLIC_API_MOCK', 'true');
  const units = sampleUnits();
  const first = units[0].cards[0];
  render(<TopicPractice units={units} locale="vi" />);
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  expect(screen.getByText(first.bi)).toBeVisible();
  expect(screen.queryByText(first.vi)).not.toBeInTheDocument();
  for (const [index, card] of units.flatMap((unit) => unit.cards).entries()) {
    expect(screen.getByText(card.bi)).toBeVisible();
    press('Xem nghĩa');
    expect(screen.getByText(card.vi)).toBeVisible();
    press(index === 1 ? 'Cần ôn' : 'Đã nhớ');
  }
  expect(screen.getByText(units[0].cards[1].vi)).toBeVisible();
  expect(screen.queryByText(units[0].cards[1].bi)).not.toBeInTheDocument();
  press('Xem đáp án');
  press('Cần ôn');
  for (const unit of units) {
    expect(screen.getByText(unit.cards[0].vi)).toBeVisible();
    press('Xem đáp án');
    press('Đã nhớ');
  }
  press('Ôn lại 1 thẻ');
  expect(screen.getByText(units[0].cards[1].vi)).toBeVisible();
  press('Xem đáp án');
  press('Đã nhớ');
  press('Học lại từ đầu');
  expect(screen.getByText(first.bi)).toBeVisible();
  expect(screen.queryByText(first.vi)).not.toBeInTheDocument();
});

it('uses English controls and disables credit-free practice without safe content', () => {
  vi.stubEnv('NEXT_PUBLIC_API_MOCK', 'true');
  const { unmount } = render(<TopicPractice units={sampleUnits()} locale="en" />);
  expect(screen.getByRole('button', { name: 'Show meaning' })).toBeVisible();
  unmount();
  render(<TopicPractice units={[]} locale="en" />);
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});
