import type { MailClient } from '@relay/client';
import type { ThreadAction, ThreadSummary } from '@relay/shared';
import { fireEvent, screen, within } from '@testing-library/react';
import { vi } from 'vitest';
import { actionClient, type ActionClientOptions } from './action-client';
import { openReply, renderReply, send, type SendOptions, write } from './composer';
import { rowAction, rowOf } from './swipe';
import { findInbox, type ThreadOptions } from './thread-screen';

export const REPLY_TEXT = 'Pozriem sa na to zajtra';
export const TOMORROW = /^Zajtra ráno/;
export const NEXT_WEEK = /^Budúci týždeň/;

export const pick = (preset: RegExp): void => {
  const sheet = screen.getByRole('dialog', { name: 'Pripomenúť' });
  fireEvent.click(within(sheet).getByRole('button', { name: preset }));
};

export const remindFromRow = (thread: ThreadSummary): void => {
  fireEvent.click(rowAction('Pripomenúť', rowOf(thread)));
  pick(TOMORROW);
};

export const inboxThread = async (options: ActionClientOptions = {}): Promise<ThreadSummary> =>
  (await findInbox(actionClient(options), ({ thread }) => !thread.unread)).thread;

export const sendReply = async (
  thread: ThreadSummary,
  options: SendOptions & ThreadOptions & ActionClientOptions = {},
) => {
  const rendered = await renderReply(thread.id, options);
  const stored = async () => structuredClone((await rendered.base.getThread(thread.id)).thread);
  const replies = async () =>
    (await rendered.base.getThread(thread.id)).messages.filter(
      ({ textBody }) => textBody === REPLY_TEXT,
    );
  openReply();
  write('Text', REPLY_TEXT);
  vi.useFakeTimers();
  send();
  return { ...rendered, stored, replies };
};

export const waitingFor =
  (type: ThreadAction['type'], released: Promise<void>, error?: string) =>
  async (action: ThreadAction): Promise<void> => {
    if (action.type !== type) {
      return;
    }
    await released;
    await (error === undefined ? Promise.resolve() : Promise.reject(new Error(error)));
  };

export interface HeldReads {
  held: boolean;
  count: number;
}

export const heldReads =
  (reads: HeldReads, released: Promise<void>) =>
  (client: MailClient): MailClient => ({
    ...client,
    getThread: async (id) => {
      const detail = structuredClone(await client.getThread(id));
      if (reads.held) {
        reads.count += 1;
        await released;
      }
      return detail;
    },
  });

export const failingReads =
  (reads: { fail: boolean }) =>
  (client: MailClient): MailClient => ({
    ...client,
    getThread: (id) => (reads.fail ? Promise.reject(new Error('Nejde to')) : client.getThread(id)),
  });
