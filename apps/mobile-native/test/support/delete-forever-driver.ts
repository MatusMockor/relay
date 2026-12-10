import type { MailClient } from '@relay/client';
import type { ThreadId } from '@relay/shared';
import { fireEvent, screen } from '@testing-library/react-native';
import { chooseFolder, findRowFor } from './inbox-driver';
import { renderApp } from './render-app';

export const TRASHED_SUBJECT = 'Posledné lístky na BA Dev Days';
export const SPAM_SUBJECT = 'Zarobte 5 000 € týždenne bez rizika';

export const openHeldThread = async (
  client: MailClient,
  folder: 'Kôš' | 'Spam',
  subject: string,
): Promise<void> => {
  await renderApp(client);
  await screen.findAllByTestId('thread-row');
  await chooseFolder('Doručená pošta', folder);
  await fireEvent.press(await findRowFor(subject));
  await screen.findByRole('header', { name: subject });
};

export const deleteForeverButton = () => screen.getByRole('button', { name: 'Vymazať natrvalo' });

export const restoringFirst = (client: MailClient): MailClient => ({
  ...client,
  deleteThreadForever: async (threadId) => {
    await client.applyThreadAction(threadId, { type: 'restore' });
    return client.deleteThreadForever(threadId);
  },
});

export const holdingDeletes = (client: MailClient) => {
  const gate = { open: (): void => undefined };
  const released = new Promise<void>((resolve) => {
    gate.open = resolve;
  });
  const held: MailClient = {
    ...client,
    deleteThreadForever: async (threadId) => {
      await released;
      return client.deleteThreadForever(threadId);
    },
  };
  return {
    client: held,
    release: () => {
      gate.open();
    },
  };
};

export const trashedThreadId = async (client: MailClient): Promise<ThreadId | null> => {
  const { items } = await client.listThreads({ view: 'trash' });
  return items.find(({ subject }) => subject === TRASHED_SUBJECT)?.id ?? null;
};
