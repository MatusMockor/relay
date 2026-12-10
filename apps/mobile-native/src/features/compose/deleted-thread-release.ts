import { type MailClient, MailClientError } from '@relay/client';
import type { ThreadId } from '@relay/shared';
import type { ActionMarks } from './action-marking-client';

type Survivors = ReadonlySet<string> | null | 'unknown';

const survivorsOf = (client: MailClient, threadId: ThreadId): Promise<Survivors> =>
  client.getThread(threadId).then(
    ({ messages }) => new Set(messages.map(({ id }) => id)),
    (error: unknown) =>
      error instanceof MailClientError && error.code === 'not_found' ? null : 'unknown',
  );

export const releaseDeletedThread = async (
  client: MailClient,
  marks: ActionMarks,
  threadId: ThreadId,
): Promise<void> => {
  const survivors = await survivorsOf(client, threadId);
  if (survivors === 'unknown') {
    marks.log(`Sends replying to the deleted thread ${threadId} were kept, it could not be read`);
    return;
  }
  await marks.journal.releaseThread({ threadId, survivors }).catch((error: unknown) => {
    marks.log(`Sends replying to the deleted thread ${threadId} kept it: ${String(error)}`);
  });
};
