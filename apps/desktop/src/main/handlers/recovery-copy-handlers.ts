import type { IpcInvokeHandlers } from '@relay/local-runtime/ipc';
import type { WindowRecoveryCopies } from '../recovery/window-recovery-copies';

const OK = { ok: true as const };

export const createRecoveryCopyHandlers = (copies: WindowRecoveryCopies): IpcInvokeHandlers => ({
  'mail.recovery.list': (_input, { ownerId }) => copies.list(ownerId),
  'mail.recovery.put': async (copy, { ownerId }) => {
    await copies.put(copy, ownerId);
    return OK;
  },
  'mail.recovery.remove': async ({ id }, { ownerId }) => {
    await copies.remove(id, ownerId);
    return OK;
  },
});
