import { z } from 'zod';
import {
  AgentWorkProblemSchema,
  AgentWorkRequestIdSchema,
  AgentWorkStateKeySchema,
} from './agent-work';
import { AgentWorkRefSchema, AgentWorkSourceKindSchema } from './agent-work-ref';

export const MAX_AGENT_WORK_TEXT = 100_000;
export const MAX_AGENT_WORK_FILES = 5;
export const MAX_AGENT_WORK_FILE_BYTES = 10 * 1024 * 1024;

const IdSchema = z.string().min(1).max(512);
const NameSchema = z.string().max(2_000);
const TextSchema = z.string().max(MAX_AGENT_WORK_TEXT, 'Text je príliš dlhý.');
const RequiredTextSchema = TextSchema.refine((text) => text.trim() !== '', 'Chýba text.');

export const AgentWorkUploadSchema = z.object({
  name: z.string().min(1).max(255),
  mimeType: z.string().max(255),
  bytes: z
    .instanceof(Uint8Array)
    .refine(
      ({ byteLength }) => byteLength <= MAX_AGENT_WORK_FILE_BYTES,
      'Súbor je väčší ako 10 MB.',
    ),
});
export type AgentWorkUpload = z.infer<typeof AgentWorkUploadSchema>;

const UploadsSchema = z
  .array(AgentWorkUploadSchema)
  .max(MAX_AGENT_WORK_FILES, 'Naraz sa dá priložiť najviac 5 súborov.');

const hasContent = ({ text, files }: { text: string; files: readonly unknown[] }): boolean =>
  text.trim() !== '' || files.length > 0;

export const AgentWorkDecisionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('approve'), note: TextSchema.optional() }),
  z.object({ kind: z.literal('return'), note: RequiredTextSchema }),
  z.object({ kind: z.literal('allowOnce') }),
  z.object({ kind: z.literal('deny') }),
  z.object({
    kind: z.literal('answer'),
    optionIds: z.array(IdSchema).max(200),
    text: TextSchema.optional(),
  }),
  z.object({ kind: z.literal('accept') }),
  z.object({ kind: z.literal('reject'), reason: TextSchema.optional() }),
]);
export type AgentWorkDecision = z.infer<typeof AgentWorkDecisionSchema>;

export const AgentWorkReplyInputSchema = z
  .object({
    ref: AgentWorkRefSchema,
    sourceKey: AgentWorkStateKeySchema,
    replyKey: AgentWorkStateKeySchema,
    text: TextSchema,
    files: UploadsSchema,
    requestKey: z.uuid(),
    repeated: z.boolean().optional(),
  })
  .refine(hasContent, 'Chýba text alebo súbor.');
export type AgentWorkReplyInput = z.infer<typeof AgentWorkReplyInputSchema>;

export const AgentWorkDecisionInputSchema = z.object({
  ref: AgentWorkRefSchema,
  requestId: AgentWorkRequestIdSchema,
  decision: AgentWorkDecisionSchema,
  requestKey: z.uuid(),
  repeated: z.boolean().optional(),
});
export type AgentWorkDecisionInput = z.infer<typeof AgentWorkDecisionInputSchema>;

export const AgentWorkStopInputSchema = z.object({
  ref: AgentWorkRefSchema,
  stopKey: AgentWorkStateKeySchema,
});
export type AgentWorkStopInput = z.infer<typeof AgentWorkStopInputSchema>;

export const AgentWorkResumeInputSchema = z.object({
  ref: AgentWorkRefSchema,
  sourceKey: AgentWorkStateKeySchema,
  agentId: IdSchema,
});
export type AgentWorkResumeInput = z.infer<typeof AgentWorkResumeInputSchema>;

export const AgentWorkRetryInputSchema = z.object({
  ref: AgentWorkRefSchema,
  sourceKey: AgentWorkStateKeySchema,
  retryKey: AgentWorkStateKeySchema,
  requestKey: z.uuid(),
});
export type AgentWorkRetryInput = z.infer<typeof AgentWorkRetryInputSchema>;

export const NewAgentWorkSchema = z.discriminatedUnion('source', [
  z.object({
    source: z.literal('hermes'),
    profile: z.string().min(1).max(200),
    text: RequiredTextSchema,
    files: UploadsSchema,
  }),
  z.object({
    source: z.literal('paperclip'),
    companyId: z.uuid(),
    agentId: z.uuid(),
    text: RequiredTextSchema,
    files: UploadsSchema,
  }),
]);
export type NewAgentWork = z.infer<typeof NewAgentWorkSchema>;
export type HermesNewWork = Extract<NewAgentWork, { source: 'hermes' }>;
export type PaperclipNewWork = Extract<NewAgentWork, { source: 'paperclip' }>;

export const AgentWorkStartInputSchema = z.object({
  work: NewAgentWorkSchema,
  requestKey: z.uuid(),
  sourceKey: AgentWorkStateKeySchema,
});
export type AgentWorkStartInput = z.infer<typeof AgentWorkStartInputSchema>;

export const agentWorkWriteSchema = <Value extends z.ZodType>(value: Value) =>
  z.discriminatedUnion('status', [
    z.object({ status: z.literal('done'), value }),
    z.object({ status: z.literal('uncertain'), message: z.string().max(2_000) }),
  ]);

export type AgentWorkWrite<Value> =
  | { status: 'done'; value: Value }
  | { status: 'uncertain'; message: string };

export const HermesWorkTargetSchema = z.object({
  profile: z.string().min(1).max(200),
  label: NameSchema,
});
export type HermesWorkTarget = z.infer<typeof HermesWorkTargetSchema>;

export const PaperclipWorkTargetSchema = z.object({
  companyId: z.uuid(),
  name: NameSchema,
  agents: z.array(
    z.object({
      id: z.uuid(),
      name: NameSchema,
      paused: z.boolean(),
      role: NameSchema.nullable().default(null),
    }),
  ),
});
export type PaperclipWorkTarget = z.infer<typeof PaperclipWorkTargetSchema>;

export const AgentWorkTargetsInputSchema = z
  .object({ source: AgentWorkSourceKindSchema })
  .optional();
export type AgentWorkTargetsInput = z.infer<typeof AgentWorkTargetsInputSchema>;

export const AgentWorkTargetsSchema = z.object({
  hermes: z.array(HermesWorkTargetSchema).nullable(),
  paperclip: z.array(PaperclipWorkTargetSchema).nullable(),
  problems: z
    .object({
      hermes: AgentWorkProblemSchema.optional(),
      paperclip: AgentWorkProblemSchema.optional(),
    })
    .optional(),
  sourceKeys: z
    .object({
      hermes: AgentWorkStateKeySchema.optional(),
      paperclip: AgentWorkStateKeySchema.optional(),
    })
    .optional(),
});
export type AgentWorkTargets = z.infer<typeof AgentWorkTargetsSchema>;
