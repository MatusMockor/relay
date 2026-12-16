import {
  AccountIdSchema,
  MailboxIdSchema,
  MessageIdSchema,
  ThreadIdSchema,
  type ThreadDetail,
} from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { stripThreadBodies } from '../src/mail/strip-thread-bodies';

const sampleDetail = (): ThreadDetail => ({
  thread: {
    id: ThreadIdSchema.parse('thr-1'),
    accountId: AccountIdSchema.parse('acc-1'),
    subject: 'Newsletter',
    participants: [{ name: 'Acme', email: 'news@acme.example' }],
    lastSender: { name: 'Acme', email: 'news@acme.example' },
    lastMessageAt: '2026-11-19T10:00:00.000Z',
    messageCount: 1,
    unread: true,
    snippet: 'Novinky',
    aiOneLiner: null,
    jiraKey: null,
    jiraActor: null,
    labelIds: [],
    splitIds: [],
    state: 'inbox',
    markedDone: false,
    remindAt: null,
    hasDraft: false,
  },
  messages: [
    {
      id: MessageIdSchema.parse('msg-1'),
      threadId: ThreadIdSchema.parse('thr-1'),
      accountId: AccountIdSchema.parse('acc-1'),
      mailboxId: MailboxIdSchema.parse('mb-1'),
      uid: 42,
      emailId: null,
      messageIdHeader: '<42@acme.example>',
      inReplyTo: null,
      references: [],
      from: { name: 'Acme', email: 'news@acme.example' },
      to: [{ name: 'Ja', email: 'ja@example.com' }],
      cc: [],
      bcc: [],
      replyTo: [],
      subject: 'Newsletter',
      date: '2026-11-19T10:00:00.000Z',
      snippet: 'Novinky',
      textBody: 'Veľký text',
      htmlBody: '<html><body>Veľké HTML</body></html>',
      bodyState: 'local',
      flags: { seen: false, flagged: false, answered: false },
      placements: [{ mailboxId: MailboxIdSchema.parse('mb-1'), uid: 42 }],
      labelIds: [],
      attachments: [],
    },
  ],
  aiSummary: null,
  checklist: [],
  replySuggestions: [],
});

describe('stripThreadBodies', () => {
  it('clears htmlBody and textBody on every message while preserving metadata', () => {
    const detail = sampleDetail();
    const stripped = stripThreadBodies(detail);

    expect(stripped.thread).toEqual(detail.thread);
    expect(stripped.messages).toHaveLength(1);
    expect(stripped.messages[0]?.htmlBody).toBeNull();
    expect(stripped.messages[0]?.textBody).toBeNull();
    expect(stripped.messages[0]?.snippet).toBe('Novinky');
    expect(stripped.messages[0]?.bodyState).toBe('local');
    expect(stripped.messages[0]?.messageIdHeader).toBe('<42@acme.example>');
  });
});
