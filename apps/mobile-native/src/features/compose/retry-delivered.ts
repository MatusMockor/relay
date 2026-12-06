import { finishDelivered } from './finish-delivered';
import type { JournaledSend } from './journaled-send';
import { retireOpenCard } from './open-cards';
import type { SendContext } from './send-attempt';

export type DeliveredRetry = 'written' | 'stale' | 'failed';

export const retryDelivered = async (
  context: SendContext,
  entry: JournaledSend,
): Promise<DeliveredRetry> => {
  const { journal, checks, log } = context.services.sends;
  const expected = { messageIdHeader: entry.messageIdHeader, state: entry.state };
  const written = await journal
    .transitionIf(entry.id, expected, 'delivered')
    .catch((error: unknown) => {
      log(`The confirmed send ${entry.id} still could not be marked delivered: ${String(error)}`);
      return null;
    });
  if (written === null) {
    return 'failed';
  }
  checks.forget(entry.id, entry.messageIdHeader);
  if (!written) {
    return 'stale';
  }
  retireOpenCard(entry.id);
  finishDelivered(context, entry.id).catch((error: unknown) => {
    log(`The confirmed send ${entry.id} could not be finished: ${String(error)}`);
  });
  return 'written';
};
