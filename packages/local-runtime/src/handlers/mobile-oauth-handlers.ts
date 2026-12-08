import { ValidationError } from '@relay/engine';
import { MobileGoogleAuthorizeInputSchema } from '@relay/shared/domain';
import type { IpcInvokeHandlers, IpcInvokeInputSchemas } from '../ipc/invoke-router';
import type { GoogleOAuthCoordinator } from '../oauth/google-oauth-coordinator';

const AUTHORIZE_CHANNEL = 'oauth.google.authorize';

export const MOBILE_OAUTH_INPUTS: IpcInvokeInputSchemas = {
  [AUTHORIZE_CHANNEL]: MobileGoogleAuthorizeInputSchema,
};

export const createMobileOAuthHandlers = (
  coordinator: GoogleOAuthCoordinator,
): IpcInvokeHandlers => ({
  [AUTHORIZE_CHANNEL]: async (input) => {
    const parsed = MobileGoogleAuthorizeInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(`Invalid input for "${AUTHORIZE_CHANNEL}"`);
    }
    return coordinator.authorize(parsed.data);
  },
  'oauth.google.cancel': () => {
    coordinator.cancel();
    return { ok: true };
  },
});
