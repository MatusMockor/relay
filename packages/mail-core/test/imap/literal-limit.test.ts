import { type MailProvider, ProviderError } from '@relay/engine';
import { afterEach, describe, expect, it } from 'vitest';
import type { ImapResponseLimits } from '../../src';
import {
  type OverReturningImapServer,
  type OverReturningOptions,
  startOverReturningImapServer,
} from '../support/over-returning-imap-server';
import { rejectionOf } from '../support/rejection';
import { scriptedProvider } from '../support/scripted-provider';

const SMALL_LIMITS: ImapResponseLimits = {
  maxLiteralBytes: 1_000_000,
  maxResponseBytes: 2_048_576,
};

describe('ImapMailProvider connection literal cap', () => {
  let server: OverReturningImapServer | undefined;
  let provider: MailProvider | undefined;

  afterEach(async () => {
    await provider?.close();
    await server?.close();
  });

  const start = async (options: OverReturningOptions, limits?: ImapResponseLimits) => {
    const started = await startOverReturningImapServer(options);
    const created = scriptedProvider(started.port, limits);
    server = started;
    provider = created;
    return { server: started, provider: created };
  };

  it('fails a fetch whose literal exceeds the connection cap without buffering it', async () => {
    const scripted = await start(
      { messages: 1, literalBytes: 20_000_000, ignorePartial: true },
      SMALL_LIMITS,
    );

    const failure = await rejectionOf(
      scripted.provider.fetchMessage('INBOX', 1, { maxSourceBytes: 1000 }),
    );

    expect(failure).toBeInstanceOf(ProviderError);
    expect(failure).toMatchObject({
      message: 'IMAP fetch message failed: Connection not available',
      cause: { code: 'NoConnection' },
    });

    await scripted.server.disconnected();
    expect(scripted.server.bytesSent()).toBeLessThan(4_000_000);
    expect(scripted.server.connections()).toBe(2);
  });

  it('keeps the default cap without limits', async () => {
    const scripted = await start({ messages: 1, literalBytes: 3_000_000, ignorePartial: true });

    const message = await scripted.provider.fetchMessage('INBOX', 1);

    expect(message?.source.byteLength).toBe(3_000_000);
  });
});
