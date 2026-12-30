import { z } from 'zod';
import { LauncherFailureReasonSchema } from './launcher';
import { LaunchActionSchema } from './launcher-catalog';
import { IsoDateTimeSchema } from './primitives';

export const DiscordCheckOutcomeSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('started'),
    environmentId: z.string().min(1),
    threadId: z.string().min(1),
    url: z.url({ protocol: /^https$/ }),
  }),
  z.object({
    status: z.literal('failed'),
    reason: LauncherFailureReasonSchema,
    detail: z.string(),
  }),
]);
export type DiscordCheckOutcome = z.infer<typeof DiscordCheckOutcomeSchema>;

export const DiscordCheckSchema = z.object({
  key: z.string().min(1),
  serverId: z.string().nullable(),
  channelId: z.string().min(1),
  channelName: z.string().nullable(),
  excerpt: z.string().nullable(),
  action: LaunchActionSchema,
  project: z.string().nullable(),
  model: z.string().nullable(),
  startedAt: IsoDateTimeSchema,
  outcome: DiscordCheckOutcomeSchema,
});
export type DiscordCheck = z.infer<typeof DiscordCheckSchema>;
