import { streamHub } from '@relay/local-runtime';
import type { IpcInvokeHandlers, IpcStreamHandlers } from '@relay/local-runtime/ipc';
import type { WindowCloseGuard } from '../window/window-close-guard';

const OK = { ok: true as const };
const MAX_BUFFERED_REQUESTS = 4;

export const createWindowCloseStreamHandlers = (guard: WindowCloseGuard): IpcStreamHandlers => ({
  'app.window.closing': (_input, signal, { ownerId }) =>
    streamHub(guard.requestsOf(ownerId), signal, MAX_BUFFERED_REQUESTS),
});

export const createWindowCloseInvokeHandlers = (guard: WindowCloseGuard): IpcInvokeHandlers => ({
  'app.window.saved': ({ request }, { ownerId }) => {
    guard.saved(request, ownerId);
    return OK;
  },
  'app.window.stay': ({ request }, { ownerId }) => {
    guard.stay(request, ownerId);
    return OK;
  },
});
