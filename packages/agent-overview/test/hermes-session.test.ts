import { setTimeout } from 'node:timers/promises';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AgentSourceCollector, type HermesCredentials, HermesSession } from '../src';
import { hermesCredentials, hermesSource } from './support/hermes-source';
import { HermesStub } from './support/hermes-stub';
import type { MemoryCredentials } from './support/memory-credentials';
import { readSource } from './support/reading';

const REFRESH = '/auth/native/refresh';
const ROTATED = { accessToken: 'access-2', refreshToken: 'refresh-2' };

let stub: HermesStub;
let store: MemoryCredentials<HermesCredentials>;
let session: HermesSession;

const source = (signInProvider = 'sample') =>
  hermesSource({ baseUrl: stub.url, session, signInProvider });

const refreshes = () => stub.paths.filter((path) => path === `POST ${REFRESH}`);

beforeEach(async () => {
  stub = await new HermesStub().start();
  stub.profiles.set('work', {});
  store = hermesCredentials({ baseUrl: stub.url, accessToken: 'expired' });
  session = new HermesSession(store);
});

afterEach(async () => {
  await stub.stop();
});

describe('HermesSession', () => {
  it('stores rotated tokens even when the read that asked for them was cancelled', async () => {
    const hold = stub.holds.hold(REFRESH);
    const reading = new AbortController();
    const snapshot = new AgentSourceCollector().collect(source(), reading.signal);
    await hold.reached;
    reading.abort();
    expect((await snapshot).status).toBe('offline');

    hold.release();
    await session.settled();
    expect(store.current).toMatchObject(ROTATED);
  });

  it('renews once for a source that was loaded again meanwhile', async () => {
    const hold = stub.holds.hold(REFRESH);
    const first = readSource(source());
    await hold.reached;
    const second = readSource(source());
    await expect
      .poll(() => stub.paths.filter((path) => path === 'POST /api/auth/ws-ticket'))
      .toHaveLength(2);
    hold.release();

    expect([(await first).status, (await second).status]).toEqual(['ok', 'ok']);
    expect(refreshes()).toHaveLength(1);
  });

  it('stops a renewal at once when the sign-in ends', async () => {
    const hold = stub.holds.hold(REFRESH);
    const snapshot = readSource(source());
    await hold.reached;
    session.abandon();
    await store.delete();

    const outcome = await Promise.race([
      session.settled().then(() => 'stopped'),
      setTimeout(2_000, 'still waiting for Hermes'),
    ]);
    expect(outcome).toBe('stopped');
    expect((await snapshot).status).not.toBe('ok');
    expect(store.current).toBeNull();
  });

  it('keeps the provider the tokens were issued by', async () => {
    expect((await readSource(source('other'))).status).toBe('ok');
    expect(store.current).toMatchObject({ ...ROTATED, provider: 'sample' });
  });

  it('remembers a refused token for a source that was loaded again', async () => {
    stub.refreshToken = 'another';
    expect((await readSource(source())).status).toBe('signInRequired');
    expect((await readSource(source())).status).toBe('signInRequired');
    expect(refreshes()).toHaveLength(1);
  });
});
