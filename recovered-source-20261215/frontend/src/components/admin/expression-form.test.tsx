// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, expect, it, vi } from 'vitest';
import type { Expression } from '@/features/admin/content';
import messages from '@/i18n/messages/en.json';
import { ExpressionForm } from './expression-form';

const deleteExpression = vi.fn();

vi.mock('@/features/admin/content', () => ({
  cms: {
    createExpression: vi.fn(),
    updateExpression: vi.fn(),
    deleteExpression: (...args: unknown[]) => deleteExpression(...args),
    attachAudio: vi.fn(),
  },
  useCmsSave: (send: (...args: unknown[]) => Promise<unknown>) => ({
    mutate: (input: unknown) => void send(input),
    isPending: false,
    isError: false,
    isSuccess: false,
  }),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const expression: Expression = {
  id: 'expr-1',
  concept_id: 'concept-1',
  lang: 'bi',
  text: 'halo',
  is_primary: true,
  accepted_variants: [],
  tokens: null,
  register: 'neutral',
  notes: null,
  audio: [],
};

it('renders an accessible alertdialog for expression deletion and closes on Escape', () => {
  render(
    <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
      <ExpressionForm conceptId="concept-1" expression={expression} editable />
    </NextIntlClientProvider>,
  );

  fireEvent.click(screen.getByRole('button', { name: 'Delete expression' }));
  const dialog = screen.getByRole('alertdialog', { name: 'Delete expression' });
  expect(dialog).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Go back' })).toHaveFocus();

  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(screen.getByRole('button', { name: 'Delete expression' })).toHaveFocus();

  fireEvent.click(screen.getByRole('button', { name: 'Delete expression' }));
  fireEvent.click(screen.getByRole('button', { name: 'Confirm deletion' }));
  expect(deleteExpression).toHaveBeenCalledWith('expr-1');
});
