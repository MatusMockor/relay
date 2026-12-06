import {
  AiSettingsSchema,
  AttachmentContentTypeSchema,
  AutomationEntrySchema,
  MessageSchema,
  SplitEntrySchema,
} from '@relay/shared/domain';
import type { z } from 'zod';

export interface AuditedTransform {
  readonly name: string;
  readonly schema: z.ZodType;
  readonly samples: readonly unknown[];
}

const wireMessage = {
  id: 'message-1',
  threadId: 'thread-1',
  accountId: 'account-1',
  mailboxId: 'mailbox-inbox',
  uid: 42,
  messageIdHeader: '<one@example.test>',
  emailId: null,
  inReplyTo: null,
  references: [],
  from: { name: 'Eva', email: 'eva@example.test' },
  to: [],
  cc: [],
  bcc: [],
  replyTo: [],
  subject: 'Ahoj',
  date: '2026-12-06T10:00:00.000Z',
  snippet: 'Ahoj',
  textBody: 'Ahoj',
  htmlBody: null,
  flags: { seen: false, flagged: false, answered: false },
  labelIds: [],
  attachments: [],
};

const storedAutomation = {
  id: 'aut_1',
  userId: 'usr_1',
  accountId: null,
  name: 'Faktúry',
  enabled: true,
  order: 2,
  preset: null,
  match: 'all',
  conditions: [{ type: 'fromDomain', domain: 'faktury.sk' }],
  exceptions: [],
  ai: { runner: 'claude', model: null, effort: null, instructions: null },
  actions: ['markRead'],
};

const newerSplit = {
  id: 'split-1',
  userId: 'usr_1',
  accountId: null,
  name: 'Práca',
  order: 0,
  exclusive: false,
  rules: [{ type: 'sentiment', value: 'angry' }],
};

export const AUDITED_TRANSFORMS: readonly AuditedTransform[] = [
  { name: 'MessageSchema', schema: MessageSchema, samples: [wireMessage] },
  {
    name: 'AiSettingsSchema',
    schema: AiSettingsSchema,
    samples: [
      {
        location: 'local',
        defaultRunner: 'codex',
        features: { oneLiners: true, summaries: true, replySuggestions: true, jiraTriage: true },
      },
    ],
  },
  { name: 'SplitEntrySchema', schema: SplitEntrySchema, samples: [newerSplit] },
  {
    name: 'AutomationEntrySchema',
    schema: AutomationEntrySchema,
    samples: [storedAutomation, { ...storedAutomation, actions: [{ type: 'translate' }] }],
  },
  {
    name: 'AttachmentContentTypeSchema',
    schema: AttachmentContentTypeSchema,
    samples: ['Application/PDF'],
  },
];
