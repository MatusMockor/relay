import { z } from 'zod';
import { TimestampSchema } from '../core/timestamp';

export const T3RpcReplySchema = z.object({
  error: z.object({ code: z.number() }).nullish(),
  result: z
    .object({
      isError: z.boolean().optional(),
      structuredContent: z.unknown().optional(),
      content: z.array(z.object({ text: z.string().optional() })).optional(),
    })
    .nullish(),
});
export type T3RpcReply = z.infer<typeof T3RpcReplySchema>;

export const T3FailureSchema = z.object({ code: z.string() });

export const T3EnvironmentLinksSchema = z.object({
  environmentId: z.string().min(1),
  links: z.array(
    z.object({ environmentId: z.string().min(1), label: z.string(), status: z.string() }),
  ),
});

export const T3ProjectPageSchema = z.object({
  projects: z.array(z.object({ id: z.string(), title: z.string() })),
  nextCursor: z.number().nullable(),
});

export const T3ThreadSchema = z.object({
  threadId: z.string().min(1),
  projectId: z.string().optional(),
  title: z.string(),
  status: z.string(),
  waitingForInput: z.boolean().optional(),
  latestRunId: z.string().nullish(),
  updatedAt: TimestampSchema,
});
export type T3Thread = z.infer<typeof T3ThreadSchema>;

export const T3ThreadPageSchema = z.object({
  threads: z.array(T3ThreadSchema),
  nextCursor: z.number().nullable(),
});

export const T3RegisteredClientSchema = z.object({ client_id: z.string().min(1) });
export const T3DecisionSchema = z.object({ redirectTo: z.url() });
export const T3TokenSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().nonnegative(),
  scope: z.string(),
});
