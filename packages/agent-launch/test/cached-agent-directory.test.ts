import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { T3SessionService } from '../src/auth';
import type { T3Session } from '../src/contract';
import { CachedAgentDirectory } from '../src/directory/cached-agent-directory';
import { T3McpClient } from '../src/t3/t3-mcp-client';
import {
  type FakeAccess,
  fakeProject,
  fakeProvider,
  FakeT3Server,
  FixedClock,
  MemoryT3SessionStore,
} from './support';

const ANSWER_WITHIN_MS = 150;

let t3: FakeT3Server;
let clock: FixedClock;
let store: MemoryT3SessionStore;
let directory: CachedAgentDirectory;

const signedIn = (access: FakeAccess): T3Session => ({
  accessToken: t3.issueToken(access),
  expiresAt: '2027-01-28T10:00:00.000Z',
  environmentId: 'env-local',
  resource: t3.mcpUrl,
  grantedMode: access,
});

const buildDirectory = (answerWithinMs = ANSWER_WITHIN_MS): CachedAgentDirectory => {
  const sessions = new T3SessionService({ mcpUrl: t3.mcpUrl, store, clock });
  const client = new T3McpClient({ mcpUrl: t3.mcpUrl, tokens: sessions });
  return new CachedAgentDirectory({ client, sessions, clock, localLabel: 'Linux', answerWithinMs });
};

beforeEach(async () => {
  t3 = await FakeT3Server.start();
  clock = new FixedClock('2026-12-29T10:00:00.000Z');
  store = new MemoryT3SessionStore(signedIn('auto-accept-edits'));
  directory = buildDirectory();
});

afterEach(async () => {
  directory.stop();
  await t3.stop();
});

