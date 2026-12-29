import type {
  DefaultModelRepository,
  LaunchChoice,
  LaunchPreferenceRepository,
  ModelReference,
} from '@relay/agent-launch';
import { modelWishes } from '@relay/agent-launch';
import { summarizeFailure, type DiscordLog } from '../log';

export interface PreferredPicks {
  choice: LaunchChoice | null;
  wishes: ModelReference[];
  defaultModel: ModelReference | null;
}

export interface PickerPreferencesDependencies {
  preferences: LaunchPreferenceRepository;
  defaultModels: DefaultModelRepository;
  log: DiscordLog;
}

export class PickerPreferences {
  constructor(private readonly dependencies: PickerPreferencesDependencies) {}

  async load(containerId: string): Promise<PreferredPicks> {
    const { defaultModels, preferences } = this.dependencies;
    const [remembered, defaultModel, lastUsed] = await Promise.all([
      this.known(() => preferences.forContainer('discord', containerId)),
      this.known(() => defaultModels.find()),
      this.known(() => preferences.lastUsed()),
    ]);
    return {
      choice: remembered ?? lastUsed,
      wishes: modelWishes({ remembered, defaultModel, lastUsed }),
      defaultModel,
    };
  }

  async saveDefault(model: ModelReference): Promise<boolean> {
    try {
      await this.dependencies.defaultModels.save(model);
      return true;
    } catch (error) {
      this.report('default-model', error);
      return false;
    }
  }

  private async known<Value>(read: () => Promise<Value>): Promise<Value | null> {
    try {
      return await read();
    } catch (error) {
      this.report('load-preference', error);
      return null;
    }
  }

  private report(step: 'default-model' | 'load-preference', error: unknown): void {
    const { log } = this.dependencies;
    log.write({ event: 'persistence-failed', step, failure: summarizeFailure(error) });
  }
}
