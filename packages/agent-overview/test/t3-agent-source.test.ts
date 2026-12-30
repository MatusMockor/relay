import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NodeHttpTransport, type T3Credentials } from '../src';
import { T3AgentSource } from '../src/t3/t3-agent-source';
import { MemoryCredentials } from './support/memory-credentials';
import { EXPIRED, NOW, OLD, readSource, RECENT, statesByTitle } from './support/reading';
import { T3Stub } from './support/t3-stub';

let stub: T3Stub;

const credentials = (patch: Partial<T3Credentials> = {}) =>
  new MemoryCredentials<T3Credentials>({
    mcpUrl: stub.mcpUrl,
    accessToken: stub.token,
    expiresAt: '2026-01-30T00:00:00.000Z',
    ...patch,
  });

const sourceWith = (store = credentials(), now = () => NOW) =>
  new T3AgentSource({
    config: { mcpUrl: stub.mcpUrl, webUrl: 'https://t3.example.test/', machineName: 'Linux' },
    credentials: store,
    transport: new NodeHttpTransport(),
    now,
  });

const thread = (title: string, status: string, patch = {}) => ({
  threadId: `mcp:launch:${title}`,
  projectId: 'project-1',
  title,
  status,
  updatedAt: RECENT,
  ...patch,
});

beforeEach(async () => {
  stub = await new T3Stub().start();
  stub.environments.set('env-own', {
    label: 'own',
    status: 'reachable',
    threads: [
      thread('beží', 'running'),
      thread('čaká na agenta', 'waiting'),
      thread('čaká na mňa', 'waiting', { waitingForInput: true }),
      thread('spadlo', 'failed'),
      thread('hotové', 'completed'),
      thread('zrušené', 'cancelled'),
      thread('staré', 'completed', { updatedAt: OLD }),
      thread('odložené', 'completed', { settled: true }),
      thread('nečinné', 'idle'),
    ],
  });
});

afterEach(async () => {
  await stub.stop();
});

