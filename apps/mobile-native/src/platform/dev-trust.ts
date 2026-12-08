import { createDevTrust, type DevTrust, NO_DEV_TRUST } from '@relay/react-native-node/sockets';
import { z } from 'zod';
import { e2eExtraOf, type ExtraWarning, warnOnConsole } from './e2e-extra';

const E2eTrustExtraSchema = z.object({
  e2eTrust: z.object({
    pins: z.array(
      z.object({ port: z.number().int().positive().max(65_535), certificatePem: z.string() }),
    ),
  }),
});

const E2E_TRUST = { key: 'e2eTrust', label: 'trust', schema: E2eTrustExtraSchema };

export const devTrust = (
  extra: unknown,
  nativeBundleIdentifier: string | undefined,
  warn: ExtraWarning = warnOnConsole,
): DevTrust => {
  const configured = e2eExtraOf(extra, nativeBundleIdentifier, E2E_TRUST, warn);
  if (configured === undefined) {
    return NO_DEV_TRUST;
  }
  try {
    return createDevTrust(configured.e2eTrust.pins);
  } catch (error) {
    warn(`Ignoring the e2e trust pins: ${String(error)}`);
    return NO_DEV_TRUST;
  }
};
