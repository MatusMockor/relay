import type { IpcInvokeHandlers } from '@relay/local-runtime/ipc';
import type { WindowRecoveryCopies } from '../recovery/window-recovery-copies';

const OK = { ok: true as const };

export const createRecoveryCopyHandlers = (copies: WindowRecoveryCopies): IpcInvokeHandlers => ({
  'app.recovery.list': (_input, { ownerId }) => copies.list(ownerId),
  'app.recovery.put': async (copy, { ownerId }) => {
    await copies.put(copy, ownerId);
    return OK;
  },
  'app.recovery.remove': async ({ id }, { ownerId }) => {
    await copies.remove(id, ownerId);
    return OK;
  },
  'app.recovery.claim': ({ id }, { ownerId }) => copies.claim(id, ownerId),
  'app.recovery.release': ({ id }, { ownerId }) => {
    copies.release(id, ownerId);
    return OK;
  },
});
