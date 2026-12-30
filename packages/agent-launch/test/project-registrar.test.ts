import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CachedAgentDirectory, ProjectRegistrar, T3McpClient, T3SessionService } from '../src';
import { fakeProject, type FakeT3Server } from './support';
import { LaunchBench } from './support/launch-bench';

const CREATE = 't3_project_create';
const API = { path: '/work/shop/api', name: 'api', discovered: true };
const SHOP = { environmentId: 'env-local', workspaceRoot: '/work/shop' };

let bench: LaunchBench;
let t3: FakeT3Server;
let directory: CachedAgentDirectory;
let registrar: ProjectRegistrar;

beforeEach(async () => {
  bench = await LaunchBench.start();
  await bench.signIn('full-access');
  t3 = bench.t3;
  t3.state.local.folders = { '/work/shop': [API] };
  const { clock, store } = bench;
  const sessions = new T3SessionService({ mcpUrl: t3.mcpUrl, store, clock });
  const client = new T3McpClient({ mcpUrl: t3.mcpUrl, tokens: sessions, launchTimeoutMs: 200 });
  directory = new CachedAgentDirectory({ client, sessions, clock });
  registrar = new ProjectRegistrar({ client, sessions, lists: directory });
});

afterEach(() => bench.stop());

describe('ProjectRegistrar', () => {
  it('adds a folder under its name and finds the repositories inside', async () => {
    await directory.projects('env-local');

    const outcome = await registrar.add({ ...SHOP, workspaceRoot: '/work/other/../shop/' });

    expect(outcome).toMatchObject({
      status: 'added',
      project: {
        title: 'shop',
        workspaceRoot: '/work/shop',
        folders: [{ path: API.path, name: API.name }],
      },
    });
    expect(t3.callsTo(CREATE)).toEqual([{ workspaceRoot: '/work/shop', title: 'shop' }]);
    expect(await directory.projects('env-local')).toHaveLength(2);
    expect(t3.threads).toHaveLength(0);
  });

  it('returns the project a folder already has, also without the right to add one', async () => {
    await bench.signIn('approval-required');

    const outcome = await registrar.add({ ...SHOP, workspaceRoot: '/work/example/' });

    expect(outcome).toMatchObject({ status: 'existing', project: { projectId: 'project-1' } });
    expect(t3.callsTo(CREATE)).toHaveLength(0);
  });

  it('adds a project on a linked machine', async () => {
    const mac = t3.linkMachine({ environmentId: 'env-mac', access: 'full-access' });
    mac.folders = { '/work/shop': [] };

    const outcome = await registrar.add({ ...SHOP, environmentId: 'env-mac' });

    expect(outcome).toMatchObject({ status: 'added', project: { environmentId: 'env-mac' } });
    expect(mac.projects).toHaveLength(2);
    expect(t3.state.local.projects).toHaveLength(1);
  });

  it.each([
    [{ access: 'auto-accept-edits' }, 'access-denied'],
    [{ access: 'full-access', status: 'unreachable' }, 'machine-offline'],
    [{ access: 'full-access', status: 'expired' }, 'machine-expired'],
  ] as const)('refuses a linked machine with %j as %s', async (state, reason) => {
    t3.linkMachine({ environmentId: 'env-mac', ...state });

    const outcome = await registrar.add({ ...SHOP, environmentId: 'env-mac' });

    expect(outcome).toEqual({ status: 'failed', reason });
    expect(t3.callsTo(CREATE)).toHaveLength(0);
  });

  it.each(['approval-required', 'auto-accept-edits'] as const)(
    'needs more than %s access and does not even ask',
    async (access) => {
      await bench.signIn(access);

      expect(await directory.canAddProjects('env-local')).toBe(false);
      expect(await registrar.add(SHOP)).toEqual({ status: 'failed', reason: 'access-denied' });
      expect(t3.callsTo(CREATE)).toHaveLength(0);
    },
  );

  it('says why T3 Code refused the folder', async () => {
    expect(await directory.canAddProjects('env-local')).toBe(true);
    const missing = { ...SHOP, workspaceRoot: '/work/missing' };
    expect(await registrar.add(missing)).toMatchObject({ reason: 'folder-missing' });
    expect(await registrar.add({ ...SHOP, workspaceRoot: 'shop' })).toMatchObject({
      reason: 'invalid-path',
    });

    t3.state.local.projects.push(
      fakeProject({ id: 'old', workspaceRoot: '/work/shop', archivedAt: '2026-12-01T10:00:00Z' }),
    );
    expect(await registrar.add(SHOP)).toMatchObject({ reason: 'project-hidden' });

    t3.revokeTokens();
    expect(await registrar.add(SHOP)).toMatchObject({ reason: 'sign-in-required' });
    await t3.stop();
  });

  it.each([
    { type: 'drop-after-run' },
    { type: 'garbled-reply' },
    { type: 'http-status', status: 502, run: true },
  ] as const)('finds a project whose reply was lost: %j', async (fault) => {
    t3.failNext(CREATE, fault);

    expect(await registrar.add(SHOP)).toMatchObject({ status: 'added' });
    expect(t3.callsTo(CREATE)).toHaveLength(1);
  });

  it('stays uncertain without a reply and looks at the list before it adds again', async () => {
    t3.failNext(CREATE, { type: 'drop-before-run' });
    expect(await registrar.add(SHOP)).toEqual({ status: 'failed', reason: 'uncertain' });

    t3.state.local.projects.push(fakeProject({ id: 'late', workspaceRoot: '/work/shop' }));

    expect(await registrar.add(SHOP)).toMatchObject({
      status: 'existing',
      project: { projectId: 'late' },
    });
    expect(t3.callsTo(CREATE)).toHaveLength(1);
  });
});
