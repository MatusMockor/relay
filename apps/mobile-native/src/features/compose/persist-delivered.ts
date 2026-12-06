import type { JournalState } from './journaled-send';
import type { SendAttempt } from './send-attempt';
import type { SendJournal } from './send-journal';
import type { SendServices } from './send-services';

export type DeliveredAttempt = Pick<SendAttempt, 'id' | 'messageIdHeader'>;

export const DELIVERED_WRITE_RETRY_MS: readonly number[] = [250, 1_000, 4_000];

type DeliveredWrite = 'written' | 'moved' | 'failed';

const HELD_STATES: readonly JournalState[] = ['sending', 'delivered'];

const pause = (delayMs: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, delayMs);
  });

const markDelivered = async (
  journal: SendJournal,
  { id, messageIdHeader }: DeliveredAttempt,
): Promise<boolean> => {
  for (const state of HELD_STATES) {
    if (await journal.transitionIf(id, { messageIdHeader, state }, 'delivered')) {
      return true;
    }
  }
  return false;
};

const writeDelivered = (
  { journal, log }: SendServices,
  delivered: DeliveredAttempt,
  attempt: number,
): Promise<DeliveredWrite> =>
  markDelivered(journal, delivered).then(
    (written): DeliveredWrite => (written ? 'written' : 'moved'),
    (error: unknown): DeliveredWrite => {
      const tried = String(attempt);
      log(`Writing the delivered send ${delivered.id} failed (attempt ${tried}): ${String(error)}`);
      return 'failed';
    },
  );

export const persistDelivered = async (
  sends: SendServices,
  delivered: DeliveredAttempt,
): Promise<boolean> => {
  const { id, messageIdHeader } = delivered;
  const delays = [0, ...sends.deliveredRetryMs];
  for (const [index, delayMs] of delays.entries()) {
    if (delayMs > 0) {
      await pause(delayMs);
    }
    const write = await writeDelivered(sends, delivered, index + 1);
    if (write === 'written') {
      return true;
    }
    if (write === 'moved') {
      sends.log(`The delivered send ${id} no longer matches its journal entry`);
      return false;
    }
  }
  sends.log(`The delivered send ${id} stays unwritten and is kept as confirmed in this process`);
  sends.checks.confirm(id, messageIdHeader);
  return false;
};
