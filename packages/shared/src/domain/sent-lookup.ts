import { z } from 'zod';
import { AccountIdSchema } from './ids';
import { MessageIdHeaderSchema } from './message-id-header';

export const SentLookupInputSchema = z.object({
  accountId: AccountIdSchema,
  messageIdHeader: MessageIdHeaderSchema,
});
export type SentLookupInput = z.infer<typeof SentLookupInputSchema>;

export const SentLookupSchema = z.object({
  status: z.enum(['sent', 'not_found', 'unknown']),
});
export type SentLookup = z.infer<typeof SentLookupSchema>;
