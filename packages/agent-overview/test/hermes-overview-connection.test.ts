import type { AgentRun } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type HermesCredentials, HermesSession } from '../src';
import type { HermesConversationStub } from './support/hermes-conversation-stub';
import { hermesCredentials, hermesSource } from './support/hermes-source';
import { HermesStub } from './support/hermes-stub';
import type { MemoryCredentials } from './support/memory-credentials';
import { readSource, statesByTitle } from './support/reading';

const { signal } = new AbortController();
const ANSWERED = [
  { role: 'user', text: 'Uprac' },
  { role: 'assistant', text: 'Hotovo.' },
];

let stub: HermesStub;
let live: HermesConversationStub;
let store: MemoryCredentials<HermesCredentials>;
let source: ReturnType<typeof hermesSource>;

const sourceWith = (timing: { readonly idleMs?: number; readonly maxAgeMs?: number } = {}) =>
  hermesSource({ baseUrl: stub.url, session: new HermesSession(store), ...timing });

const revoke = () => {
  stub.accessToken = 'renewed-elsewhere';
  stub.refreshToken = 'renewed-elsewhere';
};

beforeEach(async () => {
  stub = await new HermesStub().start();
  stub.profiles.set('work', { displayName: 'Práca' });
  stub.profiles.set('home', { displayName: 'Doma' });
  live = stub.gateway.add({
    id: 'live',
    profile: 'work',
    title: 'Živý',
    isLive: true,
    rows: ANSWERED,
  });
  stub.gateway.add({ id: 'old', profile: 'work', title: 'Uložený', rows: ANSWERED });
  store = hermesCredentials({ baseUrl: stub.url });
  source = sourceWith();
});

afterEach(async () => {
  source.release();
  await stub.stop();
});

const requests = () => stub.calls.length + stub.paths.length;

const requestsOf = async (work: () => Promise<unknown>): Promise<number> => {
  const before = requests();
  await work();
  return requests() - before;
};

const states = (runs: readonly AgentRun[]) => statesByTitle(runs);

describe('the kept connection of the Hermes overview', () => {
  it('serves every reading with one ticket', async () => {
    await readSource(source);
    await readSource(source);
    await source.readActive(signal);
    expect(stub.origins).toHaveLength(1);
    expect(stub.paths.filter((path) => path.startsWith('POST '))).toHaveLength(1);
  });

  it('ends with one connection after two first readings at once', async () => {
    const snapshots = await Promise.all([readSource(source), readSource(source)]);
    expect(snapshots.map(({ status }) => status)).toEqual(['ok', 'ok']);
    await expect.poll(() => stub.openSockets).toBe(1);
  });

  it('opens again after the server dropped it', async () => {
    await readSource(source);
    stub.drop();
    expect((await readSource(source)).status).toBe('ok');
    expect(stub.origins).toHaveLength(2);
  });

  it('closes on release and the next reading opens a new one', async () => {
    await readSource(source);
    expect(stub.openSockets).toBe(1);
    source.release();
    await expect.poll(() => stub.openSockets).toBe(0);
    expect((await readSource(source)).status).toBe('ok');
    expect(stub.openSockets).toBe(1);
  });

  it('closes by itself when nobody reads', async () => {
    const quiet = sourceWith({ idleMs: 30 });
    await readSource(quiet);
    await expect.poll(() => stub.openSockets).toBe(0);
  });

  it('notices a revoked sign-in at the next stored reading and closes', async () => {
    await readSource(source);
    revoke();
    live.add({ role: 'assistant', text: 'Ešte niečo.' });
    expect((await readSource(source)).status).toBe('signInRequired');
    await expect.poll(() => stub.openSockets).toBe(0);
  });

  it('notices a revoked sign-in once the connection is old, also without news', async () => {
    const aged = sourceWith({ maxAgeMs: 0 });
    await readSource(aged);
    revoke();
    expect((await readSource(aged)).status).toBe('signInRequired');
    await expect.poll(() => stub.openSockets).toBe(0);
  });

  it('closes after the sign-out', async () => {
    await readSource(source);
    store.current = null;
    expect((await readSource(source)).status).toBe('signInRequired');
    await expect.poll(() => stub.openSockets).toBe(0);
  });
});

