// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { getLandingNotebookEntries } from '@/features/content/samples';
import messages from '@/i18n/messages/en.json';
import { WordNotebook } from './word-notebook';

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: { href: { pathname: string; query: { q: string } }; children: ReactNode }) => (
    <a href={`${href.pathname}?${new URLSearchParams(href.query)}`}>{children}</a>
  ),
}));

const book = messages.landing.notebook;
const labels = { ...book, bi: messages.landing.entryBislama, vi: messages.landing.entryVietnamese };
const cards = getLandingNotebookEntries().map((entry) => ({
  ...entry, lookup: messages.landing.entryLookup.replace('{word}', entry.bi),
}));

afterEach(cleanup);

function mount() {
  render(<WordNotebook cards={cards} labels={labels} />);
  return within(screen.getByRole('region', { name: book.title }));
}

it('keeps the meaning out of the page and announcement until the learner checks it', async () => {
  const user = userEvent.setup();
  const ui = mount();
  const mode = ui.getByRole('button', { name: book.recall });
  await user.click(mode);
  expect(ui.queryByText(cards[0].vi)).not.toBeInTheDocument();
  expect(ui.getByRole('status')).not.toHaveTextContent(cards[0].vi);
  await user.tab();
  expect(ui.getByRole('button', { name: book.reveal })).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(ui.getByRole('status')).toHaveTextContent(cards[0].vi);
  expect(ui.getByRole('button', { name: book.hide + ': ' + cards[0].vi })).toHaveFocus();
  await user.keyboard('{ArrowRight}');
  expect(ui.getByRole('button', { name: book.reveal })).toHaveFocus();
  expect(ui.getByRole('status')).toHaveTextContent(cards[1].bi);
  expect(ui.queryByText(cards[1].vi)).not.toBeInTheDocument();
  const href = ui.getByRole('link').getAttribute('href')!;
  expect(new URL(href, 'https://localhost').searchParams.get('q')).toBe(cards[1].bi);
});

it('supports Home/End, wraparound and unmodified keys only inside the book', () => {
  const ui = mount();
  const next = ui.getByRole('button', { name: book.next });
  const status = ui.getByRole('status');
  fireEvent.keyDown(next, { key: 'End' });
  expect(status).toHaveTextContent(cards.at(-1)!.bi);
  fireEvent.keyDown(next, { key: 'ArrowLeft', altKey: true });
  expect(status).toHaveTextContent(cards.at(-1)!.bi);
  fireEvent.click(next);
  expect(status).toHaveTextContent(cards[0].bi);
  fireEvent.keyDown(next, { key: 'ArrowLeft' });
  expect(status).toHaveTextContent(cards.at(-1)!.bi);
  fireEvent.keyDown(next, { key: 'Home' });
  expect(status).toHaveTextContent(cards[0].bi);
});

it('only flips on a deliberate horizontal touch gesture, never on a control', () => {
  const ui = mount();
  const status = ui.getByRole('status');
  const surface = ui.getAllByText(cards[0].bi)[0];
  const start = { pointerId: 1, isPrimary: true, pointerType: 'touch', clientX: 190, clientY: 110 };
  fireEvent.pointerDown(surface, start);
  fireEvent.pointerUp(surface, { ...start, clientX: 110, clientY: 220 });
  expect(status).toHaveTextContent(cards[0].bi);
  const lookup = ui.getByRole('link');
  fireEvent.pointerDown(lookup, start);
  fireEvent.pointerUp(lookup, { ...start, clientX: 90 });
  expect(status).toHaveTextContent(cards[0].bi);
  fireEvent.pointerDown(surface, start);
  fireEvent.pointerUp(surface, { ...start, clientX: 90 });
  expect(status).toHaveTextContent(cards[1].bi);
});
