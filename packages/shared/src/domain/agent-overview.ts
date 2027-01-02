import { z } from 'zod';
import { AgentWorkRefSchema } from './agent-work-ref';
import { IsoDateTimeSchema } from './primitives';

export const AgentSourceKindSchema = z.enum(['t3', 'hermes', 'paperclip']);
export type AgentSourceKind = z.infer<typeof AgentSourceKindSchema>;

export const AgentRunStateSchema = z.enum(['working', 'needsMe', 'failed', 'done']);
export type AgentRunState = z.infer<typeof AgentRunStateSchema>;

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
});
export type AgentRun = z.infer<typeof AgentRunSchema>;

export const AgentSourceStatusSchema = z.enum(['ok', 'offline', 'signInRequired', 'notConfigured']);
export type AgentSourceStatus = z.infer<typeof AgentSourceStatusSchema>;

export const AgentSourceSnapshotSchema = z.object({
  source: AgentSourceKindSchema,
  status: AgentSourceStatusSchema,
  detail: z.string().nullable(),
  runs: z.array(AgentRunSchema),
  checkedAt: IsoDateTimeSchema,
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
