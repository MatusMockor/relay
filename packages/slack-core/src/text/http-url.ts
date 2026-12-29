import { ChatHttpUrlSchema } from '@relay/shared/domain';

export const httpUrlOrNull = (value: unknown): string | null => {
  const parsed = ChatHttpUrlSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
};
