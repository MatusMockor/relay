import { z } from 'zod';

const appVariantSchema = z.enum(['production', 'e2e']);

export type AppVariant = z.infer<typeof appVariantSchema>;

export const PRODUCTION_BUNDLE_IDENTIFIER = 'sk.relay.mobile';
export const E2E_BUNDLE_IDENTIFIER = 'sk.relay.mobile.e2e';

export const appVariantOf = (value: unknown): AppVariant => {
  const parsed = appVariantSchema.safeParse(value);
  if (!parsed.success) {
    return 'production';
  }
  return parsed.data;
};

export const refreshTaskIdentifier = (bundleIdentifier: string): string =>
  `${bundleIdentifier}.refresh`;
