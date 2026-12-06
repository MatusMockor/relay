import { waitFor } from '@testing-library/react-native';
import { appendToFolder } from '../../e2e/support/imap-append';
import type { NewJournaledSend } from '../../src/features/compose/journaled-send';
import { type SendWorld, SYNC_TIMEOUT } from './send-world';

const rawMail = (world: SendWorld, messageIdHeader: string, subject: string): string =>
  [
    `From: ${world.sender.email}`,
    `To: ${world.recipient.email}`,
    `Subject: ${subject}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: ${messageIdHeader}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    '',
    'Posielam ponuku.',
    '',
  ].join('\r\n');

export const knowsSentFolder = async (world: SendWorld): Promise<void> => {
  await world.core.syncNow(world.account.id);
  await waitFor(async () => {
    const mailboxes = await world.core.listMailboxes(world.account.id);
    expect(mailboxes.map(({ role }) => role)).toContain('sent');
  }, SYNC_TIMEOUT);
};

export const appendToSent = async (
  world: SendWorld,
  messageIdHeader: string,
  subject = 'Nova ponuka',
): Promise<void> => {
  await appendToFolder(world.sender, 'Sent', rawMail(world, messageIdHeader, subject));
  await knowsSentFolder(world);
};

export const sendThroughCore = async (world: SendWorld, entry: NewJournaledSend): Promise<void> => {
  const { draft, messageIdHeader } = entry;
  await world.core.send({ source: 'inline', draft, messageIdHeader });
  await knowsSentFolder(world);
};
