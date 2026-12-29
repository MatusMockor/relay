import type { LauncherCatalog, LauncherChoice, LaunchMachineOption } from '@relay/shared';
import { describe, expect, it } from 'vitest';
import {
  carriedChoice,
  isMachineLost,
  proposeChoice,
  startingEnvironment,
  toLauncherChoice,
  withField,
} from '../src/features/launcher/picker/choice';

const machine = (
  environmentId: string,
  status: LaunchMachineOption['status'] = 'online',
): LaunchMachineOption => ({ environmentId, label: environmentId, status, isLocal: false });

const project = (
  environmentId: string,
  projectId: string,
  repositoryKey: string | null = null,
) => ({
  environmentId,
  projectId,
  title: projectId,
  repositoryKey,
  updatedAt: null,
});

const agent = (model: string) => ({ instanceId: 'agent', model, label: model });

const catalog = (overrides: Partial<LauncherCatalog> = {}): LauncherCatalog => ({
  environmentId: 'a',
  projects: [project('a', 'first'), project('a', 'web', 'git/web')],
  agents: [agent('small'), agent('large')],
  actions: ['check', 'propose'],
  failure: null,
  ...overrides,
});

const PREFERRED: LauncherChoice = {
  environmentId: 'a',
  projectId: 'web',
  folderPath: null,
  instanceId: 'agent',
  model: 'large',
  action: 'propose',
};

describe('launcher choice', () => {
  it('starts on the preferred machine even when it is offline, else on the first online one', () => {
    const machines = [machine('a', 'offline'), machine('b')];

    expect(startingEnvironment(machines, PREFERRED)).toBe('a');
    expect(startingEnvironment(machines, null)).toBe('b');
    expect(startingEnvironment([machine('a', 'expired')], null)).toBe('a');
    expect(startingEnvironment([], PREFERRED)).toBeNull();
  });

  it('notices that the visible machine left the list, but not while the list is empty', () => {
    expect(isMachineLost([machine('a')], 'b')).toBe(true);
    expect(isMachineLost([machine('a')], 'a')).toBe(false);
    expect(isMachineLost([machine('a')], null)).toBe(false);
    expect(isMachineLost([], 'b')).toBe(false);
  });

  it('offers the preferred choice, or the first items without one', () => {
    const preferred = proposeChoice(catalog(), PREFERRED, null);
    const first = proposeChoice(catalog(), null, null);

    expect(toLauncherChoice(preferred.choice)).toEqual(PREFERRED);
    expect(preferred.replaced).toEqual([]);
    expect(first.choice.project?.projectId).toBe('first');
    expect(first.replaced).toEqual([]);
  });

  it('names everything it had to replace until the owner picks it', () => {
    const proposal = proposeChoice(
      catalog({ environmentId: 'b', projects: [project('b', 'other')], actions: ['check'] }),
      PREFERRED,
      null,
    );

    expect(proposal.replaced).toEqual(['machine', 'project', 'action']);
    expect(withField(proposal, 'action', { action: 'check' }).replaced).toEqual([
      'machine',
      'project',
    ]);
  });

  it('follows the repository to another machine and survives an unreachable one', () => {
    const picked = proposeChoice(catalog(), PREFERRED, null).choice;
    const unreachable = proposeChoice(
      catalog({ environmentId: 'b', projects: null, agents: null, actions: null }),
      PREFERRED,
      picked,
    ).choice;
    const next = proposeChoice(
      catalog({
        environmentId: 'c',
        projects: [project('c', 'zero'), project('c', 'web-copy', 'git/web')],
      }),
      PREFERRED,
      carriedChoice(unreachable, picked),
    );

    expect(toLauncherChoice(unreachable)).toBeNull();
    expect(next.choice.project?.projectId).toBe('web-copy');
    expect(next.choice.agent?.model).toBe('large');
    expect(next.replaced).toEqual([]);
  });
});
