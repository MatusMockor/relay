import { testInfra } from '@relay/config/test-infra';
import type { GreenMailAccount } from '@relay/local-runtime/testing';
import { ImapClientFactory } from '@relay/mail-core';

const { greenmail } = testInfra;

export interface ReceivedMail {
  readonly messageId: string | undefined;
  readonly inReplyTo: string | undefined;
  readonly subject: string | undefined;
  readonly source: string;
}

export const receivedMails = async (mailbox: GreenMailAccount): Promise<ReceivedMail[]> => {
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
    const { messages = 0 } = await client.status('INBOX', { messages: true });
    if (messages === 0) {
      return [];
    }
    const lock = await client.getMailboxLock('INBOX');
    try {
      const mails: ReceivedMail[] = [];
      for await (const message of client.fetch('1:*', { envelope: true, source: true })) {
        mails.push({
          messageId: message.envelope?.messageId,
          inReplyTo: message.envelope?.inReplyTo,
          subject: message.envelope?.subject,
          source: message.source?.toString() ?? '',
        });
      }
      return mails;
    } finally {
      lock.release();
    }
  } finally {
    await client.logout();
  }
};
