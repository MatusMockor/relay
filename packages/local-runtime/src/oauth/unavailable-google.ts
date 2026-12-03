import type { GoogleAuthorizer } from './google-authorizer';
import type { GoogleClientConfigSource } from './google-client-config-source';

export const unconfiguredGoogleClient: GoogleClientConfigSource = {
  load: () => Promise.reject(new Error('Google OAuth is not configured')),
};

export const refusingGoogleAuthorizer: GoogleAuthorizer = {
  authorize: () => Promise.reject(new Error('Google sign-in is not available')),
};
