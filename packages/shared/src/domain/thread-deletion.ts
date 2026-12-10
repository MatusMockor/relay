import { z } from 'zod';
import { ThreadIdSchema } from './ids';
import { ThreadSummarySchema } from './thread';

export const ThreadDeletionSchema = z.object({
  threadId: ThreadIdSchema,
  deleted: z.number().int().nonnegative(),
  kept: z.number().int().nonnegative(),
  unknown: z.number().int().nonnegative(),
  thread: ThreadSummarySchema.nullable(),
});
export type ThreadDeletion = z.infer<typeof ThreadDeletionSchema>;
