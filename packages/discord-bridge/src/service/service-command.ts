import { isAbsolute } from 'node:path';
import { z } from 'zod';
import { parseBotToken } from '../config/bot-token';
import { SnowflakeSchema } from '../config/bridge-env';
import { T3SessionSchema } from '../secrets/file-t3-session-store';

const DirectorySchema = z.string().refine(isAbsolute);

export const ServiceSettingsSchema = z.object({
  applicationId: SnowflakeSchema,
  ownerId: SnowflakeSchema,
  botToken: z.string().refine((token) => parseBotToken(token) === token),
  t3McpUrl: z.url(),
  dataDir: DirectorySchema,
  sharedDir: DirectorySchema,
  lockedDirs: z.array(DirectorySchema),
  migrationsFolder: DirectorySchema,
  replyStyle: z.string().min(1).nullable(),
  discordApiUrl: z.url().nullable(),
});
export type ServiceSettings = z.infer<typeof ServiceSettingsSchema>;

export const ServiceCommandSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('start'),
    settings: ServiceSettingsSchema,
    t3Session: T3SessionSchema.nullable(),
  }),
  z.object({ type: z.literal('t3-session'), t3Session: T3SessionSchema.nullable() }),
]);
export type ServiceCommand = z.infer<typeof ServiceCommandSchema>;

export const encodeServiceCommand = (command: ServiceCommand): string =>
  `${JSON.stringify(command)}\n`;

export const decodeServiceCommand = (line: string): ServiceCommand | null => {
  try {
    return ServiceCommandSchema.safeParse(JSON.parse(line)).data ?? null;
  } catch {
    return null;
  }
};
