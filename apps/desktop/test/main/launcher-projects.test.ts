import { FakeT3Server, fakeProject, fakeProvider } from '@relay/agent-launch/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { choiceOf, LauncherHarness, slackSource } from './support/launcher-harness';
import { createTempDir, type TempDir } from './support/temp-dir';

const CREATE = 't3_project_create';
const SHOP = { environmentId: 'env-local', workspaceRoot: '/work/shop' };
const MODEL_2 = { instanceId: 'agent-1', driverKind: 'agent', model: 'model-2' };
const HIDDEN = { instanceId: 'agent-1', driverKind: 'agent', model: 'hidden-1' };

let dir: TempDir;
let t3: FakeT3Server;
let harness: LauncherHarness;

beforeEach(async () => {
  dir = await createTempDir();
  t3 = await FakeT3Server.start();
  t3.state.local.folders = { [SHOP.workspaceRoot]: [] };
  harness = new LauncherHarness(dir, t3);
  await harness.enable();
  await harness.signIn({ allowEdits: true });
});

afterEach(async () => {
  await t3.stop();
  await dir.remove();
});

const optionsFor = async (source = slackSource()) => {
  const { draftId } = await harness.open(source);
  const options = await harness.call('local.launcher.options', { draftId });
  expect(options.status).toBe('ready');
  return options.status === 'ready' ? options : null;
};

describe('launcher projects', () => {
  it('lists folders and puts the scratch project last', async () => {
    const api = { path: '/work/example/api', name: 'api' };
    t3.state.local.projects = [
      fakeProject({
        id: 'scratch',
        workspaceRoot: '/home/me/.t3/scratch',
        updatedAt: '2026-12-29T00:00:00.000Z',
      }),
      fakeProject({ trackedFolders: [api] }),
    ];

    const { projects } = await harness.catalog();

    expect(projects).toMatchObject([
      { projectId: 'project-1', folders: [api], isScratch: false },
      { projectId: 'scratch', isScratch: true },
    ]);
  });

  it('reads a project added in T3 Code only after a refresh', async () => {
    await harness.catalog();
    t3.state.local.projects.push(fakeProject({ id: 'new', updatedAt: '2026-12-01T00:00:00.000Z' }));
    expect((await harness.catalog()).projects).toHaveLength(1);

    const refreshed = await harness.call('local.launcher.refreshProjects', {
      environmentId: 'env-local',
    });

    expect(refreshed).toMatchObject({
      status: 'ready',
      projects: [{ projectId: 'project-1' }, { projectId: 'new' }],
    });
    expect((await harness.catalog()).projects).toHaveLength(2);
  });

  it('does not add a project with the access the sign-in asks for', async () => {
    expect((await harness.catalog()).canAddProjects).toBe(false);

    const outcome = await harness.call('local.launcher.addProject', SHOP);

    expect(outcome).toEqual({ status: 'failed', reason: 'access-denied' });
    expect(t3.callsTo(CREATE)).toHaveLength(0);
  });

  it('adds one when the access allows it', async () => {
    await harness.grantFullAccess();
    expect((await harness.catalog()).canAddProjects).toBe(true);

    const outcome = await harness.call('local.launcher.addProject', SHOP);

    expect(outcome).toMatchObject({ status: 'added', project: { title: 'shop' } });
    expect(t3.callsTo(CREATE)).toHaveLength(1);
    expect(t3.threads).toHaveLength(0);
  });

  it('asks for a sign-in when there is none', async () => {
    await harness.call('local.launcher.signOut');

    expect(await harness.call('local.launcher.addProject', SHOP)).toEqual({
      status: 'failed',
      reason: 'sign-in-required',
    });
    expect(
      await harness.call('local.launcher.refreshProjects', { environmentId: 'env-local' }),
    ).toMatchObject({ status: 'failed', reason: 'sign-in-required' });
    expect(await harness.call('local.launcher.models')).toMatchObject({
      agents: null,
      failure: { reason: 'sign-in-required' },
    });
  });
});

describe('launcher models', () => {
  beforeEach(() => {
    t3.state.local.providers = [
      fakeProvider({
        models: [
          { id: 'model-1', label: 'Model 1' },
          { id: 'model-2', label: 'Model 2' },
        ],
        unlistedModels: [{ id: 'hidden-1', label: 'Hidden 1' }],
      }),
    ];
  });

  it('wishes the remembered model, then the default and then the last used one', async () => {
    const draft = await harness.open();
    await harness.launch(draft, choiceOf());
    await harness.call('local.launcher.setDefaultModel', MODEL_2);
    expect((await optionsFor())?.wishes.map(({ model }) => model)).toEqual(['model-2', 'model-1']);

    const again = await harness.open();
    const remembered = choiceOf({ model: 'hidden-1' });
    await harness.launch(again, remembered, { remember: true, repeat: true });

    const options = await optionsFor();
    expect(options?.wishes.map(({ model }) => model)).toEqual(['hidden-1', 'model-2', 'hidden-1']);
    expect(options?.preferred).toEqual(remembered);
  });

  it('offers a wanted model that T3 Code leaves out of its short list', async () => {
    const { agents } = await harness.catalog('env-local', [HIDDEN]);

    expect(agents?.map(({ modelName }) => modelName)).toContain('Hidden 1');
  });

  it('keeps the default model after a restart and offers it in the settings', async () => {
    expect(await harness.call('local.launcher.defaultModel')).toBeNull();
    await harness.call('local.launcher.setDefaultModel', HIDDEN);
    harness.restart();

    expect(await harness.call('local.launcher.defaultModel')).toEqual(HIDDEN);
    const { agents, failure } = await harness.call('local.launcher.models');
    expect(failure).toBeNull();
    expect(agents?.map(({ model }) => model)).toContain('hidden-1');
  });
});
