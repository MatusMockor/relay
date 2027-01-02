import { z } from 'zod';
import { AgentRunStateSchema } from './agent-overview';
import { AgentWorkRefSchema, AgentWorkSourceKindSchema } from './agent-work-ref';
import { IsoDateTimeSchema } from './primitives';

export const MAX_AGENT_WORK_QUERY = 200;
export const MAX_AGENT_WORK_HITS = 100;

const LabelSchema = z.string().max(2_000);

export const AgentWorkSearchInputSchema = z.object({
  source: AgentWorkSourceKindSchema,
  query: z.string().trim().min(1).max(MAX_AGENT_WORK_QUERY),
});
export type AgentWorkSearchInput = z.infer<typeof AgentWorkSearchInputSchema>;

export const AgentWorkHitSchema = z.object({
  ref: AgentWorkRefSchema,
  title: LabelSchema,
  place: LabelSchema.nullable(),
  code: LabelSchema.nullable(),
  at: IsoDateTimeSchema.nullable(),
  state: AgentRunStateSchema.nullable(),
});
export type AgentWorkHit = z.infer<typeof AgentWorkHitSchema>;

export const AgentWorkSearchSchema = z.object({
  hits: z.array(AgentWorkHitSchema).max(MAX_AGENT_WORK_HITS),
  complete: z.boolean(),
});
export type AgentWorkSearch = z.infer<typeof AgentWorkSearchSchema>;
