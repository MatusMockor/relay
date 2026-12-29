import { mkdir, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import type { LaunchMachine } from '@relay/agent-launch';
import { FixedClock } from '@relay/agent-launch/testing';
import { describe, expect, it } from 'vitest';
import { DraftStore } from '../../src/discord/draft/draft-store';
import type { LaunchDraft } from '../../src/discord/draft/launch-draft';
import type { DiscordLogEvent } from '../../src/discord/log';
import type { PickerState } from '../../src/discord/picker/picker-state';
import { AddProjectService } from '../../src/discord/projects/add-project-service';
import { FolderAccess } from '../../src/discord/projects/folder-access';
import { LocalFolders } from '../../src/folders/local-folders';
import { container } from '../support/source-fixtures';
import { temporaryDirectory } from '../support/temporary-directory';
import { BridgeHarness } from './support/bridge-harness';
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
  choice: {
    environmentId,
    project: null,
    folder: null,
    isFolderUnconfirmed: false,
    agent: null,
    action: null,
  },
  pages: {},
  replaced: [],
  pendingEnvironmentId: null,
  wishes: [],
  defaultModel: null,
  isDefaultUnsaved: false,
  projectNotice: null,
});

describe('a folder of one machine', () => {
  const start = (folders: FolderAccess) => {
    const drafts = new DraftStore(new FixedClock('2026-12-29T12:00:00.000Z'), 'Prihlás sa');
    const events: DiscordLogEvent[] = [];
    const service = new AddProjectService({
      drafts,
      registry: new BridgeHarness().signedOutRegistry(),
      folders,
      log: { write: (event) => events.push(event) },
    });
    const { id } = drafts.create({
      container,
      preferenceContainerId: 'channel-1',
      messages: [],
      selectedMessages: [],
    });
    const show = (environmentId: string): LaunchDraft => {
      const shown = drafts.update(id, (draft) => ({ ...draft, picker: pickerOn(environmentId) }));
      expect(shown).not.toBeNull();
      return shown as LaunchDraft;
    };
    return { adding: () => drafts.find(id)?.adding, events, service, show };
  };

  it('is never added to another one after it was proposed', async () => {
    const { adding, events, service, show } = start(new FolderAccess(null));
    await service.propose(show(LOCAL), '/work/shop');
    expect(adding()).toMatchObject({ name: 'confirming', environmentId: LOCAL });

    expect(service.confirm(show(LAPTOP))).toBeNull();

    expect(adding()).toBeNull();
    expect(events).toEqual([]);
  });

  it('is never proposed for another one after it was opened', async () => {
    const home = await realpath(await temporaryDirectory());
    await mkdir(join(home, 'shop'));
    const { adding, service, show } = start(new FolderAccess(new LocalFolders(home)));
    const draft = show(LOCAL);
    await service.startBrowsing(draft, pickerOn(LOCAL));
    expect(adding()).toMatchObject({ name: 'browsing', environmentId: LOCAL });

    await service.useOpenFolder(show(LAPTOP));

    expect(adding()).toBeNull();
  });
});
