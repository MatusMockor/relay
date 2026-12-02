import type { MailClient } from '@relay/client';
import type { DraftContent, SendBody } from '@relay/shared';
import { expect } from 'vitest';

export interface SendRecorder {
  readonly sent: SendBody[];
  readonly drafts: () => DraftContent[];
  readonly wrap: (client: MailClient) => MailClient;
}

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
    wrap: (client) => ({
      ...client,
      send: async (body) => {
        sent.push(body);
        await onSend();
        return client.send(body);
      },
    }),
  };
};

export interface Failure {
  message: string | null;
}

export const failingWhile =
  (failure: Failure): (() => Promise<void>) =>
  () =>
    failure.message === null ? Promise.resolve() : Promise.reject(new Error(failure.message));
