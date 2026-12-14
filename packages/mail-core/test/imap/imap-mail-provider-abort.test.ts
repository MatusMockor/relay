import type { GreenMailUser } from '@relay/config/test-infra';
import { ProviderError } from '@relay/engine';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CredentialsMailAuthResolver, ImapClientFactory, ImapMailProvider } from '../../src';
import { buildAccount, passwordCredentials } from '../support/accounts';
import { type FreezingProxy, startFreezingProxy } from '../support/freezing-proxy';
import { createGreenMailUser, deleteGreenMailUser, greenmailImap } from '../support/greenmail';
import { createTokenProvider } from '../support/provider-harness';

const QUICK_MS = 2_000;

const connectedTo = async (proxy: FreezingProxy, count: number): Promise<void> => {
  await vi.waitFor(() => {
    expect(proxy.connections()).toBe(count);
  });
};

describe('ImapMailProvider abort', () => {
  let user: GreenMailUser;
  let proxy: FreezingProxy;
  let provider: ImapMailProvider;

  const providerThroughProxy = (secure: boolean): ImapMailProvider =>
    new ImapMailProvider(
      new ImapClientFactory({
        endpoint: { host: proxy.host, port: proxy.port, secure },
        allowPlaintext: true,
        auth: new CredentialsMailAuthResolver(
          buildAccount(user),
          passwordCredentials(user),
          createTokenProvider(),
        ),
      }),
    );

  beforeEach(async () => {
    user = await createGreenMailUser();
    proxy = await startFreezingProxy(greenmailImap.host, greenmailImap.port);
    provider = providerThroughProxy(false);
  });

  afterEach(async () => {
    await provider.close();
    await proxy.close();
    await deleteGreenMailUser(user);
  });

  it(
    'fails a command stuck on a dead connection at once and never reconnects',
    async () => {
      await provider.connect();
      proxy.freeze();
      const status = provider.status('INBOX');

      provider.abort();

      await expect(status).rejects.toBeInstanceOf(ProviderError);
      await expect(provider.listMailboxes()).rejects.toThrow('Connection was interrupted');
      expect(proxy.connections()).toBe(1);
    },
    QUICK_MS,
  );

  it(
    'fails a login stuck on a dead connection at once',
    async () => {
      proxy.freeze();
      const connecting = provider.connect();
      await connectedTo(proxy, 1);

      provider.abort();

      await expect(connecting).rejects.toThrow();
    },
    QUICK_MS,
  );

  it(
    'fails an IDLE watcher stuck logging in on a dead connection at once',
    async () => {
      proxy.freeze();
      const watching = provider.idle('INBOX', () => undefined);
      await connectedTo(proxy, 1);

      provider.abort();

      await expect(watching).rejects.toThrow();
      await expect(provider.idle('INBOX', () => undefined)).rejects.toThrow();
      expect(proxy.connections()).toBe(1);
    },
    QUICK_MS,
  );

  it(
    'finishes a logout stuck on a dead connection at once',
    async () => {
      await provider.connect();
      proxy.freeze();
      const closing = provider.close();

      provider.abort();

      await expect(closing).resolves.toBeUndefined();
    },
    QUICK_MS,
  );

  it(
    'fails an IDLE watcher stuck in the TLS handshake on a dead connection at once',
    async () => {
      const secure = providerThroughProxy(true);
      proxy.freeze();
      const watching = secure.idle('INBOX', () => undefined);
      await connectedTo(proxy, 1);

      secure.abort();

      await expect(watching).rejects.toThrow();
      await secure.close();
    },
    QUICK_MS,
  );
});
