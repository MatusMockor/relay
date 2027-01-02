import { z } from 'zod';
import { AgentSourceKindSchema } from './agent-overview';

export const MutedAgentSourcesSchema = z
  .array(AgentSourceKindSchema)
  .transform((kinds) => AgentSourceKindSchema.options.filter((kind) => kinds.includes(kind)));

export const AgentNotificationsSchema = z.object({
  waiting: z.boolean().default(true),
  failed: z.boolean().default(true),
  done: z.boolean().default(false),
  muted: MutedAgentSourcesSchema.default(() => []),
});
export type AgentNotifications = z.infer<typeof AgentNotificationsSchema>;

export const AgentNotificationsPatchSchema = z.object({
  waiting: z.boolean().optional(),
  failed: z.boolean().optional(),
  done: z.boolean().optional(),
  muted: MutedAgentSourcesSchema.optional(),
});
export type AgentNotificationsPatch = z.infer<typeof AgentNotificationsPatchSchema>;

export const defaultAgentNotifications = (): AgentNotifications => ({
  waiting: true,
  failed: true,
  done: false,
  muted: [],
});

export const mergeAgentNotifications = (
  current: AgentNotifications,
  patch: AgentNotificationsPatch | undefined,
): AgentNotifications => ({
  waiting: patch?.waiting ?? current.waiting,
  failed: patch?.failed ?? current.failed,
  done: patch?.done ?? current.done,
  muted: patch?.muted ?? current.muted,
});
