import { z } from 'zod';

const TextBodySchema = z.string().nullable();

export const MailPageResultSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('ready'),
    page: z.string(),
    remote: z.boolean(),
    skippedImages: z.number().int().nonnegative(),
    incomplete: z.boolean(),
    textBody: TextBodySchema,
  }),
  z.object({ status: z.literal('empty'), textBody: TextBodySchema }),
  z.object({ status: z.literal('failed'), textBody: TextBodySchema }),
  z.object({ status: z.literal('offline') }),
  z.object({ status: z.literal('gone') }),
  z.object({ status: z.literal('too_large') }),
]);
export type MailPageResult = z.infer<typeof MailPageResultSchema>;
