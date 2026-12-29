import { z } from 'zod';
import { DraftContentSchema } from './draft';
import { DraftIdSchema } from './ids';
import { MessageIdHeaderSchema } from './message-id-header';
import { IsoDateTimeSchema } from './primitives';

export const RecoveryCopyIdSchema = z.uuid();
export type RecoveryCopyId = z.infer<typeof RecoveryCopyIdSchema>;

export const RecoveryStageSchema = z.enum(['writing', 'sending']);
export type RecoveryStage = z.infer<typeof RecoveryStageSchema>;

export const RecoveryCopySchema = z.object({
  id: RecoveryCopyIdSchema,
  content: DraftContentSchema,
  draftId: DraftIdSchema.nullable(),
  draftUpdatedAt: IsoDateTimeSchema.nullable(),
  stage: RecoveryStageSchema,
  messageIdHeader: MessageIdHeaderSchema.nullable(),
  savedAt: IsoDateTimeSchema,
});
export type RecoveryCopy = z.infer<typeof RecoveryCopySchema>;
