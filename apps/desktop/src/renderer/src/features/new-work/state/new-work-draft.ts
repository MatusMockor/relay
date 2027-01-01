import { IsoDateTimeSchema } from '@relay/shared';
import { z } from 'zod';
import { readStored, writeStored } from '../../emoji/stored-value';

const DRAFT_KEY = 'relay.new-work.draft';

const SentSchema = z.object({
  requestKey: z.uuid(),
  sentAt: IsoDateTimeSchema,
  fileNames: z.array(z.string()),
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

const ThreadAttemptSchema = z.object({ source: z.literal('t3') });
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
