import {
  AccountIdSchema,
  type Address,
  type Message,
  MessageSchema,
  type NotificationExceptionMode,
  notificationExceptionId,
  resolveNotificationDelivery,
  type ThreadSummary,
  ThreadIdSchema,
} from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { projectThreadSummary } from '../../src/services/shared/thread-summary-projector';

const ALICE: Address = { name: 'Alice', email: 'alice@firma.sk' };
const SENTRY: Address = { name: 'Sentry', email: 'alerts@sentry.io' };
const threadId = ThreadIdSchema.parse('thr_1');
const accountId = AccountIdSchema.parse('acc_1');

const message = (id: string, from: Address, date: string): Message =>
  MessageSchema.parse({
    id,
    threadId,
    accountId,
    mailboxId: 'mbx_inbox',
    uid: 1,
    messageIdHeader: null,
    emailId: null,
    inReplyTo: null,
    references: [],
    from,
    to: [{ name: null, email: 'ja@firma.sk' }],
    cc: [],
    bcc: [],
    replyTo: [],
    subject: 'Chyba v produkcii',
    date,
    snippet: '',
    textBody: null,
    htmlBody: null,
    flags: { seen: false, flagged: false, answered: false },
    labelIds: [],
    attachments: [],
  });

const project = (messages: readonly Message[]): ThreadSummary | null =>
  projectThreadSummary({ threadId, accountId, existing: null, messages });

const muting = (summary: ThreadSummary, sender: Address, mode: NotificationExceptionMode) => {
  const target = { kind: 'sender', email: sender.email } as const;
  return resolveNotificationDelivery(summary, {
    notifications: 'urgent',
    notificationExceptions: [{ id: notificationExceptionId(target), target, mode }],
  });
};

describe('thread summary last sender', () => {
  const messages = [
    message('msg_2', SENTRY, '2026-11-15T09:00:00.000Z'),
    message('msg_1', ALICE, '2026-11-15T08:00:00.000Z'),
  ];

  it('keeps the sender of the latest message next to the participants', () => {
    const summary = project(messages);
    expect(summary?.participants[0]).toEqual(ALICE);
    expect(summary?.lastSender).toEqual(SENTRY);
  });

  it('matches sender exceptions on the latest message, not the thread starter', () => {
    const summary = project(messages);
    expect(summary).not.toBeNull();
    if (summary === null) {
      return;
    }
    expect(muting(summary, SENTRY, 'never')).toBe('silent');
    expect(muting(summary, ALICE, 'never')).toBe('immediate');
  });
});
