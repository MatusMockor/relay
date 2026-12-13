import type { MailClient } from '@relay/client';
import type { FolderView, ThreadSummary } from '@relay/shared';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { AppServices } from '../../src/app/app-services';
import type { JournaledSend } from '../../src/features/compose/journaled-send';
import { SENDING_CARD } from '../../src/features/compose/send-texts';
import { findRowFor } from './inbox-driver';
import { findToastAction } from './toast-driver';
import { receivedMails, type ReceivedMail } from './greenmail-received';
import type { GreenMailAccount } from '@relay/local-runtime/testing';
import { SYNC_TIMEOUT } from './send-world';

export const openReplyTo = async (subject: string): Promise<void> => {
  await fireEvent.press(await findRowFor(subject, SYNC_TIMEOUT));
  await screen.findByRole('header', { name: subject });
  await fireEvent.press(await screen.findByRole('button', { name: 'Odpovedať' }));
  await screen.findByRole('header', { name: 'Odpoveď' });
};

export const pressSend = async (): Promise<void> => {
  await fireEvent.press(screen.getByRole('button', { name: 'Odoslať' }));
};

export const flushSends = async (services: AppServices): Promise<void> => {
  await act(() => services.sendQueue.flushAll());
};

export const journalEntries = async (services: AppServices): Promise<readonly JournaledSend[]> =>
  (await services.sends.journal.list()).entries;

const onlyEntry = async (services: AppServices): Promise<JournaledSend | undefined> => {
  const entries = await journalEntries(services);
  expect(entries).toHaveLength(1);
  return entries[0];
};

export const queuedEntry = async (services: AppServices): Promise<JournaledSend | undefined> => {
  await screen.findByText(SENDING_CARD);
  return onlyEntry(services);
};

const nextEventLoopTurn = (): Promise<void> =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });

const STOPPED_CLOCK_WAIT_MS = 30_000;

export const queuedEntryOnStoppedClock = async (
  services: AppServices,
): Promise<JournaledSend | undefined> => {
  const deadline = jest.getRealSystemTime() + STOPPED_CLOCK_WAIT_MS;
  while (screen.queryByText(SENDING_CARD) === null && jest.getRealSystemTime() < deadline) {
    await act(async () => {
      await jest.advanceTimersByTimeAsync(0);
      await nextEventLoopTurn();
    });
  }
  expect(screen.queryByText(SENDING_CARD)).not.toBeNull();
  return onlyEntry(services);
};

export const threadIn = async (
  client: MailClient,
  view: FolderView,
  subject: string,
): Promise<ThreadSummary | undefined> => {
  const { items } = await client.listThreads({ view });
  return items.find((thread) => thread.subject === subject);
};

export const waitForMails = async (
  mailbox: GreenMailAccount,
  count: number,
): Promise<ReceivedMail[]> => {
  let mails: ReceivedMail[] = [];
  await waitFor(async () => {
    mails = await receivedMails(mailbox);
    expect(mails).toHaveLength(count);
  }, SYNC_TIMEOUT);
  return mails;
};

export const pressUndo = async (): Promise<void> => {
  await fireEvent.press(await findToastAction('Späť'));
};

export const unsentRow = (subject: string) =>
  screen.findByRole('button', { name: `Neodoslaný mail, ${subject}, Otvoriť` });

export const textValue = (label: string): unknown => screen.getByLabelText(label).props.value;
