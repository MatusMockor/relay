import type { GoogleOAuthCoordinator } from '@relay/local-runtime';
import type { IpcInvokeHandlers } from '../ipc/invoke-router';

export const createOAuthHandlers = (coordinator: GoogleOAuthCoordinator): IpcInvokeHandlers => ({
  'oauth.google.authorize': (input) => coordinator.authorize(input),
  'oauth.google.cancel': () => {
    coordinator.cancel();
    return { ok: true };
  },
});
