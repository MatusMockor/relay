import { EngineError } from '@relay/engine';
import type {
  GoogleAuthorizer,
  GoogleClientConfig,
  GoogleClientConfigSource,
} from '@relay/local-runtime';
import type { TokenTransport } from '@relay/mail-core';
import type { MobileGoogleConfig } from '@relay/shared/domain';

export class GoogleSignInNotConfiguredError extends EngineError {
  constructor() {
    super('validation_failed', 'Prihlásenie cez Google v tejto verzii aplikácie nie je nastavené.');
  }
}

const clientConfigOf = (config: MobileGoogleConfig): GoogleClientConfig => ({
  clientId: config.clientId,
  clientSecret: null,
  ...(config.tokenEndpoint === undefined ? {} : { tokenEndpoint: config.tokenEndpoint }),
  ...(config.authEndpoint === undefined ? {} : { authEndpoint: config.authEndpoint }),
});

export const mobileGoogleClient = (
  config: MobileGoogleConfig | undefined,
): GoogleClientConfigSource => ({
  load: () => {
    if (config === undefined) {
      return Promise.reject(new GoogleSignInNotConfiguredError());
    }
    return Promise.resolve(clientConfigOf(config));
  },
});

export const notConfiguredAuthorizer: GoogleAuthorizer = {
  authorize: () => Promise.reject(new GoogleSignInNotConfiguredError()),
};

export const notConfiguredTokenTransport: TokenTransport = {
  postForm: () => Promise.reject(new GoogleSignInNotConfiguredError()),
};
