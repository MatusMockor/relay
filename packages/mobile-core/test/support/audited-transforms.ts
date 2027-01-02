import {
  AgentServiceOriginSchema,
  AgentServiceUrlSchema,
  AiEffortListSchema,
  AiSettingsSchema,
  AttachmentContentTypeSchema,
  AutomationEntrySchema,
  DEFAULT_AI_SETTINGS,
  HiddenSourcesSchema,
  MessageSchema,
  MutedAgentSourcesSchema,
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

export const SUPPORTED_AUTOMATION = {
  id: 'aut_1',
  userId: 'usr_1',
  accountId: null,
  name: '  Faktúry ',
  enabled: true,
  order: 2,
  preset: null,
  match: 'all',
  conditions: [{ type: 'fromDomain', domain: 'faktury.sk' }],
  exceptions: [],
  ai: { runner: 'claude', model: null, effort: null, instructions: null },
  actions: [{ type: 'markRead' }],
};

export const SUPPORTED_SPLIT = {
  id: 'split-2',
  userId: 'usr_1',
  accountId: null,
  name: 'Firma',
  order: 1,
  rules: [{ type: 'fromDomain', domain: 'firma.sk' }],
  exclusive: true,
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
  {
    name: 'MessageSchema',
    schema: MessageSchema,
    samples: [
      wireMessage,
      {
        ...wireMessage,
        placements: [
          { mailboxId: 'mailbox-inbox', uid: 42 },
          { mailboxId: 'mailbox-all', uid: 7 },
        ],
      },
    ],
  },
  {
    name: 'AiSettingsSchema',
    schema: AiSettingsSchema,
    samples: [
      {
        location: 'local',
        defaultRunner: 'codex',
        features: { oneLiners: true, summaries: true, replySuggestions: true, jiraTriage: true },
      },
      DEFAULT_AI_SETTINGS,
    ],
  },
  { name: 'SplitEntrySchema', schema: SplitEntrySchema, samples: [SUPPORTED_SPLIT, newerSplit] },
  {
    name: 'AutomationEntrySchema',
    schema: AutomationEntrySchema,
    samples: [SUPPORTED_AUTOMATION, { ...SUPPORTED_AUTOMATION, actions: [{ type: 'translate' }] }],
  },
  {
    name: 'AiEffortListSchema',
    schema: AiEffortListSchema,
    samples: [[], ['low', 'max'], ['high', 'future-effort', 'high', 'low']],
  },
  {
    name: 'AgentServiceUrlSchema',
    schema: AgentServiceUrlSchema,
    samples: ['https://agents.example.test/mcp', 'https://agents.example.test/mcp///'],
  },
  {
    name: 'AgentServiceOriginSchema',
    schema: AgentServiceOriginSchema,
    samples: ['https://agents.example.test', 'http://localhost:3100/'],
  },
  {
    name: 'HiddenSourcesSchema',
    schema: HiddenSourcesSchema,
    samples: [[], ['mail', 'slack', 'mail'], ['discord']],
  },
  {
    name: 'MutedAgentSourcesSchema',
    schema: MutedAgentSourcesSchema,
    samples: [[], ['paperclip', 't3', 'paperclip'], ['hermes']],
  },
  {
    name: 'AttachmentContentTypeSchema',
    schema: AttachmentContentTypeSchema,
    samples: ['Application/PDF'],
  },
];
