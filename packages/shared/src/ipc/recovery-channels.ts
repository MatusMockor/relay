import { z } from 'zod';
import { OkResponseSchema } from '../api/common';
import { RecoveryCopyIdSchema, RecoveryCopySchema } from '../domain/recovery-copy';
import { invokeChannel } from './define';

export const recoveryInvokeChannels = {
  'app.recovery.list': invokeChannel(z.undefined(), z.array(RecoveryCopySchema)),
  'app.recovery.put': invokeChannel(RecoveryCopySchema, OkResponseSchema),
  'app.recovery.remove': invokeChannel(z.object({ id: RecoveryCopyIdSchema }), OkResponseSchema),
};
