import { afterDelivery, type DeliveryOutcome, type RepliedThread } from '@relay/client/react';
import type { ExpectedAttempt, JournaledSend } from './journaled-send';
import { replyStillWanted } from './reply-still-wanted';
import type { SendAttempt, SendContext } from './send-attempt';
import type { SendServices } from './send-services';

type SentOutcome = Extract<DeliveryOutcome, { kind: 'sent' }>;

const journaledReplied = async (
  { journal }: SendServices,
  id: string,
): Promise<JournaledSend['replied'] | 'unknown'> => {
  const entry = await journal.read(id).catch(() => null);
  return entry === null ? 'unknown' : entry.replied;
};

const repliedAfterSend = async (
  sends: SendServices,
  attempt: SendAttempt,
): Promise<RepliedThread | null> => {
  if (attempt.replied === null) {
    return null;
  }
  const journaled = await journaledReplied(sends, attempt.id);
  if (journaled === null) {
    return null;
  }
  const actedAfter = journaled === 'unknown' ? false : journaled.actedAfter;
  return { ...attempt.replied, actedAfter };
};

export const followUpSent = async (
  context: SendContext,
  attempt: SendAttempt,
  outcome: SentOutcome,
): Promise<void> => {
  const { sends } = context.services;
  const replied = await repliedAfterSend(sends, attempt);
  const stillWanted = replyStillWanted(sends.journal, attempt.id);
  const result = await sends.followUps.run(attempt.id, context.client, replied?.id ?? null, () =>
    afterDelivery(context.client, context.queryClient, outcome, replied, stillWanted),
  );
  if (result !== 'done') {
    return;
  }
  const delivered: ExpectedAttempt = {
    messageIdHeader: attempt.messageIdHeader,
    state: 'delivered',
  };
  await sends.journal.removeIf(attempt.id, delivered).catch((error: unknown) => {
    sends.log(`The delivered send ${attempt.id} could not be removed: ${String(error)}`);
  });
};
