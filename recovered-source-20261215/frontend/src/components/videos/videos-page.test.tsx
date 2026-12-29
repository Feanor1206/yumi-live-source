// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { currentUserKey } from '@/features/auth/hooks';
import { CURATED_BISLAMA_VIDEOS } from '@/features/videos/catalog';
import { readVideoLibrarySnapshot } from '@/features/videos/storage';
import enMessages from '@/i18n/messages/en.json';
import viMessages from '@/i18n/messages/vi.json';
import type { AppLocale } from '@/i18n/routing';
import { VideosPage } from './videos-page';

const mocks = vi.hoisted(() => ({
  playChime: vi.fn(),
  recordDailyQuestProgress: vi.fn(),
  openYumiChat: vi.fn(),
}));

vi.mock('@/i18n/navigation', () => ({
  Link: ({
    href,
    children,
    prefetch: _prefetch,
    ...props
  }: {
    href: string;
    children: ReactNode;
    prefetch?: boolean;
    [key: string]: unknown;
  }) => {
    void _prefetch;
    return <a href={href} {...props}>{children}</a>;
  },
}));

vi.mock('@/features/audio/tactile-chimes', () => ({
  playChime: mocks.playChime,
}));

vi.mock('@/features/learn/daily-quests', () => ({
  recordDailyQuestProgress: mocks.recordDailyQuestProgress,
}));

vi.mock('@/features/yumi/pet-events', () => ({
  openYumiChat: mocks.openYumiChat,
}));

function renderVideosPage(locale: AppLocale = 'vi', signedInUserId?: string) {
  const messages = locale === 'en' ? enMessages : viMessages;
  const page = <VideosPage locale={locale} />;

  if (signedInUserId) {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    queryClient.setQueryData(currentUserKey, {
      id: signedInUserId,
      email: 'learner@example.com',
      display_name: 'Hoang',
      roles: ['learner'],
      active_course_id: null,
    });
    return render(
      <QueryClientProvider client={queryClient}>
        <NextIntlClientProvider messages={messages} locale={locale} timeZone="UTC">
          {page}
        </NextIntlClientProvider>
      </QueryClientProvider>,
    );
  }

  return render(
    <NextIntlClientProvider messages={messages} locale={locale} timeZone="UTC">
      {page}
    </NextIntlClientProvider>,
  );
}

