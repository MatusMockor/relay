import { isNotFound, type MailClient } from '@relay/client';
import type { ThreadId } from '@relay/shared';
import type { ActionMarks } from './action-marking-client';

type MessageIds = ReadonlySet<string> | null;

const idsOf = (client: MailClient, threadId: ThreadId): Promise<MessageIds> =>
  client
    .getThread(threadId)
    .then(({ messages }) => (messages.length === 0 ? null : new Set(messages.map(({ id }) => id))));

export const messageIdsBefore = (client: MailClient, threadId: ThreadId): Promise<MessageIds> =>
  idsOf(client, threadId).catch(() => null);

export const survivorsOf = (
  client: MailClient,
  threadId: ThreadId,
): Promise<MessageIds | 'unknown'> =>
  idsOf(client, threadId).catch((error: unknown) => (isNotFound(error) ? null : 'unknown'));

const keptBy =
  (marks: ActionMarks, threadId: ThreadId) =>
  (error: unknown): void => {
    marks.log(`Sends replying to the deleted thread ${threadId} kept it: ${String(error)}`);
  };

export const releaseDeletedThread = async (
  client: MailClient,
  marks: ActionMarks,
  threadId: ThreadId,
  before: MessageIds,
): Promise<void> => {
  const survivors = await survivorsOf(client, threadId);
  if (survivors === 'unknown') {
    marks.log(
      `Sends replying to the deleted thread ${threadId} kept their references, it could not be read`,
    );
    await marks.journal.dropReplies(threadId).catch(keptBy(marks, threadId));
    return;
  }
  const release = { threadId, survivors };
  marks.releases.record(release, before);
  await marks.journal.releaseThread(release).catch(keptBy(marks, threadId));
};
