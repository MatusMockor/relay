import type {
  Clock,
  LaunchPreferenceRepository,
  MessageArchiveRepository,
} from '@relay/agent-launch';
import type { AcceptedLaunch } from '../draft/launch-draft';
import { summarizeFailure, type DiscordLog, type DiscordLogEvent } from '../log';

export interface LaunchJournalDependencies {
  preferences: LaunchPreferenceRepository;
  archive: MessageArchiveRepository;
  clock: Clock;
  log: DiscordLog;
}

type PersistenceStep = Extract<DiscordLogEvent, { event: 'persistence-failed' }>['step'];

export class LaunchJournal {
  constructor(private readonly dependencies: LaunchJournalDependencies) {}

  async record(
    { request, remember }: AcceptedLaunch,
    preferenceContainerId: string,
  ): Promise<{ choiceSaved: boolean }> {
    const { preferences, archive, clock } = this.dependencies;
    const { container, messages, choice } = request;
    await this.attempt('archive', () =>
      archive.save(container, messages, clock.now().toISOString()),
    );
    await this.attempt('last-used', () => preferences.saveLastUsed(choice));
    if (!remember) {
      return { choiceSaved: true };
    }
    const choiceSaved = await this.attempt('remember', () =>
      preferences.remember('discord', preferenceContainerId, choice),
    );
    return { choiceSaved };
  }

  private async attempt(step: PersistenceStep, save: () => Promise<void>): Promise<boolean> {
    try {
      await save();
      return true;
    } catch (error) {
      this.dependencies.log.write({
        event: 'persistence-failed',
        step,
        failure: summarizeFailure(error),
      });
      return false;
    }
  }
}
