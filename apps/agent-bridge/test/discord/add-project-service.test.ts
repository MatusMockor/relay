import type { LaunchMachine, ProjectRegistry } from '@relay/agent-launch';
import { FixedClock } from '@relay/agent-launch/testing';
import { describe, expect, it } from 'vitest';
import { DraftStore } from '../../src/discord/draft/draft-store';
import type { LaunchDraft } from '../../src/discord/draft/launch-draft';
import type { PickerState } from '../../src/discord/picker/picker-state';
import { AddProjectService } from '../../src/discord/projects/add-project-service';
import { FolderAccess } from '../../src/discord/projects/folder-access';
import { container } from '../support/source-fixtures';
import { LAPTOP, LOCAL } from './support/memory-agent-directory';

const machines: LaunchMachine[] = [
  { environmentId: LOCAL, label: 'Linux', status: 'online', isLocal: true },
  { environmentId: LAPTOP, label: 'Mac', status: 'online', isLocal: false },
];

const pickerOn = (environmentId: string): PickerState => ({
  catalog: {
    certainty: 'verified',
    machines,
    environmentId,
    projects: [],
    agents: [],
    actions: [],
    canAddProjects: true,
  },
  choice: { environmentId, project: null, folder: null, agent: null, action: null },
  pages: {},
  replaced: [],
  pendingEnvironmentId: null,
  wishes: [],
  defaultModel: null,
  isDefaultUnsaved: false,
  projectNotice: null,
});

describe('a folder proposed for one machine', () => {
  it('is never added to another one', async () => {
    const added: unknown[] = [];
    const registry: ProjectRegistry = {
      add: (project) => {
        added.push(project);
        return Promise.resolve({ status: 'failed', reason: 'refused' });
      },
    };
    const drafts = new DraftStore(new FixedClock('2026-12-29T12:00:00.000Z'));
    const folders = new FolderAccess(null);
    const service = new AddProjectService({
      drafts,
      registry,
      folders,
      log: { write: () => undefined },
    });
    const { id } = drafts.create({
      container,
      preferenceContainerId: 'channel-1',
      messages: [],
      selectedMessages: [],
    });
    const show = (environmentId: string): LaunchDraft | null =>
      drafts.update(id, (current) => ({ ...current, picker: pickerOn(environmentId) }));
    const draft = show(LOCAL);
    expect(draft).not.toBeNull();
    await service.propose(draft as LaunchDraft, '/work/shop');
    expect(drafts.find(id)?.adding).toMatchObject({ name: 'confirming', environmentId: LOCAL });

    const moved = show(LAPTOP);

    expect(service.confirm(moved as LaunchDraft)).toBeNull();
    expect(drafts.find(id)?.adding).toBeNull();
    expect(added).toEqual([]);
  });
});
