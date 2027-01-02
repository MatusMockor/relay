import { z } from 'zod';
import { AgentRunEndingSchema, AgentRunStateSchema } from './agent-overview';
import { AgentWorkRefSchema } from './agent-work-ref';
import { IsoDateTimeSchema } from './primitives';

export const MAX_AGENT_WORK_MARKDOWN = 2_000_000;

const IdSchema = z.string().min(1).max(512);
export const AgentWorkRequestIdSchema = z.string().min(1).max(600);
export const AgentWorkStateKeySchema = z.string().min(1).max(20_000);
const LabelSchema = z.string().max(2_000);
const TextSchema = z.string().max(100_000);
const MarkdownSchema = z.string().max(MAX_AGENT_WORK_MARKDOWN);
const MomentSchema = IsoDateTimeSchema.nullable();

export const AgentWorkFileSchema = z.object({
  id: IdSchema,
  name: z.string().min(1).max(1_000),
  size: z.number().int().nonnegative().nullable(),
  mimeType: z.string().max(255).nullable(),
  canOpen: z.boolean().default(true),
});
export type AgentWorkFile = z.infer<typeof AgentWorkFileSchema>;

export const AgentWorkAuthorSchema = z.object({
  kind: z.enum(['me', 'agent', 'other']),
  name: LabelSchema,
});
export type AgentWorkAuthor = z.infer<typeof AgentWorkAuthorSchema>;

export const AgentWorkEntrySchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('message'),
    id: IdSchema,
    author: AgentWorkAuthorSchema,
    at: MomentSchema,
    markdown: MarkdownSchema,
    streaming: z.boolean(),
    files: z.array(AgentWorkFileSchema).max(500),
    requestKey: z.uuid().nullable().default(null),
  }),
  z.object({
    kind: z.literal('document'),
    id: IdSchema,
    key: IdSchema,
    title: LabelSchema,
    excerpt: TextSchema,
    at: MomentSchema,
  }),
  z.object({
    kind: z.literal('step'),
    id: IdSchema,
    at: MomentSchema,
    label: LabelSchema,
    detail: TextSchema.nullable(),
    state: z.enum(['running', 'done', 'failed']),
  }),
]);
export type AgentWorkEntry = z.infer<typeof AgentWorkEntrySchema>;
export type AgentWorkMessage = Extract<AgentWorkEntry, { kind: 'message' }>;
export type AgentWorkDocumentCard = Extract<AgentWorkEntry, { kind: 'document' }>;
export type AgentWorkStep = Extract<AgentWorkEntry, { kind: 'step' }>;

export const AgentWorkOptionSchema = z.object({ id: IdSchema, label: LabelSchema });
export type AgentWorkOption = z.infer<typeof AgentWorkOptionSchema>;

export const AgentWorkRequestSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('review'),
    id: AgentWorkRequestIdSchema,
    note: TextSchema.optional(),
  }),
  z.object({
    kind: z.literal('permission'),
    id: AgentWorkRequestIdSchema,
    text: TextSchema,
    command: TextSchema.nullable(),
  }),
  z.object({
    kind: z.literal('question'),
    id: AgentWorkRequestIdSchema,
    text: TextSchema,
    options: z.array(AgentWorkOptionSchema).max(200),
    allowsText: z.boolean(),
    multiple: z.boolean().default(false),
  }),
  z.object({
    kind: z.literal('confirmation'),
    id: AgentWorkRequestIdSchema,
    text: TextSchema,
    acceptLabel: LabelSchema.nullable(),
    rejectLabel: LabelSchema.nullable(),
    rejectNeedsReason: z.boolean(),
  }),
  z.object({ kind: z.literal('elsewhere'), id: AgentWorkRequestIdSchema, text: TextSchema }),
]);
export type AgentWorkRequest = z.infer<typeof AgentWorkRequestSchema>;

export const AgentWorkAgentSchema = z.object({
  id: IdSchema,
  name: LabelSchema,
  state: z.enum(['ready', 'paused', 'unavailable']),
  canResume: z.boolean(),
});
export type AgentWorkAgent = z.infer<typeof AgentWorkAgentSchema>;

