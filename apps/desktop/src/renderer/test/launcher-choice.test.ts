import type { PickedChoice } from '@relay/agent-launch/choice';
import type { LaunchAgentOption, LaunchMachineOption, LaunchProjectOption } from '@relay/shared';
import { MAX_WANTED_MODELS } from '@relay/shared';
import { describe, expect, it } from 'vitest';
import { carriedChoice, isMachineLost } from '../src/features/launcher/picker/choice';
import { filterOptions } from '../src/features/launcher/picker/filter-options';
import { withFirstWish, withLastWish } from '../src/features/launcher/picker/wishes';

const machine = (environmentId: string): LaunchMachineOption => ({
  environmentId,
  label: environmentId,
  status: 'online',
  isLocal: false,
});

const API = { path: '/work/shop/api', name: 'api' };

const project = (projectId: string): LaunchProjectOption => ({
  environmentId: 'a',
  projectId,
  title: projectId,
  repositoryKey: null,
  workspaceRoot: null,
  folders: [API],
  isScratch: false,
  updatedAt: null,
});

const agent = (model: string): LaunchAgentOption => ({
  instanceId: 'agent',
  driverKind: 'agent',
  provider: 'Agent',
  vendor: null,
  model,
  modelName: model,
  label: model,
});

const picked: PickedChoice = {
  environmentId: 'a',
  project: project('shop'),
  folder: API,
  isFolderUnconfirmed: false,
  agent: agent('large'),
  action: 'propose',
};

describe('launcher choice', () => {
  it('notices that the visible machine left the list, but not while the list is empty', () => {
    expect(isMachineLost([machine('a')], 'b')).toBe(true);
    expect(isMachineLost([machine('a')], 'a')).toBe(false);
    expect(isMachineLost([machine('a')], null)).toBe(false);
    expect(isMachineLost([], 'b')).toBe(false);
  });

  it('survives a machine that offers nothing', () => {
    const nothing = {
      project: null,
      folder: null,
      isFolderUnconfirmed: false,
      agent: null,
      action: null,
    };

    const carried = carriedChoice({ environmentId: 'b', ...nothing }, picked);

    expect(carried).toEqual({ ...picked, environmentId: 'b' });
    expect(carriedChoice(null, picked)).toBe(picked);
  });

  it('keeps waiting for a folder on a machine that offers nothing', () => {
    const waiting = { ...picked, folder: null, isFolderUnconfirmed: true };
    const nothing = { ...picked, environmentId: 'b', project: null, folder: null };

    expect(carriedChoice(nothing, waiting)?.isFolderUnconfirmed).toBe(true);
    expect(carriedChoice({ ...picked, folder: null }, waiting)?.isFolderUnconfirmed).toBe(false);
  });

  it('does not carry the folder of an earlier project to a new one', () => {
    const current = { ...picked, project: project('web'), folder: null };

    expect(carriedChoice(current, picked)).toMatchObject({
      project: { projectId: 'web' },
      folder: null,
    });
  });
});

describe('wished models', () => {
  const names = (wishes: ReturnType<typeof withFirstWish>) => wishes.map(({ model }) => model);

  it('start with the picked one and list each model once', () => {
    const wishes = withFirstWish(withFirstWish([], agent('a')), agent('b'));

    expect(names(withFirstWish(wishes, agent('a')))).toEqual(['a', 'b']);
    expect(names(withLastWish(wishes, agent('b')))).toEqual(['b', 'a']);
    expect(names(withLastWish(wishes, agent('c')))).toEqual(['b', 'a', 'c']);
  });

  it('keep the known provider of a model remembered without it', () => {
    const remembered = [{ instanceId: 'agent', driverKind: null, model: 'a' }];

    expect(withLastWish(remembered, agent('a'))).toEqual([
      { instanceId: 'agent', driverKind: 'agent', model: 'a' },
    ]);
  });

  it('stay within the limit of one request', () => {
    const many = Array.from({ length: 30 }, (_, index) => agent(String(index)));

    const wishes = many.reduce(withFirstWish, withFirstWish([], null));

    expect(wishes).toHaveLength(MAX_WANTED_MODELS);
    expect(wishes[0]?.model).toBe('29');
  });
});

describe('filtered options', () => {
  const option = (label: string, description: string | null = null) => ({
    value: label,
    label,
    description,
  });
  const options = [option('Účtovníctvo', 'git/billing'), option('Obchod', '…/me/shop')];

  it('match every word in the name or the description without diacritics', () => {
    expect(filterOptions(options, 'uctov')).toEqual([options[0]]);
    expect(filterOptions(options, 'SHOP obch')).toEqual([options[1]]);
    expect(filterOptions(options, ' ')).toEqual(options);
    expect(filterOptions(options, 'sklad')).toEqual([]);
  });
});
