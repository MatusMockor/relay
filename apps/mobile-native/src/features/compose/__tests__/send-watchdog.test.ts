import type { DeliveryOutcome } from '@relay/client/react';
import { answerWithin, watchReply } from '../send-watchdog';

const LONG_MS = 60_000;

describe('the send watchdog', () => {
  it('settles a send whose reply rejects as uncertain at once', async () => {
    const failure = new Error('The core connection broke');
    const sending: Promise<DeliveryOutcome> = Promise.reject(failure);

    const watched = await watchReply(sending, LONG_MS);

    expect(watched).toEqual({ outcome: { kind: 'uncertain', error: failure }, late: null });
  });

  it('settles a check that rejects with its fallback answer at once', async () => {
    const failure = new Error('The account check broke');
    const checking: Promise<string | null> = Promise.reject(failure);

    const answer = await answerWithin(checking, LONG_MS, (error) => `refused: ${String(error)}`);

    expect(answer).toBe(`refused: ${String(failure)}`);
  });
});
