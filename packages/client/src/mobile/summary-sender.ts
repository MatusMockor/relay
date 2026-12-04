import type { ThreadSummary } from '@relay/shared';
import { jiraActorOf } from '../rules/jira-display';

export const summarySenderOf = (thread: ThreadSummary): string => {
  const first = thread.participants[0];
  return jiraActorOf(thread) ?? first?.name ?? first?.email ?? 'Neznámy';
};
