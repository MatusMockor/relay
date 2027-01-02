import { AgentWorkRequestIdSchema, AgentWorkStateKeySchema } from '@relay/shared';
import { z } from 'zod';
import { type DraftStorage, localDrafts } from '../../messenger/state/keyed-drafts';
import { SentFileSchema } from '../../sent-files/sent-files';

const DRAFTS_KEY = 'relay.agent-work.drafts';
const MAX_NAMES = 50;

const WorkNoteSchema = z.object({
  requestId: AgentWorkRequestIdSchema,
  purpose: z.enum(['return', 'reject', 'answer']),
  optionIds: z.array(z.string().max(512)).max(200),
});
export type WorkNote = Readonly<z.infer<typeof WorkNoteSchema>>;

const WorkAttemptSchema = z.object({
  requestKey: z.uuid(),
  sourceKey: AgentWorkStateKeySchema,
  files: z.array(SentFileSchema).max(MAX_NAMES),
});
export type WorkAttempt = Readonly<z.infer<typeof WorkAttemptSchema>>;

const FileNamesSchema = z.array(z.string().max(255)).max(MAX_NAMES);

const WorkDraftSchema = z.object({
  text: z.string(),
  fileNames: FileNamesSchema,
  note: WorkNoteSchema.nullable(),
  attempt: WorkAttemptSchema.nullable(),
  replyKey: AgentWorkStateKeySchema.nullable().default(null),
  aside: z
    .object({
      text: z.string(),
      fileNames: FileNamesSchema,
      replyKey: AgentWorkStateKeySchema.nullable(),
    })
    .nullable()
    .default(null),
  reasons: z.record(AgentWorkRequestIdSchema, z.string()).default({}),
});
export type WorkDraft = Readonly<z.infer<typeof WorkDraftSchema>>;

export const localWorkDrafts: DraftStorage<WorkDraft> = localDrafts(DRAFTS_KEY, WorkDraftSchema);
