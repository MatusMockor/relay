import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Page } from 'playwright';
import { invokeRelay } from './relay-bridge';

export const recoveryCopies = async (page: Page): Promise<readonly unknown[]> =>
  (await invokeRelay(page, 'mail.recovery.list')) as readonly unknown[];

export const leaveRecoveryCopy = async (page: Page, text: string): Promise<void> => {
  const [account] = (await invokeRelay(page, 'local.accounts.list')) as {
    readonly id: string;
    readonly email: string;
  }[];
  assert.ok(account !== undefined, 'an account is connected');
  await invokeRelay(page, 'mail.recovery.put', {
    id: randomUUID(),
    content: {
      accountId: account.id,
      to: [{ name: null, email: account.email }],
      cc: [],
      bcc: [],
      subject: text,
      body: text,
      inReplyToThreadId: null,
      inReplyToMessageId: null,
      attachments: [],
    },
    draftId: null,
    draftUpdatedAt: null,
    stage: 'writing',
    messageIdHeader: null,
    savedAt: new Date().toISOString(),
  });
};
