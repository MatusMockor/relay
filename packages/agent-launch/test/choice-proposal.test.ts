import { describe, expect, it } from 'vitest';
import {
  changeAction,
  changeAgent,
  changeFolder,
  changeProject,
  type ChoiceProposal,
  isFolderMissing,
  type LaunchAgent,
  type LaunchChoice,
  type LaunchMachine,
  type LaunchProject,
  type OfferedChoices,
  orderedActions,
  orderedProjects,
  projectTitle,
  proposeChoice,
  replacedText,
  startingEnvironment,
  toLaunchChoice,
} from '../src';

const machine = (
  environmentId: string,
  status: LaunchMachine['status'] = 'online',
): LaunchMachine => ({ environmentId, label: environmentId, status, isLocal: false });

const project = (
  environmentId: string,
  projectId: string,
  overrides: Partial<LaunchProject> = {},
): LaunchProject => ({
  environmentId,
  projectId,
  title: projectId,
  repositoryKey: null,
  workspaceRoot: null,
  folders: [],
  isScratch: false,
  updatedAt: null,
  ...overrides,
});

const agent = (instanceId: string, model: string): LaunchAgent => ({
  instanceId,
  driverKind: instanceId,
  provider: instanceId,
  vendor: null,
  model,
  modelName: model,
  label: model,
});

const API = { path: '/work/shop/api', name: 'api' };
const WEB = { path: '/work/shop/web', name: 'web' };
const shop = project('a', 'shop', { workspaceRoot: '/work/shop', folders: [API, WEB] });
const web = project('a', 'web', { repositoryKey: 'git/web' });

const offered = (overrides: Partial<OfferedChoices> = {}): OfferedChoices => ({
  environmentId: 'a',
  projects: [project('a', 'first'), web, shop],
  agents: [agent('one', 'small'), agent('one', 'large'), agent('two', 'other')],
  actions: ['check', 'propose', 'fix'],
  ...overrides,
});

const PREFERRED: LaunchChoice = {
  environmentId: 'a',
  projectId: 'shop',
  folderPath: WEB.path,
  instanceId: 'one',
  model: 'large',
  action: 'propose',
};
const wishes = [{ instanceId: 'one', driverKind: null, model: 'large' }];
const fromPreferred = { preferred: PREFERRED, previous: null, wishes };
const fromNothing = { preferred: null, previous: null, wishes: [] };

describe('the starting machine', () => {
  it('is the preferred one even when it is offline, else the first online one', () => {
    const machines = [machine('a', 'offline'), machine('b')];

    expect(startingEnvironment(machines, PREFERRED)).toBe('a');
    expect(startingEnvironment(machines, null)).toBe('b');
    expect(startingEnvironment([machine('a', 'expired')], null)).toBe('a');
    expect(startingEnvironment([], PREFERRED)).toBeNull();
  });
});

