import { describeError, MailClientError } from '@relay/client';
import type { DemoOutbox } from '@relay/client/demo';
import type { DraftContent, SendBody } from '@relay/shared';
import { expect } from 'vitest';

export interface SendRecorder {
  readonly sent: SendBody[];
  readonly drafts: () => DraftContent[];
  readonly outbox: DemoOutbox;
}

const refusedByServer = (error: unknown): Promise<never> =>
  Promise.reject(
    error instanceof MailClientError
      ? error
      : new MailClientError({ code: 'provider_error', message: describeError(error) }),
  );

export const sendRecorder = (
  onSend: () => Promise<void> = () => Promise.resolve(),
): SendRecorder => {
  const sent: SendBody[] = [];
  return {
    sent,
    drafts: () => {
      expect(sent.map(({ source }) => source)).toEqual(sent.map(() => 'inline'));
      return sent.flatMap((body) => (body.source === 'inline' ? [body.draft] : []));
    },
    outbox: async (body) => {
      sent.push(body);
      await onSend().catch(refusedByServer);
    },
  };
};

export interface Failure {
  message: string | null;
}

export const failingWhile =
  (failure: Failure): (() => Promise<void>) =>
  () =>
    failure.message === null ? Promise.resolve() : Promise.reject(new Error(failure.message));
