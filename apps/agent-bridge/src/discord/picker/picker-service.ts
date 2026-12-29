import type { LaunchChoice, LaunchPreferenceRepository } from '@relay/agent-launch';
import type { DraftStore } from '../draft/draft-store';
import type { LaunchDraft } from '../draft/launch-draft';
import { summarizeFailure, type DiscordLog } from '../log';
import type { CatalogLoader } from './catalog';
import { proposeChoice, startingEnvironment } from './choice';
import {
  machineByValue,
  selectOption,
  turnPage,
  type ListField,
  type PickerState,
} from './picker-state';

export interface PickerServiceDependencies {
  drafts: DraftStore;
  catalogs: CatalogLoader;
  preferences: LaunchPreferenceRepository;
  log: DiscordLog;
}

export class PickerService {
  constructor(private readonly dependencies: PickerServiceDependencies) {}

  async open(draft: LaunchDraft): Promise<LaunchDraft | null> {
    const { drafts, log } = this.dependencies;
    try {
      const picker = await this.initialPicker(draft);
      return drafts.update(draft.id, (current) =>
        current.picker === null ? { ...current, picker } : current,
      );
    } catch (error) {
      log.write({ event: 'directory-failed', failure: summarizeFailure(error) });
      return drafts.find(draft.id);
    }
  }

  choose(draft: LaunchDraft, field: ListField, value: string): LaunchDraft | null {
    return this.change(
      draft,
      (picker) => turnPage(picker, field, value) ?? selectOption(picker, field, value),
    );
  }

  async chooseMachine(draft: LaunchDraft, value: string): Promise<LaunchDraft | null> {
    const { picker } = draft;
    const environmentId = picker && machineByValue(picker, value);
    if (picker === null || environmentId === null) {
      return this.change(draft, (current) => turnPage(current, 'machine', value) ?? current);
    }
    this.change(draft, (current) => ({ ...current, pendingEnvironmentId: environmentId }));
    const catalog = await this.dependencies.catalogs.load(picker.catalog.machines, environmentId);
    return this.change(draft, (current) => {
      if (current.pendingEnvironmentId !== environmentId) {
        return current;
      }
      return {
        ...current,
        ...proposeChoice(catalog, null, current.choice),
        catalog,
        pages: {},
        pendingEnvironmentId: null,
      };
    });
  }

  private change(
    { id }: LaunchDraft,
    apply: (picker: PickerState) => PickerState,
  ): LaunchDraft | null {
    return this.dependencies.drafts.update(id, (current) => {
      if (current.picker === null || current.phase.name !== 'choosing') {
        return current;
      }
      const { revision } = current.picker;
      return { ...current, picker: { ...apply(current.picker), revision: revision + 1 } };
    });
  }

  private async initialPicker(draft: LaunchDraft): Promise<PickerState | null> {
    const { catalogs } = this.dependencies;
    const [machines, preferred] = await Promise.all([
      catalogs.machines(),
      this.preferredChoice(draft),
    ]);
    const environmentId = startingEnvironment(machines, preferred);
    if (environmentId === null) {
      return null;
    }
    const catalog = await catalogs.load(machines, environmentId);
    const { choice, replaced } = proposeChoice(catalog, preferred, null);
    const isMachineReplaced = preferred !== null && preferred.environmentId !== environmentId;
    return {
      revision: 1,
      catalog,
      choice,
      pages: {},
      replaced: isMachineReplaced ? ['machine', ...replaced] : replaced,
      pendingEnvironmentId: null,
    };
  }

  private async preferredChoice(draft: LaunchDraft): Promise<LaunchChoice | null> {
    const { preferences, log } = this.dependencies;
    try {
      const remembered = await preferences.forContainer('discord', draft.preferenceContainerId);
      return remembered ?? (await preferences.lastUsed());
    } catch (error) {
      log.write({
        event: 'persistence-failed',
        step: 'load-preference',
        failure: summarizeFailure(error),
      });
      return null;
    }
  }
}
