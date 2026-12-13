import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { GoogleIosClientIdSchema } from '@relay/shared/google-ios-client-id';
import type { ExpoConfig } from 'expo/config';
import { z } from 'zod';
import {
  type AppVariant,
  appVariantOf,
  E2E_BUNDLE_IDENTIFIER,
  PRODUCTION_BUNDLE_IDENTIFIER,
  refreshTaskIdentifier,
} from './app-variant.ts';
import { PRIVACY_MANIFEST } from './ios-privacy-manifest.ts';

interface VariantIdentity {
  readonly name: string;
  readonly bundleIdentifier: string;
}

const VARIANT_IDENTITIES: Record<AppVariant, VariantIdentity> = {
  production: { name: 'Relay', bundleIdentifier: PRODUCTION_BUNDLE_IDENTIFIER },
  e2e: { name: 'Relay E2E', bundleIdentifier: E2E_BUNDLE_IDENTIFIER },
};

const EAS_OWNER = 'codevoapps-team';
const EAS_PROJECT_ID = '36005aa3-b73e-4c5d-968b-01b331c60607';
const MARKETING_VERSION = '1.0.0';
const SPLASH_SCREEN = {
  image: './assets/splash-icon.png',
  imageWidth: 160,
  resizeMode: 'contain',
  backgroundColor: '#0d0f14',
};

const coreRuntimeSchema = z.enum(['worker', 'in-process']).catch('worker');

const testCertificate = (fileName: string): string => {
  const packageRoot = dirname(require.resolve('@relay/react-native-node/package.json'));
  return readFileSync(join(packageRoot, 'test', 'fixtures', fileName), 'utf8');
};

const e2eTrust = () => {
  const greenMail = testCertificate('greenmail-cert.pem');
  const startTls = testCertificate('starttls-cert.pem');
  return {
    pins: [
      { port: 3993, certificatePem: greenMail },
      { port: 3465, certificatePem: greenMail },
      { port: 3587, certificatePem: startTls },
      { port: 3144, certificatePem: startTls },
    ],
  };
};

const E2E_GOOGLE_IOS_CLIENT_ID = '000000000000-relaye2e.apps.googleusercontent.com';

const E2E_GOOGLE = {
  authEndpoint: 'http://127.0.0.1:8096/auth',
  tokenEndpoint: 'http://127.0.0.1:8096/token',
};

const E2E_ROUTES = [
  { from: { host: 'imap.gmail.com', port: 993 }, to: { host: '127.0.0.1', port: 3993 } },
  { from: { host: 'smtp.gmail.com', port: 465 }, to: { host: '127.0.0.1', port: 3465 } },
];

const googleOAuthOf = (clientId: string | undefined): Record<string, unknown> => {
  if (clientId === undefined && process.env.EAS_BUILD === 'true') {
    throw new Error('RELAY_GOOGLE_IOS_CLIENT_ID must be set for an EAS build');
  }
  if (clientId === undefined) {
    return {};
  }
  const parsed = GoogleIosClientIdSchema.safeParse(clientId);
  if (!parsed.success) {
    throw new Error(
      'RELAY_GOOGLE_IOS_CLIENT_ID is not an iOS OAuth client ID (<number>-<hash>.apps.googleusercontent.com)',
    );
  }
  return { googleOAuth: { iosClientId: parsed.data } };
};

const variantExtra = (variant: AppVariant): Record<string, unknown> => {
  if (variant !== 'e2e') {
    return googleOAuthOf(process.env.RELAY_GOOGLE_IOS_CLIENT_ID);
  }
  return {
    e2eTrust: e2eTrust(),
    e2eHoldHistory: true,
    e2eQuietLogs: true,
    googleOAuth: { iosClientId: E2E_GOOGLE_IOS_CLIENT_ID },
    e2eGoogle: E2E_GOOGLE,
    e2eRoutes: E2E_ROUTES,
  };
};

const E2E_INFO_PLIST = {
  EXDevMenuShowsAtLaunch: false,
  EXDevMenuIsOnboardingFinished: true,
  EXDevMenuShowFloatingActionButton: false,
  NSAppTransportSecurity: { NSAllowsLocalNetworking: true },
};

const backgroundRefreshPlist = (bundleIdentifier: string) => ({
  UIBackgroundModes: ['fetch'],
  BGTaskSchedulerPermittedIdentifiers: [refreshTaskIdentifier(bundleIdentifier)],
});

const variantInfoPlist = (variant: AppVariant, bundleIdentifier: string) => {
  const shared = {
    ITSAppUsesNonExemptEncryption: false,
    ...backgroundRefreshPlist(bundleIdentifier),
  };
  if (variant !== 'e2e') {
    return shared;
  }
  return { ...E2E_INFO_PLIST, ...shared };
};

export default (): ExpoConfig => {
  const variant = appVariantOf(process.env.RELAY_APP_VARIANT);
  const identity = VARIANT_IDENTITIES[variant];
  return {
    name: identity.name,
    owner: EAS_OWNER,
    slug: 'relay',
    version: MARKETING_VERSION,
    orientation: 'portrait',
    userInterfaceStyle: 'dark',
    icon: './assets/icon.png',
    ios: {
      bundleIdentifier: identity.bundleIdentifier,
      supportsTablet: false,
      infoPlist: variantInfoPlist(variant, identity.bundleIdentifier),
      privacyManifests: PRIVACY_MANIFEST,
    },
    plugins: ['expo-secure-store', 'expo-font', ['expo-splash-screen', SPLASH_SCREEN]],
    extra: {
      eas: { projectId: EAS_PROJECT_ID },
      coreRuntime: coreRuntimeSchema.parse(process.env.EXPO_PUBLIC_RELAY_CORE_RUNTIME),
      ...variantExtra(variant),
    },
  };
};
