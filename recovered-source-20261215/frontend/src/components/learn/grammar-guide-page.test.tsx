// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import messages from '@/i18n/messages/vi.json';
import { GrammarGuidePage } from './grammar-guide-page';

const mocks = vi.hoisted(() => ({
  playChime: vi.fn(),
}));

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, prefetch: _prefetch, ...props }: { href: string; children: ReactNode; prefetch?: boolean; [key: string]: unknown }) => {
    void _prefetch;
    return <a href={href} {...props}>{children}</a>;
  },
}));

vi.mock('@/features/audio/tactile-chimes', () => ({
  playChime: mocks.playChime,
}));

describe('GrammarGuidePage', () => {
  beforeEach(() => {
    mocks.playChime.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('filters the eight grammar patterns and grades practice answers', () => {
    render(
      <NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
        <GrammarGuidePage />
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('heading', { name: 'Ngữ pháp & Mẫu câu Bislama' })).toBeVisible();
    expect(screen.getAllByRole('article')).toHaveLength(8);

    fireEvent.click(screen.getByRole('button', { name: /Trợ từ/ }));
    expect(screen.getAllByRole('article')).toHaveLength(3);

    const blongCard = document.getElementById('blong');
    expect(blongCard).not.toBeNull();
    if (!blongCard) return;

    fireEvent.click(within(blongCard).getByRole('button', { name: /Chủ sở hữu đứng trước/ }));
    expect(within(blongCard).getByText(/Chưa khớp/)).toBeVisible();
    expect(mocks.playChime).toHaveBeenCalledWith('incorrect');

    fireEvent.click(within(blongCard).getByRole('button', { name: /Vật sở hữu/ }));
    expect(within(blongCard).getByText(/Chính xác!/)).toBeVisible();
    expect(mocks.playChime).toHaveBeenCalledWith('correct');

    expect(within(blongCard).getAllByText('0.75×').length).toBeGreaterThanOrEqual(1);
    expect(within(blongCard).getByRole('link', { name: /Luyện ghép câu/ })).toHaveAttribute('href', '/play/builder');
    expect(within(blongCard).getByRole('link', { name: /Luyện điền từ/ })).toHaveAttribute('href', '/play/cloze');
  });
});
