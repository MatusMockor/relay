import { MessageSourceTooLargeError, type RawMessage } from '@relay/engine';
import type { ImapFlow } from 'imapflow';
import { FetchBudgetExceededError, FetchRowsExceededError } from './fetch-meter';
import { labelReadingOf } from './gmail-labels';
import { ProtocolBudgetExceededError } from './protocol-budget-error';
import { fullMessageQuery, toRawMessage } from './raw-message';
import { ReceiveCapExceededError } from './receive-cap-errors';
import type { ReceiveCap } from './receive-cap-strategy';

export interface BoundedMessageRead {
  readonly path: string;
  readonly uid: number;
  readonly maxSourceBytes: number;
}

export const readBoundedMessage = async (
  client: ImapFlow,
  { path, uid, maxSourceBytes }: BoundedMessageRead,
  cap: ReceiveCap,
): Promise<RawMessage | null> => {
  const query = fullMessageQuery({ maxSourceBytes });
  const fetched = await cap.single(client, { uid, query }, maxSourceBytes + 1);
  return fetched === null ? null : toRawMessage(path, fetched, labelReadingOf(client));
};

export const refusingOversizedSource = <T>(read: Promise<T>, maxSourceBytes: number): Promise<T> =>
  read.catch((error: unknown) => {
    if (error instanceof FetchRowsExceededError) {
      throw new ProtocolBudgetExceededError(error.rows, error.bytes, { cause: error });
    }
    if (error instanceof ReceiveCapExceededError || error instanceof FetchBudgetExceededError) {
      throw new MessageSourceTooLargeError(maxSourceBytes, { cause: error });
    }
    throw error;
  });
