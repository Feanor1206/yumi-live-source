import type { components as Identity } from '@/api/generated/identity';
import type { components as Session } from '@/api/generated/session';

export type MockAccount = { user: Identity['schemas']['User']; verifier: string };

export type MockSession = {
  owner: string;
  session: Session['schemas']['Session'];
  accepted: Record<string, string>;
  summary?: Session['schemas']['SessionSummary'];
};

export type MockState = {
  activeUser: string | null;
  accounts: MockAccount[];
  sessions: MockSession[];
};

const stateKey = 'bislama.mock.v1';
let state: MockState = { activeUser: null, accounts: [], sessions: [] };

export function mockState(): MockState {
  try {
    const saved = sessionStorage.getItem(stateKey);
    if (saved) state = JSON.parse(saved) as MockState;
  } catch { /* Tests and privacy-restricted browsers can use memory. */ }
  return state;
}

export function saveMockState(value: MockState) {
  state = value;
  try { sessionStorage.setItem(stateKey, JSON.stringify(value)); } catch { /* Mock data can remain in memory. */ }
}

export async function verifier(userId: string, password: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${userId}:${password}`));
  return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, '0')).join('');
}
