import { z } from 'zod';

const appVariantSchema = z.enum(['production', 'e2e']);

export type AppVariant = z.infer<typeof appVariantSchema>;

export const appVariantOf = (value: unknown): AppVariant => {
  const parsed = appVariantSchema.safeParse(value);
  if (!parsed.success) {
    return 'production';
  }
  return parsed.data;
};
