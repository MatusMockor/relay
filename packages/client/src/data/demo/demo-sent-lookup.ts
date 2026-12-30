import type { Message, SentLookup, SentLookupInput } from '@relay/shared';
import type { DemoState } from './demo-state';
import { demoIds } from './seed/ids';

export type DemoSentLookups = () => Promise<SentLookup | null>;

const SENT = demoIds.mailbox('sent');

const isSentCopy = (message: Message, input: SentLookupInput): boolean =>
  message.accountId === input.accountId &&
  message.messageIdHeader === input.messageIdHeader &&
  message.placements.some(({ mailboxId }) => mailboxId === SENT);

export const demoLookupSent = (state: DemoState, input: SentLookupInput): SentLookup => {
  const found = [...state.threads.values()].some(({ messages }) =>
    messages.some((message) => isSentCopy(message, input)),
  );
  return { status: found ? 'sent' : 'not_found' };
};
