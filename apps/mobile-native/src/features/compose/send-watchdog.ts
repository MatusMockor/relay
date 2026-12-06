import type { DeliveryOutcome } from '@relay/client/react';

export const SEND_REPLY_WATCHDOG_MS = 300_000;

const NO_REPLY = 'The core did not answer the send in time';

export interface WatchedReply {
  readonly outcome: DeliveryOutcome;
  readonly late: Promise<DeliveryOutcome> | null;
}

const settleWithinLimit = <T, F>(
  work: Promise<T>,
  limitMs: number,
  onTimeout: () => F,
  onRejected: (error: unknown) => T,
): Promise<T | F> =>
  new Promise((resolve) => {
    const timer = setTimeout(() => {
      resolve(onTimeout());
    }, limitMs);
    void work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        resolve(onRejected(error));
      },
    );
  });

export const watchReply = (
  sending: Promise<DeliveryOutcome>,
  limitMs: number,
): Promise<WatchedReply> =>
  settleWithinLimit(
    sending.then((outcome): WatchedReply => ({ outcome, late: null })),
    limitMs,
    (): WatchedReply => ({
      outcome: { kind: 'uncertain', error: new Error(NO_REPLY) },
      late: sending,
    }),
    (error): WatchedReply => ({ outcome: { kind: 'uncertain', error }, late: null }),
  );

export const answerWithin = <T>(
  work: Promise<T>,
  limitMs: number,
  onRejected: (error: unknown) => T,
): Promise<T | 'stalled'> =>
  settleWithinLimit(work, limitMs, (): 'stalled' => 'stalled', onRejected);
