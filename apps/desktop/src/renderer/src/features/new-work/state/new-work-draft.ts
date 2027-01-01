import { IsoDateTimeSchema, LaunchActionSchema } from '@relay/shared';
import { z } from 'zod';
import { readStored, writeStored } from '../../emoji/stored-value';

const DRAFT_KEY = 'relay.new-work.draft';

const SentFileSchema = z.object({
  name: z.string(),
  size: z.number().int().nonnegative(),
  digest: z.string(),
});
export type SentFile = Readonly<z.infer<typeof SentFileSchema>>;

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

const DraftSchema = z.object({
  text: z.string(),
  writingId: z.uuid(),
  attempt: z.union([AgentAttemptSchema, ThreadAttemptSchema]).nullable().catch(null),
});
export type NewWorkDraft = Readonly<z.infer<typeof DraftSchema>>;

export const emptyDraft = (): NewWorkDraft => ({
  text: '',
  writingId: crypto.randomUUID(),
  attempt: null,
});

export const readDraft = (): NewWorkDraft =>
  readStored<NewWorkDraft>(DRAFT_KEY, DraftSchema, emptyDraft());

export const writeDraft = ({ text, writingId, attempt }: NewWorkDraft): void => {
  writeStored(DRAFT_KEY, { text, writingId, attempt });
};