describe('the proposed choice', () => {
  it('is the preferred one, or no project and the first model without one', () => {
    const preferred = proposeChoice(offered(), fromPreferred);
    const first = proposeChoice(offered(), fromNothing);

    expect(toLaunchChoice(preferred.choice)).toEqual(PREFERRED);
    expect(preferred.replaced).toEqual([]);
    expect(first.choice).toMatchObject({ project: null, agent: { model: 'small' } });
    expect(first.replaced).toEqual([]);
    expect(toLaunchChoice(first.choice)).toBeNull();
  });

  it('names everything it had to replace until the owner picks it', () => {
    const other = project('b', 'other');
    const proposal = proposeChoice(
      offered({ environmentId: 'b', projects: [other], actions: ['check'] }),
      fromPreferred,
    );

    expect(proposal.replaced).toEqual(['machine', 'project', 'action']);
    expect(replacedText(proposal.replaced)).toContain('Skontroluj: stroj, projekt, čo spraviť.');
    expect(changeProject(changeAction(proposal, 'check'), other).replaced).toEqual(['machine']);
    expect(replacedText([])).toBeNull();
  });

  it('follows the repository to another machine', () => {
    const { choice } = changeProject(proposeChoice(offered(), fromPreferred), web);
    const next = proposeChoice(
      offered({
        environmentId: 'c',
        projects: [project('c', 'zero'), project('c', 'copy', { repositoryKey: 'git/web' })],
      }),
      { preferred: PREFERRED, previous: choice, wishes },
    );

    expect(next.choice).toMatchObject({ project: { projectId: 'copy' }, folder: null });
    expect(next.replaced).toEqual([]);
  });

  const onMachine = (
    environmentId: string,
    folders: LaunchProject['folders'],
    previous: ChoiceProposal = proposeChoice(offered(), fromPreferred),
  ): ChoiceProposal => {
    const workspaceRoot = environmentId === 'a' ? '/work/shop' : '/elsewhere/shop';
    const projects = [project(environmentId, 'shop', { workspaceRoot, folders })];
    return proposeChoice(offered({ environmentId, projects }), {
      preferred: PREFERRED,
      previous: previous.choice,
      wishes,
    });
  };

  it('finds the folder at the same place of the project on another machine', () => {
    const same = { path: '/elsewhere/shop/web', name: 'web' };

    const { choice, replaced } = onMachine('b', [same]);

    expect(choice).toMatchObject({ folder: same, isFolderUnconfirmed: false });
    expect(replaced).toEqual([]);
  });

  it.each([
    ['a', '/work/shop/old/web'],
    ['b', '/elsewhere/shop/old/web'],
  ])('never takes a folder of the same name from another place on %s', (machineId, path) => {
    const moved = onMachine(machineId, [{ path, name: 'web' }]);

    expect(moved.choice).toMatchObject({ folder: null, isFolderUnconfirmed: true });
    expect(moved.replaced).toEqual(['folder']);
    expect(toLaunchChoice(moved.choice)).toBeNull();
  });

  it('waits for a lost folder over other changes until the owner picks one', () => {
    const lost = onMachine('b', []);

    const back = onMachine('a', [API, WEB], onMachine('b', [], changeAction(lost, 'check')));

    expect(back.replaced).toEqual(['folder']);
    expect(toLaunchChoice(back.choice)).toBeNull();
    expect(toLaunchChoice(changeFolder(back, null).choice)).toMatchObject({ folderPath: null });
    expect(toLaunchChoice(changeProject(back, web).choice)).toMatchObject({ projectId: 'web' });
  });

  it('does not guess between two projects of the same name on another machine', () => {
    const { choice } = proposeChoice(offered(), fromPreferred);
    const copies = ['/x/shop', '/y/shop'].map((workspaceRoot) =>
      project('b', workspaceRoot, { title: 'shop', workspaceRoot }),
    );

    const next = proposeChoice(offered({ environmentId: 'b', projects: copies }), {
      preferred: PREFERRED,
      previous: choice,
      wishes,
    });

    expect(next.choice.project).toBeNull();
    expect(next.replaced).toEqual(['project']);
  });

  it('keeps the whole project the owner chose instead of the remembered folder', () => {
    const { choice } = changeFolder(proposeChoice(offered(), fromPreferred), null);

    const reloaded = proposeChoice(offered(), { preferred: PREFERRED, previous: choice, wishes });

    expect(reloaded.choice).toMatchObject({ project: { projectId: 'shop' }, folder: null });
    expect(reloaded.replaced).toEqual([]);
  });
});

describe('a change of the choice', () => {
  it('forgets the folder of another project and needs one for a fix in several', () => {
    const proposal = proposeChoice(offered(), fromPreferred);

    expect(changeProject(proposal, shop).choice.folder).toEqual(WEB);
    expect(changeProject(proposal, web).choice.folder).toBeNull();
    const fix = changeAction(changeFolder(proposal, null), 'fix').choice;
    expect(isFolderMissing(fix)).toBe(true);
    expect(toLaunchChoice(fix)).toBeNull();
  });

  it('takes the default model of another agent and keeps the model of the same one', () => {
    const { agents } = offered();
    const list = agents ?? [];
    const large = proposeChoice(offered(), fromPreferred);
    const other = changeAgent(large, list, agent('two', 'other'), null);

    expect(changeAgent(large, list, agent('one', 'small'), null).choice.agent?.model).toBe('large');
    expect(other.choice.agent?.model).toBe('other');
    const back = changeAgent(other, list, agent('one', 'small'), wishes[0] ?? null);
    expect(back.choice.agent?.model).toBe('large');
  });
});

describe('the offered lists', () => {
  it('show each project once, the newest first and the scratch project last', () => {
    const scratch = project('a', 'x', { isScratch: true, updatedAt: '2026-12-29T00:00:00Z' });
    const fresh = project('a', 'fresh', { updatedAt: '2026-12-20T00:00:00Z' });

    const projects = orderedProjects([scratch, web, fresh, fresh]);

    expect(projects.map(projectTitle)).toEqual(['fresh', 'web', 'Bez projektu']);
  });

  it('show the careful actions first', () => {
    expect(orderedActions(['fix', 'check'])).toEqual(['check', 'fix']);
  });
});
