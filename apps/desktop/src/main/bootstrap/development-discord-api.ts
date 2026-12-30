import { z } from 'zod';

const LocalAddressSchema = z.url({ protocol: /^http$/, hostname: /^127\.0\.0\.1$/ });

export const developmentDiscordApi = (
  isPackaged: boolean,
  env: Readonly<Record<string, string | undefined>>,
): string | null => {
  if (isPackaged) {
    return null;
  }
  return LocalAddressSchema.safeParse(env.RELAY_DEV_DISCORD_API_URL).data ?? null;
};
