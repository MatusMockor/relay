import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CachedAgentDirectory, T3McpClient, T3SessionService } from '../src';
import {
  type FakeProvider,
  fakeProvider,
  FakeT3Server,
  FixedClock,
  MemoryT3SessionStore,
} from './support';

const CAPABILITIES = 'orchestrator_capabilities';
const ANSWER_WITHIN_MS = 400;
const SEARCHES_AT_ONCE = 6;

let t3: FakeT3Server;
let clock: FixedClock;
let directory: CachedAgentDirectory;

const named = (count: number, prefix: string): FakeProvider['models'] =>
  Array.from({ length: count }, (_, index) => ({ id: `${prefix}-${index + 1}` }));

const provider = (overrides: Partial<FakeProvider>): FakeProvider =>
  fakeProvider({
    providerInstanceId: 'main',
    driverKind: 'driver',
    displayName: 'Main',
    ...overrides,
  });

const wantedModel = (model: string) => ({ instanceId: 'main', driverKind: null, model });

const models = async (...wanted: string[]): Promise<string[]> => {
  const agents = await directory.agents('env-local', wanted.map(wantedModel));
  return agents.map(({ model }) => model);
};

const refuseSearches = (count: number): void => {
  for (let search = 0; search < count; search += 1) {
    t3.failNext(CAPABILITIES, { type: 'tool-error', code: 'busy', message: 'x' });
  }
};

const searches = (): number => t3.callsTo(CAPABILITIES).length;

beforeEach(async () => {
  t3 = await FakeT3Server.start();
  clock = new FixedClock('2026-12-29T10:00:00.000Z');
  const store = new MemoryT3SessionStore({
    accessToken: t3.issueToken('auto-accept-edits'),
    expiresAt: '2027-01-28T10:00:00.000Z',
    environmentId: 'env-local',
    resource: t3.mcpUrl,
    grantedMode: 'auto-accept-edits',
  });
  const sessions = new T3SessionService({ mcpUrl: t3.mcpUrl, store, clock });
  const client = new T3McpClient({ mcpUrl: t3.mcpUrl, tokens: sessions });
  directory = new CachedAgentDirectory({
    client,
    sessions,
    clock,
    answerWithinMs: ANSWER_WITHIN_MS,
  });
});

afterEach(async () => {
  directory.stop();
  await t3.stop();
});

