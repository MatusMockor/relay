import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { ExpoConfig } from 'expo/config';
import { z } from 'zod';
import {
  type AppVariant,
  appVariantOf,
  E2E_BUNDLE_IDENTIFIER,
  PRODUCTION_BUNDLE_IDENTIFIER,
} from './app-variant.ts';

interface VariantIdentity {
  readonly name: string;
  readonly bundleIdentifier: string;
}

const VARIANT_IDENTITIES: Record<AppVariant, VariantIdentity> = {
  production: { name: 'Relay', bundleIdentifier: PRODUCTION_BUNDLE_IDENTIFIER },
  e2e: { name: 'Relay E2E', bundleIdentifier: E2E_BUNDLE_IDENTIFIER },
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

const variantExtra = (variant: AppVariant): Record<string, unknown> => {
  if (variant !== 'e2e') {
    return {};
  }
  return { e2eTrust: e2eTrust(), e2eHoldHistory: true, e2eQuietLogs: true };
};

export default (): ExpoConfig => {
  const variant = appVariantOf(process.env.RELAY_APP_VARIANT);
  const identity = VARIANT_IDENTITIES[variant];
  return {
    name: identity.name,
    slug: 'relay',
    version: '0.0.0',
    orientation: 'portrait',
    userInterfaceStyle: 'dark',
    ios: {
      bundleIdentifier: identity.bundleIdentifier,
      supportsTablet: false,
    },
    plugins: ['expo-secure-store', 'expo-font'],
    extra: {
      coreRuntime: coreRuntimeSchema.parse(process.env.EXPO_PUBLIC_RELAY_CORE_RUNTIME),
      ...variantExtra(variant),
    },
  };
};
