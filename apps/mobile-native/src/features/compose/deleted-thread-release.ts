import type { MailClient } from '@relay/client';
import type { ThreadId } from '@relay/shared';
import type { ActionMarks } from './action-marking-client';

const survivorsOf = (client: MailClient, threadId: ThreadId): Promise<ReadonlySet<string> | null> =>
  client.getThread(threadId).then(
    ({ messages }) => new Set(messages.map(({ id }) => id)),
    () => null,
  );

export const releaseDeletedThread = async (
  client: MailClient,
  marks: ActionMarks,
  threadId: ThreadId,
): Promise<void> => {
  const survivors = await survivorsOf(client, threadId);
  await marks.journal.releaseThread({ threadId, survivors }).catch((error: unknown) => {
    marks.log(`Sends replying to the deleted thread ${threadId} kept it: ${String(error)}`);
  });
};