describe('the models T3 Code leaves out of its short list', () => {
  it('are found by searching until every counted one is known', async () => {
    t3.state.local.providers = [
      provider({
        models: named(6, 'nova'),
        unlistedModels: [...named(12, 'nova-mini'), { id: 'x9' }],
      }),
      provider({
        providerInstanceId: 'other',
        models: named(4, 'terra'),
        unlistedModels: named(5, 'luna'),
      }),
    ];

    const found = await models();

    expect(new Set(found).size).toBe(28);
    expect(found.slice(0, 6)).toEqual(named(6, 'nova').map(({ id }) => id));
    expect(found.indexOf('nova-mini-2')).toBeLessThan(found.indexOf('nova-mini-10'));
    const asked = searches();
    await models();
    expect(searches()).toBe(asked);
  });

  it('are not searched for when the list is complete or the provider cannot run', async () => {
    t3.state.local.providers = [
      provider({ models: named(3, 'nova') }),
      provider({
        providerInstanceId: 'off',
        canRunChildTask: false,
        unlistedModels: named(3, 'x'),
      }),
    ];

    expect(await models()).toHaveLength(3);
    expect(searches()).toBe(1);
  });

  it('appear without a restart when T3 Code gets a new one', async () => {
    t3.state.local.providers = [provider({ models: named(2, 'nova') })];
    expect(await models()).toHaveLength(2);

    t3.state.local.providers = [
      provider({ models: named(2, 'nova'), unlistedModels: [{ id: 'fresh', label: 'Fresh' }] }),
    ];
    await directory.refreshAll();

    expect(await models()).toEqual(['nova-1', 'nova-2', 'fresh']);
  });

  it('are all found for lists shaped like the real ones with few searches', async () => {
    const versions = (family: string, numbers: string[]): FakeProvider['models'] =>
      numbers.map((number) => ({ id: `nova-${family}-${number.replace('.', '-')}` }));
    t3.state.local.providers = [
      provider({
        models: [{ id: 'orb-6.3-red' }, { id: 'orb-6.2-sun' }, { id: 'orb-6-moon' }],
        unlistedModels: ['5.9-red', '5.9-sun', '5.6-moon', '5.5', '5.4-mini', '4o'].map((id) => ({
          id: `orb-${id}`,
        })),
      }),
      provider({
        providerInstanceId: 'nova',
        displayName: 'Nova',
        models: [...versions('major', ['5.6', '5.5']), ...versions('minor', ['5.6', '5.5'])],
        unlistedModels: [
          ...versions('major', ['5', '4.8', '4.7', '4.6', '4.5']),
          ...versions('minor', ['5', '4.6']),
          ...versions('mythic', ['5.2', '5.1', '5']),
          ...versions('micro', ['5.5', '4.5']),
        ],
      }),
      provider({ providerInstanceId: 'third', models: named(8, 'terra') }),
    ];

    expect(await models()).toHaveLength(9 + 16 + 8);
    expect(searches()).toBeLessThanOrEqual(31);
  });

  it('include a wanted one that replaced another one at an unchanged count', async () => {
    const withHidden = (id: string): FakeProvider =>
      provider({ models: named(2, 'nova'), unlistedModels: [{ id }] });
    t3.state.local.providers = [withHidden('old')];
    expect(await models()).toEqual(['nova-1', 'nova-2', 'old']);
    t3.state.local.providers = [withHidden('fresh')];

    expect(await models('fresh')).toContain('fresh');
    await directory.refreshAll();
    expect(await models()).toEqual(['nova-1', 'nova-2', 'fresh']);
  });

  it('are asked for a missing wanted one again only after a while', async () => {
    t3.state.local.providers = [
      provider({ models: named(2, 'nova'), unlistedModels: [{ id: 'x' }] }),
    ];
    const checks = (): number =>
      t3.callsTo(CAPABILITIES).filter(({ search }) => search === 'gone').length;
    await models('gone');
    await models('gone');
    expect(checks()).toBe(1);

    clock.advance(60 * 1000);
    await models('gone');
    expect(checks()).toBe(2);
  });

  it('show a wanted one again when an old negative answer cannot be confirmed', async () => {
    t3.state.local.providers = [
      provider({ models: named(2, 'nova'), unlistedModels: [{ id: 'x' }] }),
    ];
    expect(await models('gone')).not.toContain('gone');

    clock.advance(60 * 1000);
    await directory.refreshAll();
    refuseSearches(1);

    expect(await models('gone')).toContain('gone');
  });

  it('carry the current name of their provider', async () => {
    const renamed = (displayName: string): FakeProvider =>
      provider({ displayName, models: named(1, 'nova'), unlistedModels: [{ id: 'x' }] });
    t3.state.local.providers = [renamed('Before')];
    await models();
    t3.state.local.providers = [renamed('After')];
    await directory.refreshAll();

    const agents = await directory.agents('env-local');

    expect(agents.map(({ provider: name }) => name)).toEqual(['After', 'After']);
  });

  it('cost only a limited number of searches when some can never be found', async () => {
    t3.state.local.providers = [provider({ models: named(2, 'nova'), omittedModels: 40 })];
    for (let round = 0; round < 3; round += 1) {
      await models();
      await directory.refreshAll();
    }

    expect(searches()).toBeLessThanOrEqual(65);
  });

  it('are checked again after an hour even when the short list stays the same', async () => {
    const withHidden = (id: string): FakeProvider =>
      provider({ models: named(2, 'nova'), unlistedModels: [{ id }] });
    t3.state.local.providers = [withHidden('old')];
    expect(await models()).toEqual(['nova-1', 'nova-2', 'old']);
    t3.state.local.providers = [withHidden('fresh')];

    await directory.refreshAll();
    expect(await models()).toContain('old');

    clock.advance(60 * 60 * 1000);
    await directory.refreshAll();
    expect(await models()).toEqual(['nova-1', 'nova-2', 'fresh']);
  });

  it('put a wanted one first in the search', async () => {
    t3.state.local.providers = [
      provider({
        models: named(8, 'nova'),
        unlistedModels: [...named(200, 'nova'), { id: 'zz-9' }],
      }),
    ];

    expect(await models('zz-9')).toContain('zz-9');
    expect(t3.callsTo(CAPABILITIES)[1]).toMatchObject({ search: 'zz-9' });
  });

  it('keep a wanted one selectable while T3 Code cannot confirm it', async () => {
    t3.state.local.providers = [
      provider({ models: named(2, 'nova'), unlistedModels: named(3, 'x') }),
    ];
    await directory.refreshAll();
    t3.state.local.providers = [
      provider({ models: named(2, 'nova'), unlistedModels: named(9, 'x') }),
    ];
    t3.failNext(CAPABILITIES, { type: 'delay', milliseconds: 0 });
    refuseSearches(SEARCHES_AT_ONCE);
    await directory.refreshAll();
    refuseSearches(SEARCHES_AT_ONCE + 1);

    expect(await models('x-9')).toEqual(['nova-1', 'nova-2', 'x-9']);
    expect(await models('x-9')).toHaveLength(11);
  });

  it('do not include a wanted one that T3 Code says is gone', async () => {
    t3.state.local.providers = [provider({ models: named(2, 'nova'), omittedModels: 40 })];

    expect(await models('gone')).toEqual(['nova-1', 'nova-2']);
  });

  it('never make the answer late and are continued later', async () => {
    const mac = t3.linkMachine({
      environmentId: 'env-mac',
      delayMs: 150,
      providers: [provider({ models: named(8, 'nova'), unlistedModels: named(30, 'terra-x') })],
    });
    const startedAt = performance.now();
    const first = await directory.agents('env-mac');

    expect(performance.now() - startedAt).toBeLessThan(ANSWER_WITHIN_MS + 150);
    expect(first.length).toBeGreaterThanOrEqual(8);
    expect(first.length).toBeLessThan(38);

    mac.delayMs = 0;
    await expect.poll(async () => (await directory.agents('env-mac')).length).toBe(38);
  });
});
