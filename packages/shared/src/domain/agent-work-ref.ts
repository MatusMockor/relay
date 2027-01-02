import { z } from 'zod';

const ExternalIdSchema = z.string().min(1).max(512);

export const HermesWorkRefSchema = z.object({
  source: z.literal('hermes'),
  profile: z.string().min(1).max(200),
  sessionId: ExternalIdSchema,
});
export type HermesWorkRef = z.infer<typeof HermesWorkRefSchema>;

export const PaperclipWorkRefSchema = z.object({
  source: z.literal('paperclip'),
  companyId: z.uuid(),
  issueId: z.uuid(),
});
export type PaperclipWorkRef = z.infer<typeof PaperclipWorkRefSchema>;

export const AgentWorkRefSchema = z.discriminatedUnion('source', [
  HermesWorkRefSchema,
  PaperclipWorkRefSchema,
]);
export type AgentWorkRef = z.infer<typeof AgentWorkRefSchema>;

export const AgentWorkSourceKindSchema = z.enum(['hermes', 'paperclip']);
export type AgentWorkSourceKind = AgentWorkRef['source'];

export const AGENT_WORK_SOURCES: readonly AgentWorkSourceKind[] = AgentWorkSourceKindSchema.options;

export const agentWorkKeyOf = (ref: AgentWorkRef): string =>
  ref.source === 'hermes'
    ? `hermes:${encodeURIComponent(ref.profile)}/${encodeURIComponent(ref.sessionId)}`
    : `paperclip:${ref.companyId}/${ref.issueId}`;

export const sameAgentWork = (left: AgentWorkRef, right: AgentWorkRef): boolean =>
  agentWorkKeyOf(left) === agentWorkKeyOf(right);
