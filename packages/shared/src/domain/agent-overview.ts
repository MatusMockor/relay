import { z } from 'zod';
import { AgentWorkRefSchema } from './agent-work-ref';
import { IsoDateTimeSchema } from './primitives';

export const AgentSourceKindSchema = z.enum(['t3', 'hermes', 'paperclip']);
export type AgentSourceKind = z.infer<typeof AgentSourceKindSchema>;

export const AgentRunStateSchema = z.enum(['working', 'needsMe', 'failed', 'done']);
export type AgentRunState = z.infer<typeof AgentRunStateSchema>;

export const AgentRunNeedSchema = z.object({
  kind: z.enum(['review', 'approval', 'question', 'confirmation', 'permission', 'other']),
  text: z.string().max(500).nullable(),
  expiresAt: IsoDateTimeSchema.nullable(),
});
export type AgentRunNeed = z.infer<typeof AgentRunNeedSchema>;

export const AgentRunQuietSchema = z.object({
  since: IsoDateTimeSchema,
  level: z.enum(['suspicious', 'critical']),
});
export type AgentRunQuiet = z.infer<typeof AgentRunQuietSchema>;

export const AgentRunEndingSchema = z.enum([
  'finished',
  'stopped',
  'cancelled',
  'interrupted',
  'idle',
  'unverified',
]);
export type AgentRunEnding = z.infer<typeof AgentRunEndingSchema>;

export const AgentRunSchema = z.object({
  source: AgentSourceKindSchema,
  id: z.string().min(1).max(512),
  title: z.string(),
  state: AgentRunStateSchema,
  project: z.string().nullable(),
  machine: z.string().nullable(),
  url: z
    .url({ protocol: /^https?$/ })
    .max(8192)
    .nullable(),
  updatedAt: IsoDateTimeSchema,
  detail: z.string().nullable(),
  outdatedSince: IsoDateTimeSchema.optional(),
  work: AgentWorkRefSchema.nullable().default(null),
  agent: z.string().max(2_000).nullable().default(null),
  need: AgentRunNeedSchema.nullable().default(null),
  urgent: z.boolean().default(false),
  quiet: AgentRunQuietSchema.nullable().default(null),
  startedAt: IsoDateTimeSchema.nullable().default(null),
  attempt: z.number().int().positive().nullable().default(null),
  ending: AgentRunEndingSchema.nullable().default(null),
  code: z.string().max(200).nullable().default(null),
  events: z.array(z.string().max(600)).nullable().default(null),
});
export type AgentRun = z.infer<typeof AgentRunSchema>;

export const NO_RUN_FACTS: Pick<
  AgentRun,
  'agent' | 'need' | 'urgent' | 'quiet' | 'startedAt' | 'attempt' | 'ending' | 'code' | 'events'
> = {
  agent: null,
  need: null,
  urgent: false,
  quiet: null,
  startedAt: null,
  attempt: null,
  ending: null,
  code: null,
  events: null,
};

export const agentRunKeyOf = ({ source, id }: Pick<AgentRun, 'source' | 'id'>): string =>
  `${source}:${id}`;

export const AgentSourceStatusSchema = z.enum(['ok', 'offline', 'signInRequired', 'notConfigured']);
export type AgentSourceStatus = z.infer<typeof AgentSourceStatusSchema>;

export const AgentSourceSnapshotSchema = z.object({
  source: AgentSourceKindSchema,
  status: AgentSourceStatusSchema,
  detail: z.string().nullable(),
  runs: z.array(AgentRunSchema),
  checkedAt: IsoDateTimeSchema,
  limited: z.boolean().default(false),
});
export type AgentSourceSnapshot = z.infer<typeof AgentSourceSnapshotSchema>;

export const AgentOverviewSchema = z.array(AgentSourceSnapshotSchema);
export type AgentOverview = z.infer<typeof AgentOverviewSchema>;

export const AgentOverviewEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('source.changed'), snapshot: AgentSourceSnapshotSchema }),
  z.object({ type: z.literal('source.removed'), source: AgentSourceKindSchema }),
  z.object({ type: z.literal('reset') }),
]);
export type AgentOverviewEvent = z.infer<typeof AgentOverviewEventSchema>;

export const AgentRunOpenRequestSchema = z.object({
  run: z.string().min(1).max(600).nullable(),
  work: AgentWorkRefSchema.nullable(),
});
export type AgentRunOpenRequest = z.infer<typeof AgentRunOpenRequestSchema>;
