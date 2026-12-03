import type { GoogleClientValues } from '@relay/local-runtime';

export const bakedGoogleClient: GoogleClientValues = {
  clientId: import.meta.env.RELAY_BAKED_GOOGLE_CLIENT_ID,
  clientSecret: import.meta.env.RELAY_BAKED_GOOGLE_CLIENT_SECRET,
};
