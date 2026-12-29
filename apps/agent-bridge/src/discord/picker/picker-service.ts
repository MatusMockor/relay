import { modelOf, type LaunchChoice, type LaunchPreferenceRepository } from '@relay/agent-launch';
import type { DraftStore } from '../draft/draft-store';
import type { LaunchDraft } from '../draft/launch-draft';
import type { EarlierLaunch } from '../launch/earlier-launch';
import { summarizeFailure, type DiscordLog } from '../log';
import type { CatalogLoader } from './catalog';
import { proposeChoice, startingEnvironment } from './choice';
import { loadFailureOf, type LoadFailure } from './load-failure';
import {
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
  preferences: LaunchPreferenceRepository;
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
    { catalog: report, choice }: PickerState,
    environmentId: string,
  ): Promise<void> {
    const { catalogs, drafts } = this.dependencies;
    const wanted = choice.agent === null ? [] : [choice.agent];
    try {
      const catalog = await catalogs.load(report, environmentId, wanted);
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
    const { catalogs } = this.dependencies;
    const [report, preferred] = await Promise.all([
      catalogs.machines(),
      this.preferredChoice(draft),
    ]);
    const environmentId = startingEnvironment(report.machines, preferred);
    if (environmentId === null) {
      return null;
    }
    const wanted = preferred === null ? [] : [modelOf(preferred)];
    const catalog = await catalogs.load(report, environmentId, wanted);
    const { choice, replaced } = proposeChoice(catalog, preferred, null);
    const isMachineReplaced = preferred !== null && preferred.environmentId !== environmentId;
    return {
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