describe('CachedAgentDirectory', () => {
  it('lists this machine first and linked ones with their status', async () => {
    t3.linkMachine({ environmentId: 'env-mac', label: 'Mac', status: 'unreachable' });
    t3.linkMachine({ environmentId: 'env-old', label: 'Starý', status: 'expired' });

    expect(await directory.machines()).toEqual([
      { environmentId: 'env-local', label: 'Linux', status: 'online', isLocal: true },
      { environmentId: 'env-mac', label: 'Mac', status: 'offline', isLocal: false },
      { environmentId: 'env-old', label: 'Starý', status: 'expired', isLocal: false },
    ]);
  });

  it('lists every usable project once, the most recent first', async () => {
    const many = Array.from({ length: 120 }, (_, index) =>
      fakeProject({ id: `p-${index}`, updatedAt: new Date(index * 1000).toISOString() }),
    );
    t3.state.local.projects = [
      ...many,
      fakeProject({ id: 'deleted', deletedAt: '2026-12-01T10:00:00.000Z' }),
      fakeProject({ id: 'archived', archivedAt: '2026-12-01T10:00:00.000Z' }),
    ];

    const projects = await directory.projects('env-local');

    expect(projects).toHaveLength(120);
    expect(projects[0]).toEqual({
      environmentId: 'env-local',
      projectId: 'p-119',
      title: 'Ukážkový projekt',
      repositoryKey: 'git.example.test/team/example',
      workspaceRoot: '/work/example',
      folders: [],
      isScratch: false,
      updatedAt: '1970-01-01T00:01:59.000Z',
    });
  });

  it('offers only agents that can run supervised, favorites first', async () => {
    t3.state.local.providers = [
      fakeProvider({
        models: [{ id: 'plain' }, { id: 'liked', label: 'Obľúbený', favorite: true }],
      }),
      fakeProvider({ providerInstanceId: 'off', canRunChildTask: false }),
      fakeProvider({ providerInstanceId: 'unsafe', runtimeModes: ['full-access'] }),
    ];

    const agent = { instanceId: 'agent-1', driverKind: 'agent', provider: 'Agent', vendor: null };
    expect(await directory.agents('env-local')).toEqual([
      { ...agent, model: 'liked', modelName: 'Obľúbený', label: 'Agent - Obľúbený' },
      { ...agent, model: 'plain', modelName: 'plain', label: 'Agent - plain' },
    ]);
  });

  it.each([
    ['codex', 'OpenAI'],
    ['claudeAgent', 'Anthropic'],
    ['somethingNew', null],
  ])('names the company behind %s as %s', async (driverKind, vendor) => {
    t3.state.local.providers = [fakeProvider({ driverKind, displayName: null })];

    expect(await directory.agents('env-local')).toMatchObject([{ provider: driverKind, vendor }]);
  });

  it.each([
    ['read-only', []],
    ['approval-required', ['check', 'propose']],
    ['auto-accept-edits', ['check', 'propose', 'fix']],
  ] as const)('with %s access allows %j', async (access, actions) => {
    await store.save(signedIn(access));

    expect(await directory.allowedActions('env-local')).toEqual(actions);
  });

  it('says when the list of machines is verified, stale or incomplete', async () => {
    const mac = t3.linkMachine({ environmentId: 'env-mac', delayMs: 1000 });
    const local = { environmentId: 'env-local', status: 'online' };
    expect(await directory.machineReport()).toMatchObject({
      certainty: 'incomplete',
      machines: [local],
    });

    mac.delayMs = 0;
    await directory.refreshAll();
    const known = [local, { environmentId: 'env-mac', status: 'online' }];
    expect(await directory.machineReport()).toMatchObject({
      certainty: 'verified',
      machines: known,
    });

    await t3.stop();
    clock.advance(60_000);
    expect(await directory.machineReport()).toMatchObject({ certainty: 'stale', machines: known });
  });

  it('refreshes the list of machines on request and waits for the answer', async () => {
    const mac = t3.linkMachine({ environmentId: 'env-mac', delayMs: ANSWER_WITHIN_MS * 2 });
    expect(await directory.machineReport()).toMatchObject({ certainty: 'incomplete' });

    expect(await directory.refreshMachines()).toMatchObject({
      certainty: 'verified',
      machines: [{ environmentId: 'env-local' }, { environmentId: 'env-mac', status: 'online' }],
    });

    mac.delayMs = 0;
    mac.status = 'unreachable';
    expect((await directory.refreshMachines()).machines[1]?.status).toBe('offline');
    await t3.stop();
    clock.advance(60_000);
    expect(await directory.refreshMachines()).toMatchObject({
      certainty: 'stale',
      machines: [{ environmentId: 'env-local' }, { environmentId: 'env-mac' }],
    });
  });

  it('asks for a sign-in when a refresh of the machines finds a revoked session', async () => {
    await directory.machineReport();
    t3.revokeTokens();

    await expect(directory.refreshMachines()).rejects.toMatchObject({
      failure: { kind: 'sign-in-required' },
    });
  });

  it('loads this machine when the lookup of linked ones fails', async () => {
    const failure = { type: 'tool-error', code: 'orchestration_error', message: 'x' } as const;
    t3.failNext('t3_environment_links', failure);
    await expect(directory.refreshAll()).rejects.toMatchObject({ failure: { kind: 'tool' } });
    expect(t3.callsTo('t3_project_list')).toHaveLength(1);
    expect(t3.callsTo('orchestrator_capabilities')).toHaveLength(1);

    t3.failNext('t3_environment_links', failure);
    expect(await directory.machines()).toMatchObject([{ environmentId: 'env-local' }]);
    expect(await directory.projects('env-local')).toHaveLength(1);
    expect(t3.callsTo('t3_project_list')).toHaveLength(1);
  });

  it('reports a stopped T3 Code instead of a healthy machine', async () => {
    await t3.stop();
    await expect(directory.machineReport()).rejects.toMatchObject({
      failure: { kind: 'unreachable' },
    });
  });

  it('caps the actions of a linked machine by the access of its link', async () => {
    t3.linkMachine({ environmentId: 'env-mac', access: 'approval-required' });

    expect(await directory.allowedActions('env-mac')).toEqual(['check', 'propose']);
    expect(await directory.allowedActions('env-unknown')).toEqual([]);
  });

  it('offers no action on an expired link', async () => {
    t3.linkMachine({ environmentId: 'env-old', status: 'expired' });

    expect(await directory.allowedActions('env-old')).toEqual([]);
  });

  it('asks for a sign-in instead of guessing the actions of a revoked session', async () => {
    t3.revokeTokens();

    await expect(directory.allowedActions('env-local')).rejects.toMatchObject({
      failure: { kind: 'sign-in-required' },
    });
  });

  it('answers in time for this machine while a linked one hangs', async () => {
    t3.linkMachine({ environmentId: 'env-mac', delayMs: 1000 });
    const startedAt = performance.now();

    const machines = await directory.machines();
    const [projects, agents, actions] = await Promise.all([
      directory.projects('env-local'),
      directory.agents('env-local'),
      directory.allowedActions('env-local'),
    ]);

    expect(performance.now() - startedAt).toBeLessThan(ANSWER_WITHIN_MS * 3);
    expect(machines.map(({ environmentId }) => environmentId)).toEqual(['env-local']);
    expect([projects.length, agents.length, actions.length]).toEqual([1, 1, 3]);
    await expect(directory.projects('env-mac')).rejects.toMatchObject({
      failure: { kind: 'unreachable' },
    });
  });

  it('serves known data for a machine that went offline', async () => {
    const mac = t3.linkMachine({ environmentId: 'env-mac' });
    await directory.refreshAll();
    mac.status = 'unreachable';
    await directory.refreshAll();
    const calls = t3.callsTo('t3_project_list').length;

    expect((await directory.machines())[1]?.status).toBe('offline');
    expect(await directory.projects('env-mac')).toHaveLength(1);
    expect(await directory.agents('env-mac')).toHaveLength(1);
    expect(t3.callsTo('t3_project_list')).toHaveLength(calls);
  });

  it('answers from memory for a minute, then refreshes behind a stale answer', async () => {
    await directory.projects('env-local');
    t3.state.local.projects = [];
    expect(await directory.projects('env-local')).toHaveLength(1);
    expect(t3.callsTo('t3_project_list')).toHaveLength(1);

    clock.advance(60_000);
    expect(await directory.projects('env-local')).toHaveLength(1);
    await expect.poll(() => directory.projects('env-local')).toEqual([]);
  });

  it('keeps answering from memory while T3 Code is down', async () => {
    await directory.refreshAll();
    await t3.stop();
    clock.advance(60_000);

    expect(await directory.machines()).toHaveLength(1);
    expect(await directory.projects('env-local')).toHaveLength(1);
  });

  it('warms up in the background so the first picker needs no request', async () => {
    directory.start();
    await expect.poll(() => t3.callsTo('orchestrator_capabilities').length).toBe(1);
    await directory.projects('env-local');
    await directory.agents('env-local');

    expect(t3.callsTo('t3_project_list')).toHaveLength(1);
    expect(t3.callsTo('orchestrator_capabilities')).toHaveLength(1);
  });

  it('asks for a sign-in and forgets the data of the previous session', async () => {
    await directory.projects('env-local');
    await store.clear();
    await expect(directory.machines()).rejects.toMatchObject({
      failure: { kind: 'sign-in-required' },
    });

    t3.state.local.projects = [];
    await store.save(signedIn('approval-required'));
    expect(await directory.projects('env-local')).toEqual([]);
  });
});
