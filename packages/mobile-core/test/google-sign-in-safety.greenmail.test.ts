import { createLocalMailClient } from '@relay/client/local';
import { describe, expect, it } from 'vitest';
import { signedIn, useGoogleSignInWorld } from './support/google-sign-in-world';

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
});
