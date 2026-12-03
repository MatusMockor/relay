import { z } from 'zod';
import { LabelIdSchema, SplitIdSchema } from './ids';
import { EmailAddressSchema } from './primitives';

const NOTIFICATION_EXCEPTIONS_MAX = 200;

export const NotificationExceptionModeSchema = z.enum(['never', 'digest', 'always']);
export type NotificationExceptionMode = z.infer<typeof NotificationExceptionModeSchema>;

export const NotificationExceptionTargetSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('folder'), labelId: LabelIdSchema }),
  z.object({ kind: z.literal('split'), splitId: SplitIdSchema }),
  z.object({ kind: z.literal('sender'), email: EmailAddressSchema }),
]);
export type NotificationExceptionTarget = z.infer<typeof NotificationExceptionTargetSchema>;

export const NotificationExceptionSchema = z.object({
  id: z.string().min(1).max(400),
  target: NotificationExceptionTargetSchema,
  mode: NotificationExceptionModeSchema,
});
export type NotificationException = z.infer<typeof NotificationExceptionSchema>;

export const NotificationExceptionsSchema = z
  .array(NotificationExceptionSchema)
  .max(NOTIFICATION_EXCEPTIONS_MAX);

export const notificationExceptionId = (target: NotificationExceptionTarget): string => {
  if (target.kind === 'folder') {
    return `folder:${target.labelId}`;
  }
  if (target.kind === 'split') {
    return `split:${target.splitId}`;
  }
  return `sender:${target.email.toLowerCase()}`;
};
