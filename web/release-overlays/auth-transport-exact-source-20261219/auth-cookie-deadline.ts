/**
 * A bounded browser operation for identity calls that rotate the auth cookie.
 * The deadline includes waiting for the same-origin Web Lock and reading the
 * response body. A timeout is an unknown result, not a reason to auto-retry.
 */
export const authCookieLock = 'yumi:auth-cookie:v1';
export const defaultAuthDeadlineMs = 15_000;

export class AuthDeadlineError extends Error {
  constructor() {
    super('The authentication request timed out; the server result is not known.');
    this.name = 'AuthDeadlineError';
  }
}

type Options = {
  signal?: AbortSignal;
  timeoutMs?: number;
  locks?: Pick<LockManager, 'request'> | null;
};

export async function withAuthCookieDeadline<T>(
  action: (signal: AbortSignal) => Promise<T>,
  {signal: callerSignal, timeoutMs = defaultAuthDeadlineMs, locks = globalThis.navigator?.locks}: Options = {},
): Promise<T> {
  if (callerSignal?.aborted) throw callerSignal.reason;
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new RangeError('timeoutMs must be positive');
  const clock = new AbortController();
  const expired = new AuthDeadlineError();
  const abortFromCaller = () => clock.abort(callerSignal?.reason);
  callerSignal?.addEventListener('abort', abortFromCaller, {once: true});
  const timer = setTimeout(() => clock.abort(expired), timeoutMs);
  const run = async () => {
    clock.signal.throwIfAborted();
    const result = await action(clock.signal);
    clock.signal.throwIfAborted();
    return result;
  };
  try {
    return await (locks?.request
      ? locks.request(authCookieLock, {signal: clock.signal}, run)
      : run());
  } catch (error) {
    if (clock.signal.aborted) throw clock.signal.reason;
    throw error;
  } finally {
    clearTimeout(timer);
    callerSignal?.removeEventListener('abort', abortFromCaller);
  }
}
