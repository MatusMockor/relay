import type { MailClient } from '@relay/client';
import { actionStartsOf } from '@relay/client/mobile';
import { afterDelivery, type DeliveryOutcome, type RepliedThread } from '@relay/client/react';
import type { JournaledSend } from './journaled-send';
import { replyStillWanted } from './reply-still-wanted';
import type { SendContext } from './send-attempt';

const repliedOf = (client: MailClient, { replied }: JournaledSend): RepliedThread | null =>
  replied === null
    ? null
    : {
        id: replied.threadId,
        remindAt: replied.remindAt,
        actionStarts: actionStartsOf(client, replied.threadId),
        actedAfter: replied.actedAfter,
      };

const outcomeOf = (entry: JournaledSend): DeliveryOutcome => ({
  kind: 'sent',
  messageIdHeader: entry.messageIdHeader,
  threadId: entry.replied?.threadId ?? entry.draft.inReplyToThreadId,
});

export const finishDelivered = async (context: SendContext, id: string): Promise<void> => {
  const { client, queryClient } = context;
  const { journal, followUps } = context.services.sends;
  if (followUps.has(id)) {
    return;
  }
  const entry = await journal.read(id);
  if (entry?.state !== 'delivered') {
    return;
  }
  const attempt = { messageIdHeader: entry.messageIdHeader, state: entry.state };
  const stillWanted = replyStillWanted(journal, id);
  const result = await followUps.run(id, client, entry.replied?.threadId ?? null, () =>
    afterDelivery(client, queryClient, outcomeOf(entry), repliedOf(client, entry), stillWanted),
  );
  if (result !== 'done') {
    return;
  }
  await journal.removeIf(id, attempt);
};
