import type { DeliveryOutcome } from '@relay/client/react';

export const SEND_REPLY_WATCHDOG_MS = 300_000;

const NO_REPLY = 'The core did not answer the send in time';

export interface WatchedReply {
  readonly outcome: DeliveryOutcome;
  readonly late: Promise<DeliveryOutcome> | null;
}

export const watchReply = (
  sending: Promise<DeliveryOutcome>,
  limitMs: number,
): Promise<WatchedReply> =>
  new Promise((resolve) => {
    const timer = setTimeout(() => {
      resolve({ outcome: { kind: 'uncertain', error: new Error(NO_REPLY) }, late: sending });
    }, limitMs);
    void sending.then((outcome) => {
      clearTimeout(timer);
      resolve({ outcome, late: null });
    });
  });

export const answerWithin = <T>(work: Promise<T>, limitMs: number): Promise<T | 'stalled'> =>
  new Promise((resolve) => {
    const timer = setTimeout(() => {
      resolve('stalled');
    }, limitMs);
    void work.then((value) => {
      clearTimeout(timer);
      resolve(value);
    });
  });
