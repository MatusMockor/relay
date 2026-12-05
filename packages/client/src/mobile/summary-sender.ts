import type { ThreadSummary } from '@relay/shared';
import { jiraActorOf } from '../rules/jira-display';
import { addressNameOf } from './address-name';

export const summarySenderOf = (thread: ThreadSummary): string => {
  const first = thread.participants[0];
  return jiraActorOf(thread) ?? (first === undefined ? 'Neznámy' : addressNameOf(first));
};
