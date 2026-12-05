import type { MailProvider } from '@relay/engine';
import { afterEach, describe, expect, it } from 'vitest';
import type { ImapResponseLimits } from '../../src';
import {
  type OverReturningImapServer,
  type OverReturningOptions,
  startOverReturningImapServer,
} from '../support/over-returning-imap-server';
import { MOBILE_LIKE_LIMITS } from '../support/scripted-limits';
import { scriptedProvider } from '../support/scripted-provider';

const READ = { uidValidity: 1, maxBytes: 1_000_000 };

describe('ImapMailProvider.fetchBodyText under a receive cap', () => {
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

  it('fails an oversized body-text literal as too_large without buffering it', async () => {
    const scripted = await start(
      { messages: 1, literalBytes: 20_000_000, ignorePartial: true, declaredSize: 10 },
      MOBILE_LIKE_LIMITS,
    );

    const body = await scripted.provider.fetchBodyText('INBOX', 1, READ);

    expect(body).toEqual({
      kind: 'too_large',
      messageIdHeader: '<scripted@relay.test>',
      bytes: 0,
    });
    await scripted.server.disconnected();
    expect(scripted.server.bytesSent()).toBeLessThan(4_000_000);
    expect(scripted.server.connections()).toBe(1);
  });

  it('fails an over-returned partial display read as too_large without buffering it', async () => {
    const scripted = await start(
      {
        messages: 1,
        literalBytes: 20_000_000,
        ignorePartial: true,
        declaredSize: 2_000_000,
        displaySize: 100,
      },
      MOBILE_LIKE_LIMITS,
    );

    const body = await scripted.provider.fetchBodyText('INBOX', 1, READ);

    expect(body).toEqual({
      kind: 'too_large',
      messageIdHeader: '<scripted@relay.test>',
      bytes: 0,
    });
    await scripted.server.disconnected();
    expect(scripted.server.bytesSent()).toBeLessThan(4_000_000);
    expect(scripted.server.connections()).toBe(1);
  });

  it('reads a body within the cap', async () => {
    const scripted = await start(
      { messages: 1, literalBytes: 500_000, ignorePartial: false },
      MOBILE_LIKE_LIMITS,
    );

    const body = await scripted.provider.fetchBodyText('INBOX', 1, READ);

    expect(body).toMatchObject({ kind: 'source', bytes: 500_000 });
  });

  it('keeps desktop body reads uncapped', async () => {
    const scripted = await start({ messages: 1, literalBytes: 3_000_000, ignorePartial: true });

    const body = await scripted.provider.fetchBodyText('INBOX', 1, READ);

    expect(body).toMatchObject({ kind: 'too_large', bytes: 3_000_000 });
  });
});
