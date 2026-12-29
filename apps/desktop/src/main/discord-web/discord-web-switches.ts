import type { Logger } from '@relay/engine';
import type { JsonDocument } from '@relay/local-runtime';
import type { DeviceSettings } from '@relay/shared/domain';
import type { DiscordWebPreferences } from '@relay/shared/ipc';
import type { DiscordWebAccess } from './discord-web-ports';

export interface DiscordFeatureSource {
  get(): Promise<Pick<DeviceSettings, 'features'>>;
  onChange(listener: (settings: Pick<DeviceSettings, 'features'>) => void): () => void;
}

const DEFAULT_PREFERENCES: DiscordWebPreferences = { notifications: false };

export class DiscordWebSwitches implements DiscordWebAccess {
  private on = false;
  private stored: DiscordWebPreferences = DEFAULT_PREFERENCES;
  private stopListening: () => void = () => undefined;

  constructor(
    private readonly features: DiscordFeatureSource,
    private readonly file: JsonDocument<DiscordWebPreferences>,
    private readonly logger: Logger,
  ) {}

  async start(onDisabled: () => void): Promise<void> {
    this.stopListening = this.features.onChange((settings) => {
      this.apply(settings.features.discord, onDisabled);
    });
    this.stored = await this.readPreferences();
    const settings = await this.features.get();
    this.apply(settings.features.discord, onDisabled);
  }

  stop(): void {
    this.stopListening();
  }

  enabled(): boolean {
    return this.on;
  }

  notificationsEnabled(): boolean {
    return this.on && this.stored.notifications;
  }

  preferences(): DiscordWebPreferences {
    return this.stored;
  }

  async update(preferences: DiscordWebPreferences): Promise<DiscordWebPreferences> {
    await this.file.write(preferences);
    this.stored = preferences;
    return preferences;
  }

  private async readPreferences(): Promise<DiscordWebPreferences> {
    try {
      return (await this.file.read()) ?? DEFAULT_PREFERENCES;
    } catch (error) {
      this.logger.warn('Failed to read the Discord preferences', { error });
      return DEFAULT_PREFERENCES;
    }
  }

  private apply(enabled: boolean, onDisabled: () => void): void {
    const turnedOff = this.on && !enabled;
    this.on = enabled;
    if (!turnedOff) {
      return;
    }
    onDisabled();
  }
}
