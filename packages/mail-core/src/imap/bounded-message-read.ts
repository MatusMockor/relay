import { MessageSourceTooLargeError, type RawMessage } from '@relay/engine';
import type { ImapFlow } from 'imapflow';
import { FetchBudgetExceededError } from './fetch-meter';
import { labelReadingOf } from './gmail-labels';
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
    if (error instanceof ReceiveCapExceededError || error instanceof FetchBudgetExceededError) {
      throw new MessageSourceTooLargeError(maxSourceBytes, { cause: error });
    }
    throw error;
  });
