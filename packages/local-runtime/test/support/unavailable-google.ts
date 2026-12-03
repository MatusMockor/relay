import type { GoogleAuthorizer } from '../../src/oauth/google-authorizer';
import type { GoogleClientConfigSource } from '../../src/oauth/google-client-config-source';

export const unconfiguredGoogleClient: GoogleClientConfigSource = {
  load: () => Promise.reject(new Error('Google OAuth is not configured in this test')),
};

export const refusingGoogleAuthorizer: GoogleAuthorizer = {
  authorize: () => Promise.reject(new Error('Google sign-in is not available in this test')),
};
