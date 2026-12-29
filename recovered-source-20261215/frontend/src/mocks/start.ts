let startup: Promise<void> | undefined;

export function startMocks(): Promise<void> | undefined {
  if (typeof window !== 'undefined' && process.env.NEXT_PUBLIC_API_MOCK === 'true') {
    startup ??= import('./browser').then(async ({ worker }) => {
      await worker.start({ onUnhandledRequest: 'bypass', quiet: true });
    });
    return startup;
  }
}
