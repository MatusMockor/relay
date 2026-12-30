import { z } from 'zod';
import { OkResponseSchema } from '../api/common';
import {
  RecoveryClaimSchema,
  RecoveryCopyIdSchema,
  RecoveryCopySchema,
} from '../domain/recovery-copy';
import { invokeChannel } from './define';

const RecoveryCopyRefSchema = z.object({ id: RecoveryCopyIdSchema });

export const recoveryInvokeChannels = {
  'app.recovery.list': invokeChannel(z.undefined(), z.array(RecoveryCopySchema)),
  'app.recovery.put': invokeChannel(RecoveryCopySchema, OkResponseSchema),
  'app.recovery.remove': invokeChannel(RecoveryCopyRefSchema, OkResponseSchema),
  'app.recovery.claim': invokeChannel(RecoveryCopyRefSchema, RecoveryClaimSchema),
  'app.recovery.release': invokeChannel(RecoveryCopyRefSchema, OkResponseSchema),
};
