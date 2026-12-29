import type {
  LaunchFollowUp,
  LaunchPreferenceRepository,
  LaunchReconciler,
  StartedLaunch,
} from '@relay/agent-launch';
import type { Logger } from '@relay/engine';
import type { PreferenceContainer } from './source/launch-source';

export interface LaunchFollowUpsDeps {
  readonly preferences: LaunchPreferenceRepository;
  readonly logger: Logger;
}

type Launches = Pick<LaunchReconciler, 'complete'>;

export class LaunchFollowUps {
  constructor(private readonly deps: LaunchFollowUpsDeps) {}

  async finish(
    launches: Launches,
    container: PreferenceContainer | null,
    { followUps = [] }: StartedLaunch,
  ): Promise<boolean> {
    const saved: boolean[] = [];
    for (const followUp of followUps) {
      const isSaved = await this.save(container, followUp);
      saved.push(isSaved);
      if (isSaved) {
        await this.complete(launches, followUp.requestKey);
      }
    }
    return saved.every(Boolean);
  }

  private async save(
    container: PreferenceContainer | null,
    { choice, launchedAt, remember }: LaunchFollowUp,
  ): Promise<boolean> {
    const { preferences, logger } = this.deps;
    try {
      await preferences.saveLastUsed(choice, launchedAt);
      if (remember && container !== null) {
        await preferences.remember(container.kind, container.id, choice, launchedAt);
      }
      return true;
    } catch (error) {
      logger.warn('The launch choice was not saved', { error });
      return false;
    }
  }

  private async complete(launches: Launches, requestKey: string): Promise<void> {
    try {
      await launches.complete(requestKey);
    } catch (error) {
      this.deps.logger.warn('The finished launch was not recorded', { error });
    }
  }
}
