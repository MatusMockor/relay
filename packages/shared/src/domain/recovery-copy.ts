import { z } from 'zod';
import { DraftAttachmentSchema, DraftContentSchema } from './draft';
import { MessageIdHeaderSchema } from './message-id-header';
import { IsoDateTimeSchema } from './primitives';

const MAX_UNFINISHED_LINE = 200_000;
const MAX_UNFINISHED_BODY = 10_000_000;
const MAX_UNFINISHED_ITEMS = 1_000;

export const RecoveryCopyIdSchema = z.uuid();
export type RecoveryCopyId = z.infer<typeof RecoveryCopyIdSchema>;

export const RecoveryStageSchema = z.enum(['writing', 'sending']);
export type RecoveryStage = z.infer<typeof RecoveryStageSchema>;

const UnfinishedAddressesSchema = z
  .array(
    z.object({
      name: z.string().max(MAX_UNFINISHED_LINE).nullable(),
      email: z.string().max(MAX_UNFINISHED_LINE),
    }),
  )
  .max(MAX_UNFINISHED_ITEMS);

export const RecoveryContentSchema = DraftContentSchema.extend({
  to: UnfinishedAddressesSchema,
  cc: UnfinishedAddressesSchema,
  bcc: UnfinishedAddressesSchema,
  subject: z.string().max(MAX_UNFINISHED_LINE),
  body: z.string().max(MAX_UNFINISHED_BODY),
  attachments: z.array(DraftAttachmentSchema).max(MAX_UNFINISHED_ITEMS),
});
export type RecoveryContent = z.infer<typeof RecoveryContentSchema>;

export const RecoveryCopySchema = z.object({
  id: RecoveryCopyIdSchema,
  content: RecoveryContentSchema,
  stage: RecoveryStageSchema,
  messageIdHeader: MessageIdHeaderSchema.nullable(),
  savedAt: IsoDateTimeSchema,
});
export type RecoveryCopy = z.infer<typeof RecoveryCopySchema>;

export const RecoveryClaimSchema = z.enum(['claimed', 'busy', 'gone']);
export type RecoveryClaim = z.infer<typeof RecoveryClaimSchema>;
