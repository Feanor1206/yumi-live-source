// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { expect, it } from 'vitest';
import messages from '@/i18n/messages/vi.json';
import type { Exercise } from '@/player/store';
import { ResultFeedback } from './result-feedback';

it('shows the correct matches for only the items the learner missed', () => {
  const item: Exercise = {
    exercise_id: 'match', type: 'match_pairs', skill: 'recognize', concept_ids: [],
    prompt_lang: 'bi', answer_lang: 'vi', requeued: false,
    left_items: [{ item_id: 'hello', text: 'halo' }, { item_id: 'thanks', text: 'tankyu tumas' }],
    right_items: [{ item_id: 'hello-vi', text: 'xin chào' }, { item_id: 'thanks-vi', text: 'cảm ơn nhiều' }],
  };
  const right = { left_id: 'hello', right_id: 'hello-vi' };
  const missed = { left_id: 'thanks', right_id: 'thanks-vi' };

  render(<NextIntlClientProvider messages={messages} locale="vi" timeZone="UTC">
    <ResultFeedback item={item} answer={{ pairs: [right] }} result={{
      exercise_id: item.exercise_id, verdict: 'incorrect', grade: 1,
      feedback: { code: 'WRONG_ANSWER', message_vi: 'Câu trả lời chưa đúng.' },
      correct_answer: { pairs: [right, missed] }, progress: { answered: 1, total: 2 },
    }} />
  </NextIntlClientProvider>);

  expect(screen.getByText('Cặp cần sửa')).toBeVisible();
  expect(screen.queryByText('Câu trả lời chưa đúng.')).toBeNull();
  expect(screen.getByText('tankyu tumas').getAttribute('lang')).toBe('bi');
  expect(screen.getByText('cảm ơn nhiều').getAttribute('lang')).toBe('vi');
  expect(screen.queryByText('halo')).toBeNull();
  expect(screen.queryByText('Câu này sẽ xuất hiện lại trong lượt học.')).toBeNull();
});
