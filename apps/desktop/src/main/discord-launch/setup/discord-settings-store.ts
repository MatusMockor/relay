import { parseJsonOrNull, type SecretStore } from '@relay/local-runtime';
import {
  DiscordBotTokenSchema,
  DiscordUserIdSchema,
  LauncherServerUrlSchema,
} from '@relay/shared/domain';
import { z } from 'zod';

const SETTINGS_KEY = 'settings';

const DiscordSettingsSchema = z.object({
  applicationId: DiscordUserIdSchema,
  applicationName: z.string(),
  ownerId: DiscordUserIdSchema,
  botToken: DiscordBotTokenSchema,
  replyStyle: z.string().min(1).nullable(),
  terminalDataDir: z.string().min(1).nullable(),
  t3ServerUrl: LauncherServerUrlSchema.nullable(),
  dataFolder: z.uuid(),
});
export type DiscordSettings = z.infer<typeof DiscordSettingsSchema>;

export class DiscordSettingsStore {
  constructor(private readonly secrets: SecretStore) {}

  async load(): Promise<DiscordSettings | null> {
    const raw = await this.secrets.get(SETTINGS_KEY);
    return raw === null
      ? null
      : (DiscordSettingsSchema.safeParse(parseJsonOrNull(raw)).data ?? null);
  }

  save(settings: DiscordSettings): Promise<void> {
    return this.secrets.set(SETTINGS_KEY, JSON.stringify(DiscordSettingsSchema.parse(settings)));
  }
}
