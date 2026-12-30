import { join } from 'node:path';
import {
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
import type { FolderAccess } from './folder-access';
import type { FolderListing } from './folder-browser';
import type { AddingStep, AddRefusalReason, ProjectAdding } from './project-adding';

export interface AddProjectServiceDependencies {
  drafts: DraftStore;
  registry: ProjectRegistry;
  folders: FolderAccess;
  log: DiscordLog;
}

type Refusal = { status: 'failed'; reason: AddRefusalReason };

const showing =
  (step: AddingStep | null): DraftChange =>
  (draft) => ({
    ...draft,
    folderLoad: null,
    adding: step && draft.picker && { ...step, environmentId: draft.picker.choice.environmentId },
  });

const browsing = (listing: FolderListing): AddingStep => ({
  name: 'browsing',
  listing,
  page: undefined,
  isUnreadable: false,
});

const refused = (reason: AddRefusalReason, path: string | null = null): AddingStep => ({
  name: 'refused',
  reason,
  path,
});

const proposing =
  (path: string): DraftChange =>
  (draft) => {
    const known = draft.picker?.catalog.projects?.find(({ workspaceRoot }) =>
      isSameWorkspace(workspaceRoot, path),
    );
    if (known === undefined) {
      return showing({ name: 'confirming', path })(draft);
    }
    return {
      ...showing(null)(draft),
      picker: draft.picker && withAddedProject(draft.picker, known, 'existing'),
    };
  };

export class AddProjectService {
  constructor(private readonly dependencies: AddProjectServiceDependencies) {}

  canBrowse(picker: PickerState): boolean {
    return this.dependencies.folders.canBrowse(picker);
  }

  leave(draft: LaunchDraft): void {
    this.change(draft, showing(null));
  }

  refuse(draft: LaunchDraft): void {
    this.change(draft, showing(refused('access-denied')));
  }

  startBrowsing(draft: LaunchDraft, picker: PickerState): Promise<void> {
    return this.load(draft, picker, async () => {
      const listing = await this.dependencies.folders.openStart(picker);
      return showing(listing === null ? refused('folder-missing') : browsing(listing));
    });
  }

  openChild(draft: LaunchDraft, value: string): Promise<void> {
    const adding = this.browsingOf(draft);
    if (adding === null) {
      return Promise.resolve();
    }
    const page = parsePageValue(value);
    if (page !== null) {
      this.change(draft, showing({ ...adding, page }));
      return Promise.resolve();
    }
    const { folders, path } = adding.listing;
    const child = folders.find((name) => optionValueOf.child(name) === value);
    return child === undefined ? Promise.resolve() : this.browse(draft, join(path, child));
  }

  openParent(draft: LaunchDraft): Promise<void> {
    const parent = this.browsingOf(draft)?.listing.parent ?? null;
    return parent === null ? Promise.resolve() : this.browse(draft, parent);
  }

  useOpenFolder(draft: LaunchDraft): Promise<void> {
    const adding = this.browsingOf(draft);
    return adding === null ? Promise.resolve() : this.propose(draft, adding.listing.path);
  }

  propose(draft: LaunchDraft, value: string): Promise<void> {
    const { picker } = draft;
    const path = normalizeWorkspaceRoot(value);
    if (picker === null || path === null) {
      this.change(draft, showing(refused('invalid-path')));
      return Promise.resolve();
    }
    return this.load(draft, picker, async () => {
      const allowed = await this.dependencies.folders.allowedPath(picker, path);
      return allowed === null ? showing(refused('folder-not-allowed', path)) : proposing(allowed);
    });
  }

  confirm(draft: LaunchDraft): (() => Promise<void>) | null {
    const { adding, picker } = draft;
    const path = adding?.name === 'confirming' || adding?.name === 'refused' ? adding.path : null;
    if (path === null || picker === null) {
      return null;
    }
    const { environmentId } = picker.choice;
    if (adding?.environmentId !== environmentId) {
      this.leave(draft);
      return null;
    }
    this.change(draft, showing({ name: 'creating' }));
    return async () => {
      const project = { environmentId, workspaceRoot: path };
      this.settle(draft, project, await this.addAllowed(picker, project));
    };
  }

  private browsingOf(draft: LaunchDraft): Extract<ProjectAdding, { name: 'browsing' }> | null {
    const { adding, picker } = draft;
    if (adding?.name !== 'browsing') {
      return null;
    }
    if (adding.environmentId !== picker?.choice.environmentId) {
      this.leave(draft);
      return null;
    }
    return adding;
  }

  private browse(draft: LaunchDraft, path: string): Promise<void> {
    const { adding, picker } = draft;
    if (adding?.name !== 'browsing' || picker === null) {
      return Promise.resolve();
    }
    return this.load(draft, picker, async () => {
      const listing = await this.dependencies.folders.open(path);
      return showing(listing === null ? { ...adding, isUnreadable: true } : browsing(listing));
    });
  }

  private async load(
    { id }: LaunchDraft,
    { choice: { environmentId } }: PickerState,
    work: () => Promise<DraftChange>,
  ): Promise<void> {
    const { drafts } = this.dependencies;
    const load = drafts.beginFolderLoad(id, environmentId);
    drafts.finishFolderLoad(id, load, await work());
  }

  private async addAllowed(
    picker: PickerState,
    project: NewProject,
  ): Promise<AddProjectOutcome | Refusal> {
    const { workspaceRoot } = project;
    const allowed = await this.dependencies.folders.allowedPath(picker, workspaceRoot);
    return allowed === workspaceRoot
      ? this.add(project)
      : { status: 'failed', reason: 'folder-not-allowed' };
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

  private settle(
    draft: LaunchDraft,
    { workspaceRoot }: NewProject,
    outcome: AddProjectOutcome | Refusal,
  ): void {
    const { log } = this.dependencies;
    if (outcome.status === 'failed') {
      const { reason } = outcome;
      log.write({ event: 'project-add-failed', reason });
      this.change(draft, showing(refused(reason, workspaceRoot)));
      return;
    }
    const { project, projects, status } = outcome;
    log.write({ event: 'project-added', status });
    this.change(draft, (current) => ({
      ...showing(null)(current),
      picker: current.picker && withAddedProject(current.picker, project, status, projects),
    }));
  }

  private change({ id }: LaunchDraft, apply: DraftChange): void {
    this.dependencies.drafts.update(id, (current) =>
      current.phase.name === 'choosing' && current.picker !== null ? apply(current) : current,
    );
  }
}
