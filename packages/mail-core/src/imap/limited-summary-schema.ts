import type { FetchMessageObject } from 'imapflow';
import { z } from 'zod';

const LimitedSummarySchema = z.object({
  uid: z.number().int().positive(),
  flags: z.instanceof(Set),
  internalDate: z.union([z.date(), z.string().min(1)]),
  size: z.number().int().nonnegative(),
  bodyStructure: z.object({ type: z.string().min(1) }),
  headers: z.instanceof(Buffer).refine((headers) => headers.length > 0),
});

export const completeLimitedSummary = (message: FetchMessageObject): boolean =>
  LimitedSummarySchema.safeParse(message).success;
