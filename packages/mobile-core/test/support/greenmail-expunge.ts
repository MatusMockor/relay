import { testInfra } from '@relay/config/test-infra';
import type { GreenMailAccount } from '@relay/local-runtime/testing';
import { ImapFlow } from 'imapflow';
import { expect } from 'vitest';

const { greenmail } = testInfra;

export const expungeFromInbox = async (mailbox: GreenMailAccount, subject: string) => {
  const client = new ImapFlow({
    host: greenmail.host,
    port: greenmail.imapPort,
    secure: false,
    auth: { user: mailbox.email, pass: mailbox.password },
    logger: false,
  });
  await client.connect();
  const lock = await client.getMailboxLock('INBOX');
  try {
    const messages = await client.fetchAll('1:*', { envelope: true, uid: true });
    const found = messages
      .filter((message) => message.envelope?.subject === subject)
      .map((message) => message.uid);
    expect(found).toHaveLength(1);
    expect(await client.messageDelete(found, { uid: true })).toBe(true);
  } finally {
    lock.release();
    await client.logout();
  }
};
