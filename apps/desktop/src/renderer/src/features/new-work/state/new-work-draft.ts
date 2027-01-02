import { AgentSourceKindSchema, IsoDateTimeSchema, LaunchActionSchema } from '@relay/shared';
import { z } from 'zod';
import { readStored, writeStored } from '../../emoji/stored-value';
import { SentFileSchema } from '../../sent-files/sent-files';

const DRAFT_KEY = 'relay.new-work.draft';

const SentSchema = z.object({
  requestKey: z.uuid(),
  sourceKey: z.string().min(1),
  sentAt: IsoDateTimeSchema,
  files: z.array(SentFileSchema),
  knownRuns: z.array(z.string()),
});

const AgentAttemptSchema = z.discriminatedUnion('source', [
  SentSchema.extend({ source: z.literal('hermes'), profile: z.string().min(1) }),
  SentSchema.extend({
    source: z.literal('paperclip'),
    companyId: z.uuid(),
    agentId: z.uuid(),
  }),
]);
export type AgentAttempt = Readonly<z.infer<typeof AgentAttemptSchema>>;

const ThreadTargetSchema = z.object({
  title: z.string(),
  isScratch: z.boolean(),
  agent: z.string(),
  action: LaunchActionSchema,
});
export type ThreadTarget = Readonly<z.infer<typeof ThreadTargetSchema>>;

const ThreadAttemptSchema = z.object({
  source: z.literal('t3'),
  target: ThreadTargetSchema.nullable().default(null),
});
export type ThreadAttempt = Readonly<z.infer<typeof ThreadAttemptSchema>>;

export type Attempt = AgentAttempt | ThreadAttempt;

const AskedRecipientSchema = z.object({
  source: AgentSourceKindSchema.nullable(),
  profile: z.string().optional(),
  companyId: z.string().optional(),
  agentId: z.string().optional(),
  sourceKey: z.string().optional(),
});
export type AskedRecipient = Readonly<z.infer<typeof AskedRecipientSchema>>;

const DraftSchema = z.object({
  text: z.string(),
  writingId: z.uuid(),
  attempt: z.union([AgentAttemptSchema, ThreadAttemptSchema]).nullable().catch(null),
  asked: AskedRecipientSchema.nullable().catch(null),
});
export type NewWorkDraft = Readonly<z.infer<typeof DraftSchema>>;

export const emptyDraft = (): NewWorkDraft => ({
  text: '',
  writingId: crypto.randomUUID(),
  attempt: null,
  asked: null,
});

export const readDraft = (): NewWorkDraft =>
  readStored<NewWorkDraft>(DRAFT_KEY, DraftSchema, emptyDraft());

export const writeDraft = ({ text, writingId, attempt, asked }: NewWorkDraft): void => {
  writeStored(DRAFT_KEY, { text, writingId, attempt, asked });
};
