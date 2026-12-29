import { registerDiscordCommands, summarizeFailure } from '@relay/discord-bridge';
import { ConflictError, type Logger } from '@relay/engine';
import type { DiscordLaunchRegistration } from '@relay/shared/domain';
import type { DiscordSettingsStore } from './discord-settings-store';
import type { LaunchPreferencesStore } from './launch-preferences';

const UNAUTHORIZED = 401;

export interface CommandRegistrationDeps {
  readonly settings: Pick<DiscordSettingsStore, 'load'>;
  readonly preferences: Pick<LaunchPreferencesStore, 'update'>;
  readonly discordApiUrl: string | null;
  readonly logger: Logger;
}

export class CommandRegistration {
  constructor(private readonly deps: CommandRegistrationDeps) {}

  async register(): Promise<DiscordLaunchRegistration> {
    const { discordApiUrl, settings } = this.deps;
    const saved = await settings.load();
    if (saved === null) {
      throw new ConflictError('Najprv over token bota a ulož aplikáciu.');
    }
    const { applicationId, botToken } = saved;
    try {
      const commands = await registerDiscordCommands({
        token: botToken,
        applicationId,
        ...(discordApiUrl === null ? {} : { apiUrl: discordApiUrl }),
      });
      await this.remember(applicationId);
      return { status: 'registered', commands: commands.map(({ name }) => name) };
    } catch (error) {
      return this.failed(error);
    }
  }

  private async remember(registeredApplicationId: string): Promise<void> {
    const { logger, preferences } = this.deps;
    await preferences.update({ registeredApplicationId }).catch((error: unknown) => {
      logger.warn('The registration of Discord commands was not remembered', {
        failure: summarizeFailure(error),
      });
    });
  }

  private failed(error: unknown): DiscordLaunchRegistration {
    const failure = summarizeFailure(error);
    this.deps.logger.warn('Discord commands were not registered', { failure });
    const reason = failure.status === UNAUTHORIZED ? 'invalid-token' : 'unreachable';
    return { status: 'failed', reason };
  }
}