export const AgentWorkReplySchema = z.discriminatedUnion('allowed', [
  z.object({ allowed: z.literal(true) }),
  z.object({ allowed: z.literal(false), reason: LabelSchema }),
]);
export type AgentWorkReply = z.infer<typeof AgentWorkReplySchema>;

export const AgentWorkOutputSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('document'),
    key: IdSchema,
    title: LabelSchema,
    at: MomentSchema,
  }),
  z.object({
    kind: z.literal('file'),
    file: AgentWorkFileSchema,
    entryId: IdSchema.nullable(),
    at: MomentSchema,
  }),
]);
export type AgentWorkOutput = z.infer<typeof AgentWorkOutputSchema>;

export const AgentWorkOutputsSchema = z.object({
  items: z.array(AgentWorkOutputSchema).max(500),
  complete: z.boolean(),
});
export type AgentWorkOutputs = z.infer<typeof AgentWorkOutputsSchema>;

export const AgentWorkRetrySchema = z.object({
  key: AgentWorkStateKeySchema,
  label: LabelSchema,
});
export type AgentWorkRetry = z.infer<typeof AgentWorkRetrySchema>;

export const AgentWorkDetailSchema = z.object({
  ref: AgentWorkRefSchema,
  sourceKey: AgentWorkStateKeySchema,
  title: LabelSchema,
  state: AgentRunStateSchema,
  place: LabelSchema.nullable(),
  code: LabelSchema.nullable(),
  priority: LabelSchema.nullable(),
  startedAt: MomentSchema,
  updatedAt: IsoDateTimeSchema,
  agent: AgentWorkAgentSchema.nullable(),
  entries: z.array(AgentWorkEntrySchema),
  hasEarlier: z.boolean(),
  requests: z.array(AgentWorkRequestSchema).max(500),
  working: z.boolean(),
  stopKey: AgentWorkStateKeySchema.nullable(),
  reply: AgentWorkReplySchema,
  replyKey: AgentWorkStateKeySchema,
  replyNotice: LabelSchema.nullable(),
  acceptsFiles: z.boolean(),
  ending: AgentRunEndingSchema.nullable().default(null),
  workingRuns: z.number().int().nonnegative().default(0),
  outputs: AgentWorkOutputsSchema.default(() => ({ items: [], complete: false })),
  retry: AgentWorkRetrySchema.nullable().default(null),
});
export type AgentWorkDetail = z.infer<typeof AgentWorkDetailSchema>;

export const NO_WORK_FACTS: Pick<AgentWorkDetail, 'ending' | 'workingRuns' | 'outputs' | 'retry'> =
  {
    ending: null,
    workingRuns: 0,
    outputs: { items: [], complete: false },
    retry: null,
  };

export const AgentWorkProblemSchema = z.object({
  code: z.enum(['offline', 'signInRequired', 'notFound', 'notConfigured']),
  message: LabelSchema,
});
export type AgentWorkProblem = z.infer<typeof AgentWorkProblemSchema>;

export const AgentWorkEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('detail'), detail: AgentWorkDetailSchema }),
  z.object({ type: z.literal('entry'), entry: AgentWorkEntrySchema }),
  z.object({ type: z.literal('problem'), problem: AgentWorkProblemSchema }),
  z.object({ type: z.literal('recovered') }),
]);
export type AgentWorkEvent = z.infer<typeof AgentWorkEventSchema>;

export const AgentWorkPageSchema = z.object({
  entries: z.array(AgentWorkEntrySchema),
  hasEarlier: z.boolean(),
});
export type AgentWorkPage = z.infer<typeof AgentWorkPageSchema>;

export const AgentWorkDocumentSchema = z.object({
  title: LabelSchema,
  markdown: MarkdownSchema,
  at: MomentSchema,
});
export type AgentWorkDocument = z.infer<typeof AgentWorkDocumentSchema>;

export const withAgentWorkEntry = (
  entries: readonly AgentWorkEntry[],
  entry: AgentWorkEntry,
): AgentWorkEntry[] =>
  entries.some(({ id }) => id === entry.id)
    ? entries.map((known) => (known.id === entry.id ? entry : known))
    : [...entries, entry];
