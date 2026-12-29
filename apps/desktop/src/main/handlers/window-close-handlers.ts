import { streamHub } from '@relay/local-runtime';
import type { IpcInvokeHandlers, IpcStreamHandlers } from '@relay/local-runtime/ipc';
import type { WindowCloseGuard } from '../window/window-close-guard';

const MAX_BUFFERED_REQUESTS = 4;

export const createWindowCloseStreamHandlers = (guard: WindowCloseGuard): IpcStreamHandlers => ({
  'app.window.closing': (_input, signal, { ownerId }) =>
    streamHub(guard.requestsOf(ownerId), signal, MAX_BUFFERED_REQUESTS),
});

export const createWindowCloseInvokeHandlers = (guard: WindowCloseGuard): IpcInvokeHandlers => ({
  'app.window.saved': ({ request }, { ownerId }) => {
    guard.saved(request, ownerId);
    return { ok: true as const };
  },
});
