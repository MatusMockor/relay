import { type DeviceSettings, isSourceVisible } from '@relay/shared/domain';
import type { DiscordWebAccess } from './discord-web-ports';

type DiscordSettings = Pick<DeviceSettings, 'hiddenSources' | 'discord'>;

export interface DiscordSettingsSource {
  get(): Promise<DiscordSettings>;
  onChange(listener: (settings: DiscordSettings) => void): () => void;
}

export class DiscordWebSwitches implements DiscordWebAccess {
  private on = false;
  private notifications = false;
  private stopListening: () => void = () => undefined;

  constructor(private readonly settings: DiscordSettingsSource) {}

  async start(onDisabled: () => void): Promise<void> {
    this.stopListening = this.settings.onChange((settings) => {
      this.apply(settings, onDisabled);
    });
    this.apply(await this.settings.get(), onDisabled);
  }

  stop(): void {
    this.stopListening();
  }

  enabled(): boolean {
    return this.on;
  }

  notificationsEnabled(): boolean {
    return this.on && this.notifications;
  }

  private apply(settings: DiscordSettings, onDisabled: () => void): void {
    const visible = isSourceVisible(settings, 'discord');
    const turnedOff = this.on && !visible;
    this.on = visible;
    this.notifications = settings.discord.notifications;
    if (!turnedOff) {
      return;
    }
    onDisabled();
  }
}
