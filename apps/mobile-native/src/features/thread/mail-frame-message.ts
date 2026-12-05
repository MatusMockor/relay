import { z } from 'zod';

export const MailFrameCauseSchema = z.enum(['content', 'resize']);
export type MailFrameCause = z.infer<typeof MailFrameCauseSchema>;

export const MailFrameMessageSchema = z.object({
  type: z.literal('height'),
  value: z.number().nonnegative(),
  cause: MailFrameCauseSchema,
});
export type MailFrameMessage = z.infer<typeof MailFrameMessageSchema>;

const parsedJson = (data: string): unknown => {
  try {
    return JSON.parse(data);
  } catch {
    return null;
  }
};

export const readMailFrameMessage = (data: unknown): MailFrameMessage | null => {
  if (typeof data !== 'string') {
    return null;
  }
  const parsed = MailFrameMessageSchema.safeParse(parsedJson(data));
  return parsed.success ? parsed.data : null;
};
