import { createDevTrust, type DevTrust, NO_DEV_TRUST } from '@relay/react-native-node/sockets';
import { z } from 'zod';

const E2eTrustExtraSchema = z.object({
  e2eTrust: z.object({
    pins: z.array(z.object({ port: z.number(), certificatePem: z.string() })),
  }),
});

export const devTrust = (extra: unknown): DevTrust => {
  const configured = E2eTrustExtraSchema.safeParse(extra);
  if (!configured.success) {
    return NO_DEV_TRUST;
  }
  try {
    return createDevTrust(configured.data.e2eTrust.pins);
  } catch {
    return NO_DEV_TRUST;
  }
};
