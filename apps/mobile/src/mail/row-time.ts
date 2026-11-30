import { describeWhen, listTimeLabel } from '@relay/client';
import type { ThreadSummary } from '@relay/shared';
import type { MailView } from '../state/mobile-ui-store';

export interface RowTime {
  readonly at: string;
  readonly text: string;
  readonly spoken: string;
}

export const rowTimeOf = (
  { remindAt, lastMessageAt }: ThreadSummary,
  view: MailView | null,
  now: Date,
): RowTime => {
  if (view === 'reminders' && remindAt !== null) {
    const { short, phrase } = describeWhen(new Date(remindAt), now);
    return { at: remindAt, text: short, spoken: `pripomenie sa ${phrase}` };
  }
  const text = listTimeLabel(lastMessageAt, now);
  return { at: lastMessageAt, text, spoken: text };
};
