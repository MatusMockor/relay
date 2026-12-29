import { join } from 'node:path';
import {
  commonParentOf,
  isSameWorkspace,
  normalizeWorkspaceRoot,
  type AddProjectOutcome,
  type NewProject,
  type ProjectRegistry,
} from '@relay/agent-launch';
import type { DraftStore } from '../draft/draft-store';
import type { DraftChange, LaunchDraft } from '../draft/launch-draft';
import { summarizeFailure, type DiscordLog } from '../log';
import { optionValueOf } from '../picker/option-value';
import { parsePageValue } from '../picker/paging';
import { withAddedProject, type PickerState } from '../picker/picker-state';
import type { FolderBrowser } from './folder-browser';
import type { ProjectAdding } from './project-adding';

export interface AddProjectServiceDependencies {
  drafts: DraftStore;
  registry: ProjectRegistry;
  localFolders: FolderBrowser | null;
  log: DiscordLog;
}

const isLocalMachine = ({ catalog, choice }: PickerState): boolean =>
  catalog.machines.some(
    ({ environmentId, isLocal }) => isLocal && environmentId === choice.environmentId,
  );

export const knownParentOf = ({ catalog: { projects } }: PickerState): string | null =>
  commonParentOf(
    (projects ?? [])
      .filter(({ isScratch }) => !isScratch)
      .flatMap(({ workspaceRoot }) => workspaceRoot ?? []),
  );

export class AddProjectService {
  constructor(private readonly dependencies: AddProjectServiceDependencies) {}

  canBrowse(picker: PickerState): boolean {
    return this.dependencies.localFolders !== null && isLocalMachine(picker);
  }

  leave(draft: LaunchDraft): void {
    this.show(draft, null);
  }

  refuse(draft: LaunchDraft): void {
    this.show(draft, { name: 'refused', reason: 'access-denied', path: null });
  }

  async startBrowsing(draft: LaunchDraft, picker: PickerState): Promise<void> {
    const { localFolders } = this.dependencies;
    const listing =
      (await localFolders?.open(knownParentOf(picker))) ?? (await localFolders?.open(null)) ?? null;
    if (listing === null) {
      this.show(draft, { name: 'refused', reason: 'folder-missing', path: null });
      return;
    }
    this.show(draft, { name: 'browsing', listing, page: undefined, isUnreadable: false });
  }

  openChild(draft: LaunchDraft, value: string): Promise<void> {
    const { adding } = draft;
    if (adding?.name !== 'browsing') {
      return Promise.resolve();
    }
    const page = parsePageValue(value);
    if (page !== null) {
      this.show(draft, { ...adding, page });
      return Promise.resolve();
    }
    const { folders, path } = adding.listing;
    const child = folders.find((name) => optionValueOf.child(name) === value);
    return child === undefined ? Promise.resolve() : this.browse(draft, join(path, child));
  }

  openParent(draft: LaunchDraft): Promise<void> {
    const parent = draft.adding?.name === 'browsing' ? draft.adding.listing.parent : null;
    return parent === null ? Promise.resolve() : this.browse(draft, parent);
  }

  useOpenFolder(draft: LaunchDraft): void {
    if (draft.adding?.name === 'browsing') {
      this.propose(draft, draft.adding.listing.path);
    }
  }

  propose(draft: LaunchDraft, value: string): void {
    const path = normalizeWorkspaceRoot(value);
    if (path === null) {
      this.show(draft, { name: 'refused', reason: 'invalid-path', path: null });
      return;
    }
    const known = draft.picker?.catalog.projects?.find(({ workspaceRoot }) =>
      isSameWorkspace(workspaceRoot, path),
    );
    if (known === undefined) {
      this.show(draft, { name: 'confirming', path });
      return;
    }
    this.change(draft, (current) => ({
      ...current,
      adding: null,
      picker: current.picker && withAddedProject(current.picker, known, 'existing'),
    }));
  }

  confirm(draft: LaunchDraft): (() => Promise<void>) | null {
    const { adding, picker } = draft;
    const path = adding?.name === 'confirming' || adding?.name === 'refused' ? adding.path : null;
    if (path === null || picker === null) {
      return null;
    }
    this.show(draft, { name: 'creating' });
    const project = { environmentId: picker.choice.environmentId, workspaceRoot: path };
    return async () => {
      this.settle(draft, project, await this.add(project));
    };
  }

  private async browse(draft: LaunchDraft, path: string): Promise<void> {
    const listing = (await this.dependencies.localFolders?.open(path)) ?? null;
    this.change(draft, (current) => {
      if (current.adding?.name !== 'browsing') {
        return current;
      }
      if (listing === null) {
        return { ...current, adding: { ...current.adding, isUnreadable: true } };
      }
      return {
        ...current,
        adding: { name: 'browsing', listing, page: undefined, isUnreadable: false },
      };
    });
  }

  private async add(project: NewProject): Promise<AddProjectOutcome> {
    const { log, registry } = this.dependencies;
    try {
      return await registry.add(project);
    } catch (error) {
      log.write({ event: 'project-add-crashed', failure: summarizeFailure(error) });
      return { status: 'failed', reason: 'uncertain' };
    }
  }

  private settle(draft: LaunchDraft, project: NewProject, outcome: AddProjectOutcome): void {
    const { log } = this.dependencies;
    if (outcome.status === 'failed') {
      const { reason } = outcome;
      log.write({ event: 'project-add-failed', reason });
      this.show(draft, { name: 'refused', reason, path: project.workspaceRoot });
      return;
    }
    const { projects, status } = outcome;
    log.write({ event: 'project-added', status });
    this.change(draft, (current) => ({
      ...current,
      adding: null,
      picker: current.picker && withAddedProject(current.picker, outcome.project, status, projects),
    }));
  }

  private show(draft: LaunchDraft, adding: ProjectAdding | null): void {
    this.change(draft, (current) => ({ ...current, adding }));
  }

  private change({ id }: LaunchDraft, apply: DraftChange): void {
    this.dependencies.drafts.update(id, (current) =>
      current.phase.name === 'choosing' && current.picker !== null ? apply(current) : current,
    );
  }
}
