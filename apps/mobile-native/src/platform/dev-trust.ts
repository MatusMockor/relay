import { createDevTrust, type DevTrust, NO_DEV_TRUST } from '@relay/react-native-node/sockets';
import { z } from 'zod';

const E2eTrustExtraSchema = z.object({
  e2eTrust: z.object({
    pins: z.array(
      z.object({ port: z.number().int().positive().max(65_535), certificatePem: z.string() }),
    ),
  }),
});

const hasE2eTrust = (extra: unknown): boolean =>
  typeof extra === 'object' && extra !== null && Reflect.get(extra, 'e2eTrust') !== undefined;

const warnOnConsole = (line: string): void => {
  console.warn(line);
};

export const devTrust = (
  extra: unknown,
  warn: (line: string) => void = warnOnConsole,
): DevTrust => {
  const configured = E2eTrustExtraSchema.safeParse(extra);
  if (!configured.success && hasE2eTrust(extra)) {
    warn(`Ignoring the e2e trust configuration: ${configured.error.message}`);
    return NO_DEV_TRUST;
  }
  if (!configured.success) {
    return NO_DEV_TRUST;
  }
  try {
    return createDevTrust(configured.data.e2eTrust.pins);
  } catch (error) {
    warn(`Ignoring the e2e trust pins: ${String(error)}`);
    return NO_DEV_TRUST;
  }
};
