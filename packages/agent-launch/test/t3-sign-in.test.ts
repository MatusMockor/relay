import { once } from 'node:events';
import { mkdtemp, rmdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { T3Session } from '../src';
import { T3SessionService, T3SignIn } from '../src/auth';
import { T3McpClient } from '../src/t3/t3-mcp-client';
import { FakeT3Server, FixedClock, MemoryT3SessionStore } from './support';

const DAY_MS = 24 * 60 * 60 * 1000;

let t3: FakeT3Server;
let store: MemoryT3SessionStore;
let clock: FixedClock;

const signIn = (pairingCode: string) =>
  new T3SignIn({ mcpUrl: t3.mcpUrl, store, clock }).signIn({
    pairingCode,
    access: 'auto-accept-edits',
    clientName: 'relay-test',
  });

const sessionsAt = (mcpUrl: string) => new T3SessionService({ mcpUrl, store, clock });

beforeEach(async () => {
  t3 = await FakeT3Server.start({ environmentId: 'env-server' });
  store = new MemoryT3SessionStore();
  clock = new FixedClock('2026-12-29T10:00:00.000Z');
});

afterEach(async () => {
  await t3.stop();
});

describe('T3SignIn', () => {
  it('trades a pairing code for a stored session that works', async () => {
    t3.addPairingCode('PAIR-1');
    const session = await signIn(' PAIR-1\n');

    expect(session).toMatchObject({
      environmentId: 'env-server',
      resource: t3.mcpUrl,
      grantedMode: 'auto-accept-edits',
      expiresAt: '2027-01-28T10:00:00.000Z',
    });
    expect(await store.load()).toEqual(session);
    const client = new T3McpClient({
      mcpUrl: t3.mcpUrl,
      tokens: sessionsAt(t3.mcpUrl),
    });
    expect((await client.projects({})).projects).toHaveLength(1);
  });

  it('reports a wrong code without repeating it and keeps the old session', async () => {
    t3.addPairingCode('PAIR-1');
    const old = await signIn('PAIR-1');

    const error: unknown = await signIn('SECRET-CODE').catch((reason: unknown) => reason);

    expect(error).toMatchObject({ failure: 'pairing-rejected' });
    expect(String(error)).not.toContain('SECRET-CODE');
    expect(await store.load()).toEqual(old);
  });

  it('revokes the new token when the machine cannot be identified', async () => {
    t3.addPairingCode('PAIR-1');
    t3.failNext('t3_environment_links', { type: 'http-status', status: 502, run: false });

    await expect(signIn('PAIR-1')).rejects.toMatchObject({ failure: 'protocol' });
    expect(t3.state.sessions.size).toBe(0);
    expect(await store.load()).toBeNull();
  });

  it('revokes the new token when the session cannot be stored', async () => {
    t3.addPairingCode('PAIR-1');
    const directory = await mkdtemp(join(tmpdir(), 'sign-in-'));
    const save = (session: T3Session) => writeFile(directory, JSON.stringify(session));
    const fileStore = { load: () => store.load(), clear: () => store.clear(), save };
    const input = { pairingCode: 'PAIR-1', access: 'auto', clientName: 'relay-test' } as const;

    const signingIn = new T3SignIn({ mcpUrl: t3.mcpUrl, store: fileStore, clock }).signIn(input);

    await expect(signingIn).rejects.toMatchObject({ code: 'EISDIR' });
    expect(t3.state.sessions.size).toBe(0);
    await rmdir(directory);
  });

  it('says when T3 Code is not running', async () => {
    await t3.stop();
    await expect(signIn('PAIR-1')).rejects.toMatchObject({ failure: 'unreachable' });
  });
});

describe('T3SessionService', () => {
  it('never sends the token to an address it was not issued for', async () => {
    t3.addPairingCode('PAIR-1');
    await signIn('PAIR-1');
    let requests = 0;
    const other = createServer((_request, response) => {
      requests += 1;
      response.writeHead(401).end();
    });
    other.listen(0, '127.0.0.1');
    await once(other, 'listening');
    const mcpUrl = `http://127.0.0.1:${(other.address() as AddressInfo).port}/mcp`;
    const sessions = sessionsAt(mcpUrl);

    expect(await sessions.status()).toEqual({ state: 'address-changed' });
    await expect(new T3McpClient({ mcpUrl, tokens: sessions }).projects({})).rejects.toMatchObject({
      failure: { kind: 'sign-in-required' },
    });
    other.close();
    await once(other, 'close');
    expect(requests).toBe(0);
  });

  it('asks for a sign-in when an older session does not say its address', async () => {
    t3.addPairingCode('PAIR-1');
    const session = await signIn('PAIR-1');
    const { resource: _resource, ...older } = session;
    await store.save(older as T3Session);

    expect(await sessionsAt(t3.mcpUrl).status()).toEqual({ state: 'address-changed' });
    await expect(sessionsAt(t3.mcpUrl).current()).rejects.toMatchObject({
      failure: { kind: 'sign-in-required' },
    });
  });

  it('accepts another spelling of the same address', async () => {
    t3.addPairingCode('PAIR-1');
    await signIn('PAIR-1');
    const spelled = `${t3.mcpUrl.replace('http:', 'HTTP:')}#agents`;

    expect(await sessionsAt(spelled).status()).toMatchObject({ state: 'active' });
  });

  it('warns five days ahead, then asks for a new sign-in', async () => {
    const service = sessionsAt(t3.mcpUrl);
    expect(await service.status()).toEqual({ state: 'missing' });

    t3.addPairingCode('PAIR-1');
    const { expiresAt } = await signIn('PAIR-1');
    expect(await service.status()).toEqual({ state: 'active', expiresAt, daysLeft: 30 });

    clock.advance(25 * DAY_MS);
    expect(await service.status()).toEqual({ state: 'expiring', expiresAt, daysLeft: 5 });

    clock.advance(5 * DAY_MS);
    expect(await service.status()).toEqual({ state: 'expired', expiresAt });
    await expect(service.accessToken()).rejects.toMatchObject({
      failure: { kind: 'sign-in-required' },
    });
  });
});