describe('the light reading of Hermes', () => {
  it('reads everything when nothing is known yet', async () => {
    const { runs } = await source.readActive(signal);
    expect(states(runs)).toEqual({ Živý: 'done', Uložený: 'done' });
  });

  it('asks each profile once and keeps the stored conversations', async () => {
    await readSource(source);
    const before = stub.calls.length;
    const { runs } = await source.readActive(signal);
    expect(stub.calls.slice(before).map(({ method }) => method)).toEqual([
      'session.active_list',
      'session.active_list',
    ]);
    expect(states(runs)).toEqual({ Živý: 'done', Uložený: 'done' });
  });

  it('notices a question and a failure', async () => {
    await readSource(source);
    live.startTurn();
    expect(states((await source.readActive(signal)).runs)).toMatchObject({ Živý: 'working' });
    live.ask({ kind: 'clarify', prompt_id: 'q1', question: 'Ktorý deň?' });
    const asked = (await source.readActive(signal)).runs.find(({ title }) => title === 'Živý');
    expect(asked).toMatchObject({ state: 'needsMe', need: { kind: 'question' } });
    live.settle('q1');
    live.add({
      role: 'assistant',
      text: 'Skús to znova.',
      display_kind: 'failed_turn',
      display_metadata: { error: 'Model spadol' },
    });
    live.isRunning = false;
    expect(states((await source.readActive(signal)).runs)).toMatchObject({ Živý: 'failed' });
  });

  it('moves a just finished conversation to the time of its last activity', async () => {
    const old = { timestamp: Date.parse('2025-12-28T08:00:00.000Z') / 1000 };
    const quiet = stub.gateway.add({
      id: 'quiet',
      profile: 'work',
      title: 'Tichý',
      isLive: true,
      rows: ANSWERED.map((row) => ({ ...row, ...old })),
    });
    expect(states((await readSource(source)).runs)).not.toHaveProperty('Tichý');
    quiet.startTurn();
    expect(states((await source.readActive(signal)).runs)).toMatchObject({ Tichý: 'working' });
    quiet.finishTurn('Hotovo.');
    const { runs } = await source.readActive(signal);
    expect(runs.find(({ title }) => title === 'Tichý')).toMatchObject({
      state: 'done',
      ending: 'idle',
      updatedAt: expect.stringMatching(/^2026-01-02T07:/) as unknown,
    });
  });

  it('does not keep a conversation working after it left the active ones', async () => {
    live.startTurn();
    expect(states((await readSource(source)).runs)).toMatchObject({ Živý: 'working' });
    live.finishTurn('Hotovo.');
    live.isLive = false;
    expect(states((await source.readActive(signal)).runs)).toMatchObject({ Živý: 'done' });
  });

  it('lists again only the profile where work ended, and only once', async () => {
    live.startTurn();
    await readSource(source);
    live.finishTurn('Hotovo.');
    const methodsOf = async () => {
      const before = stub.calls.length;
      await source.readActive(signal);
      return stub.calls
        .slice(before)
        .map(({ method }) => method)
        .sort();
    };
    const actives = ['session.active_list', 'session.active_list'];
    expect(await methodsOf()).toEqual([...actives, 'session.list', 'session.list']);
    expect(await methodsOf()).toEqual(actives);
  });

  it('costs less than the reading over a new connection', async () => {
    await readSource(source);
    source.release();
    const opened = await requestsOf(() => readSource(source));
    const kept = await requestsOf(() => readSource(source));
    const light = await requestsOf(() => source.readActive(signal));
    expect({ opened, kept, light }).toEqual({ opened: 8, kept: 7, light: 2 });
  });
});

describe('a Hermes list cut by the server', () => {
  const stored = (count: number, startedAt: string) =>
    Array.from({ length: count }, (_, index) => ({
      id: `s${String(index)}`,
      title: `Rozhovor ${String(index)}`,
      message_count: 2,
      started_at: Date.parse(startedAt) / 1000 - index,
    }));

  it.each([
    ['says so when newer work is missing', 51, '2026-01-02T08:00:00.000Z', true],
    ['is complete with everything', 50, '2026-01-02T08:00:00.000Z', false],
    ['is complete when only old work is missing', 51, '2025-12-10T08:00:00.000Z', false],
    ['says so when older failures may be missing', 51, '2025-12-20T08:00:00.000Z', true],
  ])('%s', async (_what, count, at, limited) => {
    stub.profiles.set('home', { stored: stored(count, at) });
    expect((await readSource(source)).limited).toBe(limited);
    expect((await source.readActive(signal)).limited).toBe(limited);
  });
});
