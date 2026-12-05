import { describeWhen } from '../lib/dates';
import { plural } from '../lib/text';
import type { ThreadSummary } from '@relay/shared';

export const messageCountLabel = (count: number): string =>
  `${String(count)} ${plural(count, 'mail', 'maily', 'mailov')}`;

export const stateLabel = ({ state, remindAt }: ThreadSummary, now: Date): string | null => {
  if (state === 'reminder' && remindAt !== null) {
    return `pripomenie sa ${describeWhen(new Date(remindAt), now).phrase}`;
  }
  if (state === 'trash') {
    return 'v koši';
  }
  return state === 'spam' ? 'v spame' : null;
};
