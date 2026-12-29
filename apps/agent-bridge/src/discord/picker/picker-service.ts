import type { DraftStore } from '../draft/draft-store';
import type { LaunchDraft } from '../draft/launch-draft';
import type { EarlierLaunch } from '../launch/earlier-launch';
import { summarizeFailure, type DiscordLog } from '../log';
import type { CatalogLoader } from './catalog';
import { proposeChoice, startingEnvironment } from './choice';
import { loadFailureOf, type LoadFailure } from './load-failure';
import type { PickerPreferences } from './picker-preferences';
import {
  canSetDefault,
  currentWishes,
  machineByValue,
  selectOption,
  turnPage,
  withCatalog,
  withMachines,
  type ListField,
  type PickerState,
} from './picker-state';

export interface PickerServiceDependencies {
  drafts: DraftStore;
  catalogs: CatalogLoader;
  preferences: PickerPreferences;
  earlier: EarlierLaunch;
  log: DiscordLog;
}

export class PickerService {
  constructor(private readonly dependencies: PickerServiceDependencies) {}

  async open(draft: LaunchDraft): Promise<void> {
    const { drafts, earlier } = this.dependencies;
    const load = drafts.beginLoad(draft.id);
    const [settle, loaded] = await Promise.all([earlier.check(draft), this.loadPicker(draft)]);
    drafts.finishLoad(draft.id, load, (current) => settle({ ...current, ...loaded }));
  }

  async verify(draft: LaunchDraft): Promise<void> {
    const { drafts, earlier } = this.dependencies;
    const load = drafts.beginLoad(draft.id);
    drafts.finishLoad(draft.id, load, await earlier.check(draft));
  }

  async refresh(draft: LaunchDraft): Promise<void> {
    const { catalogs, drafts } = this.dependencies;
    const load = drafts.beginLoad(draft.id);
    try {
      const report = await catalogs.refreshMachines();
      drafts.finishLoad(draft.id, load, (current) => ({
        ...current,
        picker: current.picker && withMachines(current.picker, report),
      }));
    } catch (error) {
      const isSignedOut = this.failureOf(error) === 'sign-in-required';
      drafts.finishLoad(draft.id, load, (current) => ({
        ...current,
        loadFailure: isSignedOut ? 'sign-in-required' : current.loadFailure,
      }));
    }
  }

  choose(draft: LaunchDraft, field: ListField, value: string): void {
    this.change(
      draft,
      (picker) => turnPage(picker, field, value) ?? selectOption(picker, field, value),
    );
  }

  setDefault(draft: LaunchDraft): (() => Promise<void>) | null {
    const { picker } = draft;
    const agent = picker?.choice.agent ?? null;
    if (picker === null || agent === null || !canSetDefault(picker)) {
      return null;
    }
    return async () => {
      const isSaved = await this.dependencies.preferences.saveDefault(agent);
      this.change(draft, (current) => ({
        ...current,
        defaultModel: isSaved ? agent : current.defaultModel,
        isDefaultUnsaved: !isSaved,
      }));
    };
  }

  chooseMachine(draft: LaunchDraft, value: string): (() => Promise<void>) | null {
    const { picker } = draft;
    const environmentId = picker && machineByValue(picker, value);
    if (picker === null || environmentId === null) {
      this.change(draft, (current) => turnPage(current, 'machine', value) ?? current);
      return null;
    }
    const load = this.dependencies.drafts.beginLoad(draft.id);
    this.change(draft, (current) => ({ ...current, pendingEnvironmentId: environmentId }));
    return () => this.loadMachine(draft.id, load, picker, environmentId);
  }

  private async loadMachine(
    draftId: string,
    load: symbol,
    picker: PickerState,
    environmentId: string,
  ): Promise<void> {
    const { catalogs, drafts } = this.dependencies;
    try {
      const catalog = await catalogs.load(picker.catalog, environmentId, currentWishes(picker));
      drafts.finishLoad(draftId, load, (current) => ({
        ...current,
        picker: current.picker && withCatalog(current.picker, catalog),
      }));
    } catch (error) {
      const loadFailure = this.failureOf(error);
      drafts.finishLoad(draftId, load, (current) => ({ ...current, loadFailure }));
    }
  }

  private change({ id }: LaunchDraft, apply: (picker: PickerState) => PickerState): void {
    this.dependencies.drafts.update(id, (current) => {
      if (current.picker === null || current.phase.name !== 'choosing') {
        return current;
      }
      return { ...current, picker: apply(current.picker) };
    });
  }

  private async loadPicker(
    draft: LaunchDraft,
  ): Promise<Pick<LaunchDraft, 'picker' | 'loadFailure'>> {
    try {
      const picker = await this.initialPicker(draft);
      return { picker, loadFailure: picker === null ? 'unavailable' : null };
    } catch (error) {
      return { picker: null, loadFailure: this.failureOf(error) };
    }
  }

  private failureOf(error: unknown): LoadFailure {
    this.dependencies.log.write({ event: 'directory-failed', failure: summarizeFailure(error) });
    return loadFailureOf(error);
  }

  private async initialPicker(draft: LaunchDraft): Promise<PickerState | null> {
    const { catalogs, preferences } = this.dependencies;
    const [report, { choice: preferred, defaultModel, wishes }] = await Promise.all([
      catalogs.machines(),
      preferences.load(draft.preferenceContainerId),
    ]);
    const environmentId = startingEnvironment(report.machines, preferred);
    if (environmentId === null) {
      return null;
    }
    const catalog = await catalogs.load(report, environmentId, wishes);
    const { choice, replaced } = proposeChoice(catalog, { preferred, previous: null, wishes });
    const isMachineReplaced = preferred !== null && preferred.environmentId !== environmentId;
    return {
      catalog,
      choice,
      pages: {},
      replaced: isMachineReplaced ? ['machine', ...replaced] : replaced,
      pendingEnvironmentId: null,
      wishes,
      defaultModel,
      isDefaultUnsaved: false,
      projectNotice: null,
    };
  }
}
