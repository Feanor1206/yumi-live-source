// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { sampleUnits } from '@/features/curriculum/seed';
import { Conversation } from './conversation';

afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

it('teaches only exact safe turns, gives feedback on a miss, reveals the transcript then tests recall', () => {
  vi.stubEnv('NEXT_PUBLIC_API_MOCK', 'true');
  const units = sampleUnits();
  render(<Conversation locale="vi" units={units} />);
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  const fromSeed = new Set(units.flatMap((u) => u.cards.map((c) => c.bi)));
  const verifyProvenance = () => {
    for (const element of document.querySelectorAll('[lang="bi"]')) {
      expect(fromSeed.has(element.textContent ?? '')).toBe(true);
    }
  };
  verifyProvenance();
  press('lukim yu');
  expect(screen.getByRole('status')).toHaveTextContent('hẹn gặp lại');
  expect(screen.queryByRole('button', { name: 'Tiếp tục' })).toBeNull();
  for (const [index, line] of ['gud moning', 'mi oraet', 'lukim yu'].entries()) {
    press(line);
    verifyProvenance();
    press(index === 2 ? 'Xem hội thoại' : 'Tiếp tục');
  }
  expect(document.querySelectorAll('ol [lang="bi"]')).toHaveLength(6);
  verifyProvenance();
  press('Thử nhớ lại');
  expect(screen.getByText('chào buổi sáng')).toBeVisible();
  press('gud moning');
  expect(screen.getByRole('status')).toHaveTextContent('chào buổi sáng');
  press('Thử lại hội thoại');
  expect(screen.getByText('halo')).toBeVisible();
});

it('does not substitute a missing dialogue turn with another item', () => {
  vi.stubEnv('NEXT_PUBLIC_API_MOCK', 'true');
  const units = sampleUnits();
  units[0].cards.shift();
  render(<Conversation locale="en" units={units} />);
  expect(screen.queryByRole('button')).toBeNull();
});

it('switches to a café scenario with distinct meal, water and thanks intents, then resets both scenes', () => {
  vi.stubEnv('NEXT_PUBLIC_API_MOCK', 'true');
  const units = sampleUnits();
  render(<Conversation units={units} locale="vi" />);
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  press('lukim yu');
  press('Ở quán ăn');
  expect(screen.getByText('Người phục vụ đưa thực đơn.')).toBeVisible();
  expect(screen.getByRole('status', { hidden: true })).toBeEmptyDOMElement();
  const lines = ['mi wantem kakae', 'mi wantem dring wota', 'tankyu tumas'];
  const tasks = ['Nói rằng bạn muốn ăn.', 'Nói rằng bạn muốn uống nước.', 'Cảm ơn người phục vụ.'];
  for (const [index, line] of lines.entries()) {
    expect(screen.getByText(tasks[index])).toBeVisible();
    press(line);
    press(index === 2 ? 'Xem hội thoại' : 'Tiếp tục');
  }
  expect([...document.querySelectorAll('ol [lang="bi"]')].map((node) => node.textContent)).toEqual(lines);
  expect(screen.getByText('Người phục vụ đặt nước lên bàn.')).toBeVisible();
  press('Thử nhớ lại');
  expect(screen.getByText('tôi muốn uống nước')).toBeVisible();
  press('Chào hỏi');
  expect(screen.getByText('halo')).toBeVisible();
  expect(screen.queryByText(tasks[0])).toBeNull();
});

it('localizes silent directions, and never offers an incomplete café scene', () => {
  vi.stubEnv('NEXT_PUBLIC_API_MOCK', 'true');
  const units = sampleUnits();
  const { unmount } = render(<Conversation units={units} locale="en" />);
  fireEvent.click(screen.getByRole('button', { name: 'At a café' }));
  expect(screen.getByText('The server hands you a menu.')).toBeVisible();
  expect(document.querySelector('[lang="bi"]')?.textContent).not.toBe('The server hands you a menu.');
  unmount();
  units[2].cards = units[2].cards.filter((card) => card.id !== 'food.want_eat');
  render(<Conversation units={units} locale="en" />);
  expect(screen.queryByRole('button', { name: 'At a café' })).toBeNull();
});
