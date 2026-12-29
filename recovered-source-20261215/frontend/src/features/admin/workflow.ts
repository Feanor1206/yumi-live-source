import type { Status } from './content';
import type { Role } from './moderation';

export function canAuthorContent(roles: readonly Role[]) {
  return roles.includes('admin') || roles.includes('native_speaker');
}

// Keep the available transitions aligned with Content's publication workflow.
const transitions: Partial<Record<Status, { role: Role; next: Status[] }>> = {
  draft: { role: 'native_speaker', next: ['in_review'] },
  in_review: { role: 'reviewer', next: ['draft', 'published'] },
  published: { role: 'admin', next: ['archived'] },
};

export function publicationStatuses(current: Status, roles: readonly Role[]): Status[] {
  const transition = transitions[current];
  if (transition && (roles.includes('admin') || roles.includes(transition.role))) {
    return [current, ...transition.next];
  }
  return [current];
}
