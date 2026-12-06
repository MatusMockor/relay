import type { SendAttempt } from './send-attempt';
import type { SendServices } from './send-services';

export type DeliveredAttempt = Pick<SendAttempt, 'id' | 'messageIdHeader'>;

export const DELIVERED_WRITE_RETRY_MS: readonly number[] = [250, 1_000, 4_000];

const pause = (delayMs: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, delayMs);
  });

const writeDelivered = ({ journal, log }: SendServices, id: string, attempt: number) =>
  journal.transition(id, 'delivered').then(
    () => true,
    (error: unknown) => {
      log(`Writing the delivered send ${id} failed (attempt ${String(attempt)}): ${String(error)}`);
      return false;
    },
  );

export const persistDelivered = async (
  sends: SendServices,
  { id, messageIdHeader }: DeliveredAttempt,
): Promise<boolean> => {
  const delays = [0, ...sends.deliveredRetryMs];
  for (const [index, delayMs] of delays.entries()) {
    if (delayMs > 0) {
      await pause(delayMs);
    }
    if (await writeDelivered(sends, id, index + 1)) {
      return true;
    }
  }
  sends.log(`The delivered send ${id} stays unwritten and is kept as confirmed in this process`);
  sends.checks.confirm(id, messageIdHeader);
  return false;
};
