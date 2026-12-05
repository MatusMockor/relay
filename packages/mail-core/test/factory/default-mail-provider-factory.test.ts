import type { GreenMailUser } from '@relay/config/test-infra';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DefaultMailProviderFactory,
  GoogleOAuthTokenRefresher,
  RefreshingOAuthTokenProvider,
} from '../../src';
import { buildAccount } from '../support/accounts';
import { createGreenMailUser, deleteGreenMailUser } from '../support/greenmail';
import { startGoogleTokenStub, type GoogleTokenStub } from '../support/google-token-stub';
import { FixedClock, InMemoryCredentialVault } from '../support/infrastructure';

const NOW = new Date('2026-11-15T10:00:00.000Z');
const FRESH_TOKEN = 'fresh-token';

describe('DefaultMailProviderFactory with XOAUTH2', () => {
  let user: GreenMailUser;
  let stub: GoogleTokenStub;

  beforeEach(async () => {
    user = await createGreenMailUser(FRESH_TOKEN);
    stub = await startGoogleTokenStub();
  });

  afterEach(async () => {
    await stub.close();
    await deleteGreenMailUser(user);
  });

  it('refreshes an expired Gmail token and connects over XOAUTH2', async () => {
    stub.respondWith({
      status: 200,
      body: { access_token: FRESH_TOKEN, expires_in: 3600, token_type: 'Bearer' },
    });
    const vault = new InMemoryCredentialVault();
    const clock = new FixedClock(NOW);
    const factory = new DefaultMailProviderFactory({
      allowPlaintext: true,
      tokens: new RefreshingOAuthTokenProvider({
        refreshers: {
          gmail: new GoogleOAuthTokenRefresher(
            { clientId: 'id', clientSecret: null, tokenEndpoint: stub.url },
            clock,
          ),
        },
        vault,
        clock,
      }),
    });
    const account = buildAccount(user, { provider: 'gmail' });

    const expired = {
      kind: 'oauth',
      provider: 'gmail',
      accessToken: 'expired-token',
      refreshToken: 'refresh-token',
      expiresAt: '2026-11-15T09:00:00.000Z',
      scope: 'https://mail.google.com/',
    } as const;
    vault.entries.set(account.id, expired);

    const provider = factory.create(account, expired);
    await provider.connect();
    const mailboxes = await provider.listMailboxes();
    await provider.close();

    expect(mailboxes.map((mailbox) => mailbox.role)).toEqual(['inbox']);
    expect(stub.requests.map((request) => request.get('refresh_token'))).toEqual(['refresh-token']);
    expect(vault.entries.get(account.id)).toMatchObject({ accessToken: FRESH_TOKEN });
  });
});
