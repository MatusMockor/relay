import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NodeHttpTransport, T3SignIn } from '../src';
import { NOW } from './support/reading';
import { T3Stub } from './support/t3-stub';

let stub: T3Stub;

const signIn = (pairingCode: string) =>
  new T3SignIn(new NodeHttpTransport(), () => NOW).signIn({
    mcpUrl: stub.mcpUrl,
    pairingCode,
    signal: new AbortController().signal,
  });

beforeEach(async () => {
  stub = await new T3Stub().start();
});

afterEach(async () => {
  await stub.stop();
});

describe('T3SignIn', () => {
  it('exchanges a pairing code for a read-only token', async () => {
    await expect(signIn('READ-ABC')).resolves.toEqual({
      mcpUrl: stub.mcpUrl,
      accessToken: 't3-token',
      expiresAt: '2026-01-02T10:00:00.000Z',
    });
    expect(stub.decision).toEqual({ _tag: 'pairing-code', access: 'read-only', code: 'READ-ABC' });
    expect(stub.oauthCalls).toEqual(['register', 'decision', 'token']);
  });

  it('refuses an unknown code', async () => {
    await expect(signIn('wrong')).rejects.toMatchObject({
      status: 'signInRequired',
      message: 'Párovací kód neplatí alebo už bol použitý.',
    });
  });

  it('ends the session on the server when signing out', async () => {
    const client = new T3SignIn(new NodeHttpTransport());
    await client.signOut({
      mcpUrl: stub.mcpUrl,
      accessToken: 't3-token',
      expiresAt: '2026-01-30T00:00:00.000Z',
    });
    expect(stub.oauthCalls).toEqual(['revoke']);
    await stub.stop();
    await expect(
      client.signOut({ mcpUrl: stub.mcpUrl, accessToken: 'gone', expiresAt: '' }),
    ).resolves.toBeUndefined();
  });

  it('gives back a token that could also write', async () => {
    stub.grantedScope = 'orchestration:read orchestration:operate';
    await expect(signIn('READ-ABC')).rejects.toMatchObject({ status: 'signInRequired' });
    expect(stub.oauthCalls).toEqual(['register', 'decision', 'token', 'revoke']);
  });
});
