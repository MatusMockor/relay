import { z } from 'zod';

export const HermesTokenReplySchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
});

export const HermesTicketSchema = z.object({ ticket: z.string().min(1) });

export const HermesFrameSchema = z.object({
  id: z.union([z.number(), z.string()]).nullish(),
  result: z.unknown().optional(),
  error: z.object({ code: z.number() }).nullish(),
});

export const HermesProfilesSchema = z.object({
  profiles: z.array(z.object({ name: z.string().min(1), display_name: z.string().nullish() })),
});

export const HermesActiveSessionSchema = z.object({
  id: z.string().min(1),
  title: z.string().nullish(),
  preview: z.string().nullish(),
  status: z.string(),
  message_count: z.number().nullish(),
  started_at: z.number(),
  last_active: z.number().nullish(),
});
export type HermesActiveSession = z.infer<typeof HermesActiveSessionSchema>;

export const HermesActiveListSchema = z.object({ sessions: z.array(HermesActiveSessionSchema) });

export const HermesListedSessionSchema = z.object({
  id: z.string().min(1),
  title: z.string().nullish(),
  preview: z.string().nullish(),
  message_count: z.number().nullish(),
  running: z.boolean().nullish(),
  started_at: z.number(),
  last_active_at: z.number().nullish(),
});
export type HermesListedSession = z.infer<typeof HermesListedSessionSchema>;

export const HermesSessionListSchema = z.object({
  sessions: z.array(HermesListedSessionSchema),
  next_cursor: z.string().nullish(),
});
