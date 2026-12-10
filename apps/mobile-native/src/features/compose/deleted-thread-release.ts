import { type MailClient, MailClientError } from '@relay/client';
import type { ThreadId } from '@relay/shared';
import type { ActionMarks } from './action-marking-client';

type MessageIds = ReadonlySet<string> | null;

const idsOf = (client: MailClient, threadId: ThreadId): Promise<MessageIds> =>
  client
    .getThread(threadId)
    .then(({ messages }) => (messages.length === 0 ? null : new Set(messages.map(({ id }) => id))));

export const messageIdsBefore = (client: MailClient, threadId: ThreadId): Promise<MessageIds> =>
  idsOf(client, threadId).catch(() => null);

const survivorsOf = (client: MailClient, threadId: ThreadId): Promise<MessageIds | 'unknown'> =>
  idsOf(client, threadId).catch((error: unknown) =>
    error instanceof MailClientError && error.code === 'not_found' ? null : 'unknown',
  );

export const releaseDeletedThread = async (
  client: MailClient,
  marks: ActionMarks,
  threadId: ThreadId,
  before: MessageIds,
): Promise<void> => {
  const survivors = await survivorsOf(client, threadId);
  if (survivors === 'unknown') {
    marks.log(`Sends replying to the deleted thread ${threadId} were kept, it could not be read`);
    return;
  }
  const release = { threadId, survivors };
  marks.releases.record(release, before);
  await marks.journal.releaseThread(release).catch((error: unknown) => {
    marks.log(`Sends replying to the deleted thread ${threadId} kept it: ${String(error)}`);
  });
};
