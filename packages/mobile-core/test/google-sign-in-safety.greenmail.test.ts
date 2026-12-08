import { createLocalMailClient } from '@relay/client/local';
import { describe, expect, it } from 'vitest';
import { signedIn, signIn, useGoogleSignInWorld } from './support/google-sign-in-world';
import { heldSockets } from './support/held-sockets';

const CANCELLED = 'Prihlásenie cez Google bolo zrušené';

describe('Google sign-in safety against GreenMail', () => {
  const world = useGoogleSignInWorld();

  it('keeps an echoed refresh token out of the logs and SQLite', async () => {
    const harness = world.start();
    const client = createLocalMailClient(harness.connection.bridge);
    const account = await signedIn(harness);
    world.stub.behavior.refresh = 'echo';

    await world.time.advance((3600 - 60) * 1000);
    await client.syncNow(account.id).catch(() => undefined);

    expect(world.stub.grants.slice(0, 2)).toEqual(['authorization_code', 'refresh_token']);
    const [failed] = await client.listAccounts();
    expect(failed).toMatchObject({ status: 'error' });
    expect(failed?.lastError).toContain('Google token request failed: HTTP 400');
    expect(await world.leakedSecrets(harness)).toEqual([]);
  });

  it('creates nothing when the sign-in is cancelled during verification', async () => {
    const sockets = heldSockets();
    const harness = world.start(undefined, sockets.factory);
    const { bridge } = harness.connection;

    const pending = signIn(harness);
    await sockets.requested;
    await bridge.invoke('oauth.google.cancel');
    sockets.release();

    expect(await pending).toEqual({
      ok: false,
      error: { code: 'provider_error', message: CANCELLED },
    });
    expect(world.stub.grants).toEqual(['authorization_code']);
    expect(await bridge.invoke('local.accounts.list')).toEqual({ ok: true, data: [] });
    expect(world.secrets.keys()).toEqual([]);
  });

  it('removes the account when the sign-in is cancelled while it is stored', async () => {
    const harness = world.start();
    const { bridge } = harness.connection;
    const write = world.secrets.holdNextWrite();

    const pending = signIn(harness);
    await write.requested;
    await bridge.invoke('oauth.google.cancel');
    write.release();

    expect(await pending).toEqual({
      ok: false,
      error: { code: 'provider_error', message: CANCELLED },
    });
    expect(await bridge.invoke('local.accounts.list')).toEqual({ ok: true, data: [] });
    expect(world.secrets.keys()).toEqual([]);
  });
});
