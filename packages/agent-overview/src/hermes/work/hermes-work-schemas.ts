import { z } from 'zod';

const IdSchema = z.string().min(1);
const TextSchema = z.string().nullish();

export const HermesWorkSessionSchema = z.object({
  id: IdSchema,
  session_id: z.string().nullish(),
  resolved_id: z.string().nullish(),
  title: TextSchema,
  preview: TextSchema,
  source: TextSchema,
  started_at: z.number().nullish(),
  last_active_at: z.number().nullish(),
  message_count: z.number().nullish(),
  running: z.boolean().nullish(),
  status: TextSchema,
});
export type HermesWorkSession = z.infer<typeof HermesWorkSessionSchema>;

export const HermesWorkSessionsSchema = z.object({ sessions: z.array(HermesWorkSessionSchema) });

export const HermesRowMetadataSchema = z
  .object({
    submission_id: TextSchema,
    submission_ids: z.array(z.string()).nullish().catch(null),
    display_text: TextSchema,
    model_only: z.boolean().nullish(),
    interrupted: z.boolean().nullish(),
    error: TextSchema,
    error_surface: z.unknown().optional(),
  })
  .nullish()
  .catch(null);

export const HermesRowSchema = z.object({
  row_kind: z.string().nullish(),
  role: z.string(),
  text: TextSchema,
  timestamp: z.number().nullish(),
  row_id: z.number().nullish(),
  tool_call_id: TextSchema,
  name: TextSchema,
  context: TextSchema,
  content: z.unknown(),
  args: z.object({ path: TextSchema }).nullish().catch(null),
  display_kind: TextSchema,
  display_metadata: HermesRowMetadataSchema,
  truncated: z.boolean().nullish(),
});
export type HermesRow = z.infer<typeof HermesRowSchema> & { readonly has_failed?: boolean };

export const HermesTranscriptSchema = z.object({
  rows: z.array(HermesRowSchema),
  next_cursor: z.string().nullable(),
  reset: z.boolean(),
});
export type HermesTranscript = z.infer<typeof HermesTranscriptSchema> & {
  readonly rows: readonly HermesRow[];
};

export const HermesPendingSchema = z.object({
  admission_id: IdSchema,
  status: z.string(),
  input_id: z.string(),
  text: TextSchema,
  automation: z.boolean().nullish(),
  display_kind: TextSchema,
});
export type HermesPending = z.infer<typeof HermesPendingSchema>;

export const HermesSessionInfoSchema = z.object({
  pending: z.array(HermesPendingSchema).nullish(),
  queue_held: z.boolean().nullish(),
  running: z.boolean().nullish(),
  title: z.string().nullish(),
});

export const HermesPromptSchema = z.object({
  kind: z.enum(['approval', 'clarify']),
  prompt_id: IdSchema,
  execution_generation: z.number(),
  choices: z.array(z.string()).nullish(),
  command: TextSchema,
  description: TextSchema,
  question: TextSchema,
  multi_select: z.boolean().nullish(),
  edit: z.unknown(),
});
export type HermesPrompt = z.infer<typeof HermesPromptSchema>;

export const HermesAskEntrySchema = z.object({
  id: IdSchema,
  method: IdSchema,
  params: z.record(z.string(), z.unknown()).nullish().catch(null),
});

export const HermesClarifyAskSchema = z.object({
  questions: z
    .array(
      z.object({
        qid: IdSchema,
        question: z.string(),
        choices: z.array(z.string()).nullish(),
        multi_select: z.boolean().nullish(),
      }),
    )
    .min(1),
  answers: z.record(z.string(), z.string().nullable()).nullish(),
  owner: TextSchema,
});

export const HermesSnapshotSchema = z.object({
  session_id: IdSchema,
  subscription_id: IdSchema,
  running: z.boolean(),
  replay_epoch: z.string(),
  last_sequence: z.number().int().nonnegative(),
  execution_generation: z.number(),
  pending: z.array(HermesPendingSchema),
  queue_held: z.boolean().nullish(),
  prompts: z.array(HermesPromptSchema),
  open_requests: z.array(HermesAskEntrySchema).nullish(),
  info: z
    .object({ title: TextSchema, source: TextSchema, started_at: z.number().nullish() })
    .nullish()
    .catch(null),
});
export type HermesSnapshot = z.infer<typeof HermesSnapshotSchema>;

export const HermesAdmissionSchema = z.union([
  z.object({ admission_id: IdSchema, status: z.string() }),
  z.object({ voice_stopped: z.literal(true) }),
]);

export const HermesPromptReplySchema = z.object({
  status: z.enum(['resolved', 'already_resolved']),
});

export const HermesLockReplySchema = z.object({ status: z.enum(['ok', 'expired']) });

export const HermesAttachedImageSchema = z.object({ path: IdSchema, mime: IdSchema });

export const HermesAttachedFileSchema = z.object({ ref_text: IdSchema });
