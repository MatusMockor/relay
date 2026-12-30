import type {
  Clock,
  LaunchFollowUp,
  LaunchPreferenceRepository,
  LaunchReconciler,
  MessageArchiveRepository,
} from '@relay/agent-launch';
import type { AcceptedLaunch, LaunchDraft } from '../draft/launch-draft';
import { summarizeFailure, type DiscordLog, type DiscordLogEvent } from '../log';
import { detailsOf, type LaunchDetailsRepository } from './launch-details';

export interface LaunchJournalDependencies {
  launches: Pick<LaunchReconciler, 'complete'>;
  preferences: LaunchPreferenceRepository;
  archive: MessageArchiveRepository;
  details: LaunchDetailsRepository;
  clock: Clock;
  log: DiscordLog;
}

type LaunchedSource = Pick<LaunchDraft, 'container' | 'messages' | 'preferenceContainerId'>;

type PersistenceStep = Extract<DiscordLogEvent, { event: 'persistence-failed' }>['step'];

export class LaunchJournal {
  constructor(private readonly dependencies: LaunchJournalDependencies) {}

  async describe(launch: AcceptedLaunch): Promise<void> {
    await this.attempt('details', () => this.dependencies.details.save(detailsOf(launch)));
  }

  async record(
    source: LaunchedSource,
    followUps: readonly LaunchFollowUp[],
  ): Promise<{ choiceSaved: boolean }> {
    const results: boolean[] = [];
    for (const followUp of followUps) {
      results.push(await this.finish(source, followUp));
    }
    return { choiceSaved: results.every(Boolean) };
  }

  private async finish(
    { container, messages, preferenceContainerId }: LaunchedSource,
    { requestKey, launchedAt, choice, remember }: LaunchFollowUp,
  ): Promise<boolean> {
    const { archive, clock, launches, preferences } = this.dependencies;
    const isArchived = await this.attempt('archive', () =>
      archive.save(container, messages, clock.now().toISOString()),
    );
    const isLastUsedSaved = await this.attempt('last-used', () =>
      preferences.saveLastUsed(choice, launchedAt),
    );
    const isChoiceSaved =
      !remember ||
      (await this.attempt('remember', () =>
        preferences.remember('discord', preferenceContainerId, choice, launchedAt),
      ));
    if (isArchived && isLastUsedSaved && isChoiceSaved) {
      await this.attempt('follow-up', () => launches.complete(requestKey));
    }
    return isChoiceSaved;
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
