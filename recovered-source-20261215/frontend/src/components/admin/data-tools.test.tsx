// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import messages from '@/i18n/messages/en.json';
import { DatasetPage } from './dataset-page';
import { ImportPage } from './import-page';

const mocks = vi.hoisted(() => ({
  importContent: vi.fn(),
  createExportMutate: vi.fn(),
  importPromptsMutate: vi.fn(),
}));

vi.mock('@/features/admin/content', () => ({
  cms: {
    import: (...args: unknown[]) => mocks.importContent(...args),
    export: vi.fn(),
    replaceOrthography: vi.fn(),
  },
  useAdminCourses: () => ({ data: [], isError: false }),
  useCmsSave: (send: (...args: unknown[]) => Promise<unknown>) => ({
    mutate: (input: unknown) => void send(input),
    reset: vi.fn(),
    isPending: false,
    isError: false,
    isSuccess: false,
    error: null,
    data: undefined,
  }),
  useOrthography: () => ({ data: [], isError: false }),
}));

vi.mock('@/features/admin/moderation', () => ({
  useCreateExport: () => ({ mutate: mocks.createExportMutate, isPending: false, isError: false, data: undefined }),
  useExport: () => ({ isError: false, data: undefined }),
  usePromptImport: () => ({ mutate: mocks.importPromptsMutate, isPending: false, isError: false, isSuccess: false }),
}));

function renderWithIntl(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('Admin data-tools runtime validation', () => {
  it('surfaces an inline alert instead of crashing when dataset export since date is invalid', () => {
    renderWithIntl(<DatasetPage />);
    const sinceInput = screen.getByLabelText<HTMLInputElement>('Since');
    sinceInput.type = 'text';
    sinceInput.value = 'not-a-valid-date';
    fireEvent.submit(sinceInput.closest('form')!);

    expect(mocks.createExportMutate).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(messages.errors.VALIDATION_FAILED);
    expect(sinceInput).toHaveAttribute('aria-invalid', 'true');

    fireEvent.change(sinceInput, { target: { value: '2026-12-04T06:30' } });
    fireEvent.submit(sinceInput.closest('form')!);
    expect(mocks.createExportMutate).toHaveBeenCalledWith({
      since: new Date('2026-12-04T06:30').toISOString(),
      include_audio: true,
    });
  });

  it('validates prompt import items before calling the mutation', () => {
    renderWithIntl(<DatasetPage />);
    const jsonBox = screen.getByLabelText('JSON');

    fireEvent.change(jsonBox, { target: { value: JSON.stringify({ prompts: [{ text: 'halo', lang: 'fr' }] }) } });
    fireEvent.submit(jsonBox.closest('form')!);
    expect(mocks.importPromptsMutate).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(messages.admin.invalidJson);

    fireEvent.change(jsonBox, { target: { value: JSON.stringify({ prompts: [{ text: 'halo', lang: 'bi' }] }) } });
    fireEvent.submit(jsonBox.closest('form')!);
    expect(mocks.importPromptsMutate).toHaveBeenCalledWith({ prompts: [{ text: 'halo', lang: 'bi' }] });
  });

  it('rejects import JSON that lacks format_version 1 or concepts array', () => {
    renderWithIntl(<ImportPage />);
    const jsonBox = screen.getByLabelText('JSON');

    fireEvent.change(jsonBox, { target: { value: JSON.stringify({ format_version: 2, concepts: [] }) } });
    fireEvent.submit(jsonBox.closest('form')!);
    expect(mocks.importContent).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(messages.admin.invalidJson);
  });
});
