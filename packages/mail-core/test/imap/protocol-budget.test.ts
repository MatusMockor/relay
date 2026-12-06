import { type MailProvider, ProviderReadInterruptedError } from '@relay/engine';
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

const READ = { uidValidity: 1, maxBytes: 1_000_000 };
const FLOOD_ROWS = 1_001;
const LARGE_REPORT: OverReturningOptions = {
  messages: 1,
  literalBytes: 100,
  ignorePartial: false,
  declaredSize: 2_000_000,
  structure: 'report',
};

describe('ImapMailProvider.fetchBodyText when unrelated rows exceed the stray allowance', () => {
  let server: OverReturningImapServer | undefined;
  let provider: MailProvider | undefined;

  afterEach(async () => {
    await provider?.close();
    await server?.close();
  });

  const read = async (options: OverReturningOptions) => {
    server = await startOverReturningImapServer(options);
    provider = scriptedProvider(server.port, MOBILE_LIKE_LIMITS);
    return rejectionOf(provider.fetchBodyText('INBOX', 1, READ));
  };

  it('fails a whole-source read instead of reporting the message as too large', async () => {
    const rejection = await read({
      messages: 1,
      literalBytes: 200,
      ignorePartial: false,
      strayFlood: { rows: FLOOD_ROWS, when: /BODY\.PEEK\[\]/i },
    });

    expect(rejection).toBeInstanceOf(ProtocolBudgetExceededError);
    expect(rejection).toBeInstanceOf(ProviderReadInterruptedError);
    await server?.disconnected();
    expect(server?.connections()).toBe(1);
  });

  it('fails a display read whose required sections are flooded', async () => {
    const rejection = await read({
      ...LARGE_REPORT,
      strayFlood: { rows: FLOOD_ROWS, when: /BODY\.PEEK\[1\]/i },
    });

    expect(rejection).toBeInstanceOf(ProtocolBudgetExceededError);
  });

  it('fails a display read whose optional group is flooded', async () => {
    const rejection = await read({
      ...LARGE_REPORT,
      strayFlood: { rows: FLOOD_ROWS, when: /BODY\.PEEK\[2\]/i },
    });

    expect(rejection).toBeInstanceOf(ProtocolBudgetExceededError);
  });
});
