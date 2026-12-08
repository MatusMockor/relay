import {
  E2eGoogleExtraSchema,
  GoogleOAuthExtraSchema,
  googleIosRedirectUri,
  type MobileGoogleConfig,
} from '@relay/shared/domain';
import { e2eExtraOf, type ExtraWarning, warnOnConsole } from './e2e-extra';

const E2E_GOOGLE = { key: 'e2eGoogle', label: 'Google', schema: E2eGoogleExtraSchema };

export const googleSignInConfig = (
  extra: unknown,
  nativeBundleIdentifier: string | undefined,
  warn: ExtraWarning = warnOnConsole,
): MobileGoogleConfig | undefined => {
  const oauth = GoogleOAuthExtraSchema.safeParse(extra);
  if (!oauth.success) {
    return undefined;
  }
  const clientId = oauth.data.googleOAuth.iosClientId;
  const production = { clientId, redirectUri: googleIosRedirectUri(clientId) };
  const test = e2eExtraOf(extra, nativeBundleIdentifier, E2E_GOOGLE, warn);
  if (test === undefined) {
    return { ...production, ephemeralSession: false };
  }
  return { ...production, ...test.e2eGoogle, ephemeralSession: true };
};
