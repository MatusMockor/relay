import { z } from 'zod';
import { OkResponseSchema } from '../api/common';
import { RecoveryCopyIdSchema, RecoveryCopySchema } from '../domain/recovery-copy';
import { invokeChannel } from './define';

export const recoveryInvokeChannels = {
  'mail.recovery.list': invokeChannel(z.undefined(), z.array(RecoveryCopySchema)),
  'mail.recovery.put': invokeChannel(RecoveryCopySchema, OkResponseSchema),
  'mail.recovery.remove': invokeChannel(z.object({ id: RecoveryCopyIdSchema }), OkResponseSchema),
};