describe('VideosPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    mocks.playChime.mockReset();
    mocks.recordDailyQuestProgress.mockReset();
    mocks.openYumiChat.mockReset();
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it('renders all curated videos, privacy facade, GlossableText vocab, and Yumi/YouTube links', () => {
    renderVideosPage('vi');

    expect(screen.getByRole('heading', { level: 1, name: 'Video Bislama' })).toBeVisible();
    expect(screen.getAllByRole('article')).toHaveLength(CURATED_BISLAMA_VIDEOS.length);

    expect(document.querySelector('iframe')).toBeNull();
    expect(screen.getByText(/youtube-nocookie/)).toBeVisible();

    const searchInput = screen.getByLabelText('Tìm video');
    expect(searchInput).toHaveAttribute('type', 'search');
    expect(searchInput).toHaveAttribute('data-shortcut-search', 'true');

    const watchLink = screen.getByRole('link', { name: 'Mở trên YouTube' });
    expect(watchLink).toHaveAttribute('href', 'https://www.youtube.com/watch?v=rmvsIviezrg');
    expect(watchLink).toHaveAttribute('target', '_blank');
    expect(watchLink).toHaveAttribute('rel', 'noopener noreferrer');

    const askLink = screen.getByRole('link', { name: 'Hỏi Yumi' });
    expect(askLink).toHaveAttribute('href', '/assistant?q=halo');

    const companion = screen.getByRole('complementary', { name: 'Từ vựng liên quan' });
    const haloTrigger = within(companion).getByRole('button', { name: 'halo' });
    fireEvent.click(haloTrigger);
    expect(within(companion).getByRole('dialog', { name: /halo/ })).toBeVisible();
  });

  it('filters by topic, level, duration, and search query, with empty-state reset', () => {
    renderVideosPage('vi');

    fireEvent.click(screen.getByRole('button', { name: /Người bản xứ/ }));
    expect(screen.getAllByRole('article')).toHaveLength(3);

    // All three native-speaker videos are B1, so the A1 filter should leave no matches.
    fireEvent.change(screen.getByLabelText('Trình độ'), { target: { value: 'a1' } });
    expect(screen.queryAllByRole('article')).toHaveLength(0);
    expect(screen.getByText('Chưa có video nào khớp bộ lọc')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Đặt lại bộ lọc' }));
    expect(screen.getAllByRole('article')).toHaveLength(CURATED_BISLAMA_VIDEOS.length);

    fireEvent.change(screen.getByLabelText('Thời lượng'), { target: { value: 'long' } });
    expect(screen.getAllByRole('article')).toHaveLength(2);

    fireEvent.change(screen.getByLabelText('Thời lượng'), { target: { value: 'all' } });
    fireEvent.change(screen.getByLabelText('Tìm video'), { target: { value: 'wikitongues' } });
    expect(screen.getAllByRole('article')).toHaveLength(2);
    expect(screen.getByText('2 video')).toBeVisible();
  });

  it('mounts youtube-nocookie iframe on Play, logs audio quest + watched state, and resets on switch', () => {
    renderVideosPage('vi', 'user-42');

    const firstVideo = CURATED_BISLAMA_VIDEOS[0];
    const playButton = screen.getByRole('button', {
      name: `Phát video: ${firstVideo.title}`,
    });
    fireEvent.click(playButton);

    const iframe = document.querySelector('iframe');
    expect(iframe).not.toBeNull();
    expect(iframe).toHaveAttribute(
      'src',
      `https://www.youtube-nocookie.com/embed/${firstVideo.id}?rel=0&modestbranding=1&cc_load_policy=1&hl=vi&autoplay=1`,
    );
    expect(iframe).toHaveAttribute('title', firstVideo.title);
    expect(iframe).toHaveAttribute('referrerpolicy', 'strict-origin-when-cross-origin');

    expect(mocks.recordDailyQuestProgress).toHaveBeenCalledTimes(1);
    expect(mocks.recordDailyQuestProgress).toHaveBeenCalledWith('audio', 'user-42');
    expect(mocks.playChime).toHaveBeenCalledWith('tileTap');
    expect(readVideoLibrarySnapshot().watchedIds).toContain(firstVideo.id);

    const nativeCard = screen.getByRole('button', { name: /^Toukala speaking Bislama/ });
    fireEvent.click(nativeCard);
    expect(document.querySelector('iframe')).toBeNull();
    expect(
      screen.getByRole('button', {
        name: /Phát video: Toukala speaking Bislama/,
      }),
    ).toBeVisible();
  });

  it('rejects invalid URLs, previews & adds a custom YouTube video, and allows deleting it', () => {
    renderVideosPage('vi');

    fireEvent.click(screen.getByRole('button', { name: 'Thêm video YouTube' }));
    const urlInput = screen.getByLabelText('Liên kết hoặc mã YouTube');
    const titleInput = screen.getByLabelText('Tiêu đề video');

    fireEvent.change(urlInput, { target: { value: 'https://example.com/not-youtube' } });
    fireEvent.change(titleInput, { target: { value: 'Test video' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu vào thư viện' }));

    expect(screen.getByRole('alert')).toHaveTextContent(/Liên kết YouTube chưa hợp lệ/);
    expect(screen.getAllByRole('article')).toHaveLength(CURATED_BISLAMA_VIDEOS.length);

    fireEvent.change(urlInput, { target: { value: 'https://youtu.be/R2P7pqWHvyQ' } });
    expect(screen.getByText('R2P7pqWHvyQ')).toBeVisible();
    const previewImg = document.querySelector('.videos-custom-preview img');
    expect(previewImg).toHaveAttribute('src', 'https://i.ytimg.com/vi/R2P7pqWHvyQ/hqdefault.jpg');

    fireEvent.change(titleInput, { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu vào thư viện' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Nhập tiêu đề/);

    fireEvent.change(titleInput, { target: { value: 'BISLAMA: 001 What is Bislama?' } });
    fireEvent.change(screen.getByLabelText('Tên kênh (tùy chọn)'), {
      target: { value: 'Josh Snape' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu vào thư viện' }));

    expect(mocks.playChime).toHaveBeenCalledWith('correct');
    expect(screen.queryByRole('heading', { name: 'Thêm video YouTube tiếng Bislama' })).toBeNull();
    expect(screen.getAllByRole('article')).toHaveLength(CURATED_BISLAMA_VIDEOS.length + 1);
    expect(
      screen.getByRole('heading', { level: 2, name: 'BISLAMA: 001 What is Bislama?' }),
    ).toBeVisible();

    const deleteBtn = screen.getByRole('button', {
      name: 'Xóa video đã thêm: BISLAMA: 001 What is Bislama?',
    });
    fireEvent.click(deleteBtn);

    expect(screen.getAllByRole('article')).toHaveLength(CURATED_BISLAMA_VIDEOS.length);
    expect(readVideoLibrarySnapshot().customVideos).toHaveLength(0);
  });

  it('saves per-video personal notes and bookmarks with Saved topic filtering', () => {
    renderVideosPage('vi');

    const firstVideo = CURATED_BISLAMA_VIDEOS[0];
    const notesBox = screen.getByLabelText('Ghi chú cá nhân');
    fireEvent.change(notesBox, { target: { value: 'halo = xin chao, gud moning = chao buoi sang' } });

    expect(screen.getByText('Đã lưu ghi chú')).toBeVisible();
    expect(readVideoLibrarySnapshot().notes[firstVideo.id]).toBe(
      'halo = xin chao, gud moning = chao buoi sang',
    );

    // Notes belong to the selected video.
    fireEvent.click(screen.getByRole('button', { name: /^Toukala speaking Bislama/ }));
    expect(screen.getByLabelText('Ghi chú cá nhân')).toHaveValue('');

    fireEvent.click(screen.getByRole('button', { name: /^Learning Bislama: Common Greetings/ }));
    expect(screen.getByLabelText('Ghi chú cá nhân')).toHaveValue(
      'halo = xin chao, gud moning = chao buoi sang',
    );

    const saveBtn = screen.getByRole('button', { name: 'Lưu video' });
    fireEvent.click(saveBtn);
    expect(screen.getByRole('button', { name: 'Đã lưu', pressed: true })).toBeVisible();
    expect(readVideoLibrarySnapshot().savedIds).toContain(firstVideo.id);

    const topicGroup = screen.getByRole('group', { name: 'Lọc theo chủ đề' });
    fireEvent.click(within(topicGroup).getByRole('button', { name: /Đã lưu/ }));
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByText('1 video')).toBeVisible();
  });

  it('falls back when a thumbnail fails and uses English player controls', () => {
    renderVideosPage('en');

    const facadeImg = document.querySelector('.videos-facade img');
    expect(facadeImg).not.toBeNull();
    if (facadeImg) {
      fireEvent.error(facadeImg);
    }
    expect(document.querySelector('.videos-facade img')).toBeNull();
    expect(document.querySelector('.videos-facade .videos-thumb-fallback')).not.toBeNull();

    const firstVideo = CURATED_BISLAMA_VIDEOS[0];
    fireEvent.click(screen.getByRole('button', { name: `Play video: ${firstVideo.title}` }));
    const iframe = document.querySelector('iframe');
    expect(iframe).toHaveAttribute(
      'src',
      `https://www.youtube-nocookie.com/embed/${firstVideo.id}?rel=0&modestbranding=1&cc_load_policy=1&hl=en&autoplay=1`,
    );
  });
});