describe('T3AgentSource', () => {
  it('maps threads to overview states and skips old, settled and idle ones', async () => {
    const snapshot = await readSource(sourceWith());
    expect(snapshot.status).toBe('ok');
    expect(snapshot.detail).toBeNull();
    expect(statesByTitle(snapshot.runs)).toEqual({
      beží: 'working',
      'čaká na agenta': 'working',
      'čaká na mňa': 'needsMe',
      spadlo: 'failed',
      hotové: 'done',
      zrušené: 'done',
    });
    expect(snapshot.runs.find((run) => run.title === 'beží')).toMatchObject({
      project: 'Acme',
      machine: 'Linux',
      url: 'https://t3.example.test/threads/env-own/mcp%3Alaunch%3Abe%C5%BE%C3%AD',
    });
  });

  it('asks for the owner only when T3 Code reports an open question or approval', async () => {
    stub.environments.set('env-own', {
      label: 'own',
      status: 'reachable',
      threads: [
        thread('čaká na príkaz', 'waiting', { waitingForInput: false }),
        thread('otázka po behu', 'completed', { waitingForInput: true }),
        thread('starší server', 'waiting'),
      ],
    });
    expect(statesByTitle((await readSource(sourceWith())).runs)).toEqual({
      'čaká na príkaz': 'working',
      'otázka po behu': 'needsMe',
      'starší server': 'working',
    });
  });

  it('keeps a failure for 14 days unless its thread is settled or archived', async () => {
    stub.environments.set('env-own', {
      label: 'own',
      status: 'reachable',
      threads: [
        thread('nevyriešené', 'failed', { updatedAt: OLD }),
        thread('po dvoch týždňoch', 'failed', { updatedAt: EXPIRED }),
        thread('vybavené', 'failed', { settled: true }),
        thread('archivované', 'failed', { archivedAt: RECENT }),
        thread('dávno hotové', 'completed', { updatedAt: OLD }),
      ],
    });
    expect(statesByTitle((await readSource(sourceWith())).runs)).toEqual({ nevyriešené: 'failed' });
  });

  it('builds the run id from the environment and the thread', async () => {
    const { runs } = await readSource(sourceWith());
    expect(runs.find((run) => run.title === 'hotové')?.id).toBe('env-own/mcp:launch:hotové');
  });

  it('keeps the time a run finished when its thread changes later', async () => {
    const source = sourceWith();
    const later = '2026-01-02T08:45:00.000Z';
    const finish = (updatedAt: string, latestRunId: string | null) => {
      stub.environments.set('env-own', {
        label: 'own',
        status: 'reachable',
        threads: [thread('hotové', 'completed', { updatedAt, latestRunId })],
      });
    };
    const finishedAt = async () => (await readSource(source)).runs[0]?.updatedAt;

    finish(RECENT, 'run-1');
    expect(await finishedAt()).toBe(RECENT);
    finish(later, 'run-1');
    expect(await finishedAt()).toBe(RECENT);
    finish(later, 'run-2');
    expect(await finishedAt()).toBe(later);
  });

  it('forgets the finish times of a removed machine', async () => {
    const source = sourceWith();
    const later = '2026-01-02T08:45:00.000Z';
    const link = (updatedAt: string) => {
      stub.environments.set('env-mac', {
        label: 'Notebook',
        status: 'reachable',
        threads: [thread('na notebooku', 'completed', { updatedAt, latestRunId: 'run-1' })],
      });
    };
    const finishedAt = async () =>
      (await readSource(source)).runs.find(({ title }) => title === 'na notebooku')?.updatedAt;

    link(RECENT);
    expect(await finishedAt()).toBe(RECENT);
    link(later);
    expect(await finishedAt()).toBe(RECENT);
    stub.environments.delete('env-mac');
    expect(await finishedAt()).toBeUndefined();
    link(later);
    expect(await finishedAt()).toBe(later);
  });

  it('trusts the newest time when T3 Code does not name the run', async () => {
    const source = sourceWith();
    await readSource(source);
    stub.environments.set('env-own', {
      label: 'own',
      status: 'reachable',
      threads: [thread('hotové', 'completed', { updatedAt: '2026-01-02T08:45:00.000Z' })],
    });
    expect((await readSource(source)).runs[0]?.updatedAt).toBe('2026-01-02T08:45:00.000Z');
  });

  it('calls only read tools and sends no Origin header', async () => {
    await readSource(sourceWith());
    expect(new Set(stub.calls.map((call) => call.tool))).toEqual(
      new Set(['t3_environment_links', 't3_project_list', 't3_thread_list']),
    );
    expect(stub.origins.every((origin) => origin === undefined)).toBe(true);
  });

  it('follows pages and reads replies sent as an event stream', async () => {
    stub.pageSize = 1;
    stub.useEventStream = true;
    const snapshot = await readSource(sourceWith());
    expect(snapshot.runs).toHaveLength(6);
    expect(snapshot.detail).toBeNull();
  });

  it('says when the list is cut short', async () => {
    stub.pageSize = 1;
    stub.environments.set('env-own', {
      label: 'own',
      status: 'reachable',
      threads: Array.from({ length: 7 }, (_, index) => thread(`beh ${String(index)}`, 'running')),
    });
    const snapshot = await readSource(sourceWith());
    expect(snapshot.runs).toHaveLength(5);
    expect(snapshot.detail).toBe('Zoznam je skrátený.');
  });

  it('reads linked machines and names the ones that did not answer', async () => {
    stub.environments.set('env-mac', {
      label: 'Notebook',
      status: 'reachable',
      threads: [thread('na notebooku', 'running')],
    });
    stub.environments.set('env-off', { label: 'Vypnutý', status: 'unreachable', threads: [] });
    stub.environments.set('env-bad', {
      label: 'Pokazený',
      status: 'reachable',
      threads: [],
      failure: 'orchestration_error',
    });
    const snapshot = await readSource(sourceWith());
    expect(snapshot.status).toBe('ok');
    expect(snapshot.runs.find((run) => run.title === 'na notebooku')).toMatchObject({
      machine: 'Notebook',
      url: 'https://t3.example.test/threads/env-mac/mcp%3Alaunch%3Ana%20notebooku',
    });
    expect(snapshot.detail).toBe('Nedostupné stroje: Vypnutý, Pokazený.');
    expect(stub.calls.some((call) => call.input.environmentId === 'env-off')).toBe(false);
  });

  it('keeps the last known runs of a machine that went offline and marks them as old', async () => {
    let now = NOW;
    const source = sourceWith(credentials(), () => now);
    const link = (status: string, failure?: string) => {
      stub.environments.set('env-mac', {
        label: 'Notebook',
        status,
        threads: [
          thread('otázka', 'waiting', { waitingForInput: true }),
          thread('chyba', 'failed'),
          thread('hotovo', 'completed'),
        ],
        ...(failure === undefined ? {} : { failure }),
      });
    };
    const notebook = async () => {
      const { status, detail, runs } = await readSource(source);
      const known = runs.filter(({ machine }) => machine === 'Notebook');
      return {
        status,
        detail,
        states: statesByTitle(known),
        since: [...new Set(known.map(({ outdatedSince }) => outdatedSince))],
      };
    };
    const states = { otázka: 'needsMe', chyba: 'failed', hotovo: 'done' };

    link('reachable');
    expect(await notebook()).toEqual({ status: 'ok', detail: null, states, since: [undefined] });

    const old = {
      status: 'ok',
      detail: 'Nedostupné stroje: Notebook.',
      states,
      since: [NOW.toISOString()],
    };
    now = new Date('2026-01-02T10:00:00.000Z');
    link('unreachable');
    expect(await notebook()).toEqual(old);
    link('reachable', 'orchestration_error');
    expect(await notebook()).toEqual(old);

    now = new Date('2026-01-05T10:00:00.000Z');
    expect((await notebook()).states).toEqual({ otázka: 'needsMe', chyba: 'failed' });

    now = new Date('2026-01-16T10:00:00.000Z');
    expect((await notebook()).states).toEqual({ otázka: 'needsMe' });

    now = NOW;
    link('reachable');
    expect((await notebook()).since).toEqual([undefined]);

    stub.environments.delete('env-mac');
    expect((await notebook()).states).toEqual({});
    link('unreachable');
    expect((await notebook()).states).toEqual({});
  });

  it('reuses the MCP session and opens a new one after a server restart', async () => {
    const source = sourceWith();
    await readSource(source);
    await readSource(source);
    expect(stub.sessionsOpened).toBe(1);
    stub.forgetSession();
    expect((await readSource(source)).status).toBe('ok');
    expect(stub.sessionsOpened).toBe(2);
  });

  it.each([
    ['no sign-in is stored', () => new MemoryCredentials<T3Credentials>()],
    ['the token was revoked', () => credentials({ accessToken: 'revoked' })],
    ['the token expired', () => credentials({ expiresAt: '2026-01-01T00:00:00.000Z' })],
  ])('asks for a sign-in when %s', async (_case, store) => {
    const snapshot = await readSource(sourceWith(store()));
    expect(snapshot).toMatchObject({ status: 'signInRequired', runs: [] });
  });

  it('never sends a token to an address it was not issued for', async () => {
    const snapshot = await readSource(
      sourceWith(credentials({ mcpUrl: 'https://other.example.test/mcp' })),
    );
    expect(snapshot.status).toBe('signInRequired');
    expect(stub.origins).toHaveLength(0);
  });

  it('warns a few days before the sign-in expires', async () => {
    const snapshot = await readSource(
      sourceWith(credentials({ expiresAt: '2026-01-04T00:00:00.000Z' })),
    );
    expect(snapshot.detail).toContain('Prihlásenie do T3 Code vyprší');
  });

  it('is offline when the server does not answer', async () => {
    const source = sourceWith();
    await stub.stop();
    expect(await readSource(source)).toMatchObject({ status: 'offline', runs: [] });
  });
});
