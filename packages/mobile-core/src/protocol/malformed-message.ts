import { z } from 'zod';

const TypedSchema = z.object({ type: z.string().min(1).max(64) });

export const describeMalformed = (direction: string, raw: unknown): string => {
  const typed = TypedSchema.safeParse(raw);
  const suffix = typed.success ? ` (type "${typed.data.type}")` : '';
  return `Dropped a malformed message ${direction}${suffix}`;
};
