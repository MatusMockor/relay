import { isNotFound, type MailClient } from '@relay/client';
import type { OutgoingMail } from '@relay/client/mobile';
import { survivorsOf } from './deleted-thread-release';
import type { ThreadRelease } from './journal-thread-release';
import { settleWithin } from './settle-within';

export const SURVIVOR_READ_TIMEOUT_MS = 30_000;

export const goneParentRelease = async (
  client: MailClient,
  { session }: OutgoingMail,
  error: unknown,
  readLimitMs: number,
): Promise<ThreadRelease | null> => {
  const { inReplyToThreadId: threadId, inReplyToMessageId: parentId } = session.content;
  if (!isNotFound(error) || threadId === null || parentId === null) {
    return null;
  }
  const survivors = await settleWithin(survivorsOf(client, threadId), readLimitMs, 'unknown');
  if (survivors === 'unknown' || survivors?.has(parentId) === true) {
    return null;
  }
  return { threadId, survivors };
};
