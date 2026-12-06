import { MessageSourceTooLargeError } from '@relay/engine';
import { afterEach, describe, expect, it } from 'vitest';
import { ProtocolBudgetExceededError } from '../../src';
import {
  type OverReturningImapServer,
  type OverReturningOptions,
  startOverReturningImapServer,
} from '../support/over-returning-imap-server';
import { rejectionOf } from '../support/rejection';
import { MOBILE_LIKE_LIMITS } from '../support/scripted-limits';
import { scriptedProvider } from '../support/scripted-provider';

const MAX_SOURCE_BYTES = 1_000_000;
const BOUNDED = { maxSourceBytes: MAX_SOURCE_BYTES };

describe('ImapMailProvider.fetchMessage with a source limit under a receive cap', () => {
  const cleanups: (() => Promise<void>)[] = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const start = async (options: OverReturningOptions) => {
    const server = await startOverReturningImapServer(options);
    const provider = scriptedProvider(server.port, MOBILE_LIKE_LIMITS);
    cleanups.push(
      () => server.close(),
      () => provider.close(),
    );
    return { server, provider };
  };

  const expectRefused = async (rejection: unknown, server: OverReturningImapServer) => {
    expect(rejection).toBeInstanceOf(MessageSourceTooLargeError);
    expect(rejection).toMatchObject({ maxSourceBytes: MAX_SOURCE_BYTES });
    await server.disconnected();
    expect(server.connections()).toBe(1);
  };

  it('refuses a source whose server ignores the partial length before buffering it', async () => {
    const { server, provider } = await start({
      messages: 1,
      literalBytes: 20_000_000,
      ignorePartial: true,
    });

    const rejection = await rejectionOf(provider.fetchMessage('INBOX', 1, BOUNDED));

    await expectRefused(rejection, server);
    expect(server.bytesSent()).toBeLessThan(4_000_000);
  });

  it('fails a source read flooded with repeated rows without calling it too large', async () => {
    const { server, provider } = await start({
      messages: 1,
      literalBytes: 200,
      ignorePartial: false,
      repeatRows: 40,
    });

    const rejection = await rejectionOf(provider.fetchMessage('INBOX', 1, BOUNDED));

    expect(rejection).toBeInstanceOf(ProtocolBudgetExceededError);
    expect(rejection).not.toBeInstanceOf(MessageSourceTooLargeError);
    await server.disconnected();
    expect(server.connections()).toBe(1);
  });

  it('returns the source cut one byte past the limit from a server that honours it', async () => {
    const { provider } = await start({
      messages: 1,
      literalBytes: 3_000_000,
      ignorePartial: false,
      declaredSize: 3_000_000,
    });

    const message = await provider.fetchMessage('INBOX', 1, BOUNDED);

    expect(message?.source.byteLength).toBe(MAX_SOURCE_BYTES + 1);
    expect(message?.size).toBe(3_000_000);
  });

  it('returns a source within the limit', async () => {
    const { provider } = await start({ messages: 1, literalBytes: 500, ignorePartial: false });

    const message = await provider.fetchMessage('INBOX', 1, BOUNDED);

    expect(message?.source.byteLength).toBe(500);
  });
});
