import { oauthProviderSettings } from '@relay/engine';
import type { DevRoutes } from '@relay/react-native-node/sockets';
import {
  E2eGoogleExtraSchema,
  GoogleOAuthExtraSchema,
  googleIosRedirectUri,
  type MobileGoogleConfig,
} from '@relay/shared/domain';
import { E2E_BUNDLE_IDENTIFIER } from '../../app-variant';
import { devRoutes } from './dev-routes';
import { e2eExtraOf, type ExtraWarning, warnOnConsole } from './e2e-extra';

const E2E_GOOGLE = { key: 'e2eGoogle', label: 'Google', schema: E2eGoogleExtraSchema };

type ProductionGoogleConfig = Pick<MobileGoogleConfig, 'clientId' | 'redirectUri'>;

const routesGmail = (routes: DevRoutes): boolean => {
  const { imap, smtp } = oauthProviderSettings('gmail', '');
  return [imap, smtp].every(({ host, port }) => routes.routeFor(host, port).host !== host);
};

const e2eGoogleConfig = (
  extra: unknown,
  production: ProductionGoogleConfig,
  warn: ExtraWarning,
): MobileGoogleConfig | undefined => {
  const test = e2eExtraOf(extra, E2E_BUNDLE_IDENTIFIER, E2E_GOOGLE, warn);
  if (test === undefined) {
    warn('Google sign-in is off: the e2e build has no valid test endpoints');
    return undefined;
  }
  if (!routesGmail(devRoutes(extra, E2E_BUNDLE_IDENTIFIER, warn))) {
    warn('Google sign-in is off: the e2e build does not route the Gmail servers');
    return undefined;
  }
  return { ...production, ...test.e2eGoogle, ephemeralSession: true };
};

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
  if (nativeBundleIdentifier === E2E_BUNDLE_IDENTIFIER) {
    return e2eGoogleConfig(extra, production, warn);
  }
  e2eExtraOf(extra, nativeBundleIdentifier, E2E_GOOGLE, warn);
  return { ...production, ephemeralSession: false };
};
