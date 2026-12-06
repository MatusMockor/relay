import type { DeliveryOutcome } from '@relay/client/react';
import { settleWithin } from './settle-within';

export const SEND_REPLY_WATCHDOG_MS = 300_000;

const NO_REPLY = 'The core did not answer the send in time';

export const deliverWithin = (
  delivery: Promise<DeliveryOutcome>,
  limitMs: number,
): Promise<DeliveryOutcome> =>
  settleWithin(delivery, limitMs, { kind: 'uncertain', error: new Error(NO_REPLY) });
