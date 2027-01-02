import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { T3Credentials } from '../src';
import { MemoryCredentials } from './support/memory-credentials';
import { EXPIRED, OLD, readSource, RECENT, statesByTitle } from './support/reading';
import { credentialsFor, startT3Stub, t3SourceOf, thread } from './support/t3-source';
import type { T3Stub } from './support/t3-stub';

let stub: T3Stub;

const credentials = (patch: Partial<T3Credentials> = {}) => credentialsFor(stub, patch);

const sourceWith = (store = credentials()) => t3SourceOf(stub, store);

beforeEach(async () => {
  stub = await startT3Stub();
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
    expect(snapshot).toMatchObject({ limited: true, detail: null });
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

  it('names the hour when the sign-in expires today', async () => {
    const expiresAt = '2026-01-02T10:05:00.000Z';
    const { detail } = await readSource(sourceWith(credentials({ expiresAt })));
    const time = new Date(expiresAt).toLocaleTimeString('sk-SK', {
      hour: '2-digit',
      minute: '2-digit',
    });
    expect(detail).toBe(`Prihlásenie do T3 Code vyprší dnes o ${time}.`);
  });

  it('tells apart how the finished work ended', async () => {
    stub.environments.set('env-own', {
      label: 'own',
      status: 'reachable',
      threads: [
        thread('beží', 'running'),
        thread('čaká', 'waiting', { waitingForInput: true }),
        thread('hotové', 'completed'),
        thread('prerušené', 'interrupted'),
        thread('zrušené', 'cancelled'),
        thread('vrátené', 'rolled_back'),
        thread('spadlo', 'failed'),
      ],
    });
    const { runs, limited } = await readSource(sourceWith());
    expect(limited).toBe(false);
    expect(Object.fromEntries(runs.map(({ title, ending }) => [title, ending]))).toEqual({
      beží: null,
      čaká: null,
      hotové: 'finished',
      prerušené: 'interrupted',
      zrušené: 'cancelled',
      vrátené: 'cancelled',
      spadlo: null,
    });
    expect(runs.find(({ title }) => title === 'čaká')?.need).toEqual({
      kind: 'other',
      text: null,
      expiresAt: null,
    });
  });

  it('is offline when the server does not answer', async () => {
    const source = sourceWith();
    await stub.stop();
    expect(await readSource(source)).toMatchObject({ status: 'offline', runs: [] });
  });
});
