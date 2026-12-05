import { testInfra } from '@relay/config/test-infra';
import type { GreenMailAccount } from '@relay/local-runtime/testing';
import { ImapClientFactory } from '@relay/mail-core';

const { greenmail } = testInfra;

export const expungeInbox = async (mailbox: GreenMailAccount): Promise<void> => {
  const client = await new ImapClientFactory({
    endpoint: { host: greenmail.host, port: greenmail.imapPort, secure: false },
    auth: {
      resolve: () =>
        Promise.resolve({ kind: 'password', user: mailbox.email, password: mailbox.password }),
    },
    allowPlaintext: true,
  }).create();
  await client.connect();
  try {
    const lock = await client.getMailboxLock('INBOX');
    try {
      expect(await client.messageDelete('1:*')).toBe(true);
    } finally {
      lock.release();
    }
  } finally {
    await client.logout();
  }
};
