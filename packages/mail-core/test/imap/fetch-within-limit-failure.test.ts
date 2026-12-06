import {
  fetchedUid,
  type LimitedFetch,
  type MailProvider,
  type SourceFetchLimit,
  UidValidityChangedError,
} from '@relay/engine';
import { afterEach, describe, expect, it } from 'vitest';
import { collect } from '../support/collect';
import {
  type OverReturningImapServer,
  type OverReturningOptions,
  startOverReturningImapServer,
} from '../support/over-returning-imap-server';
import { MOBILE_LIKE_LIMITS } from '../support/scripted-limits';
import { scriptedProvider } from '../support/scripted-provider';

const LIMIT: SourceFetchLimit = { maxSourceBytes: 1_000_000, maxBatchBytes: 1_000_000 };

const kinds = (items: readonly LimitedFetch[]) =>
  items.map((item) => [fetchedUid(item), item.kind]);

describe('ImapMailProvider.fetchWithinLimit against a misbehaving server', () => {
  let server: OverReturningImapServer | undefined;
  let provider: MailProvider | undefined;

  afterEach(async () => {
    await provider?.close();
    await server?.close();
  });

  const start = async (options: OverReturningOptions) => {
    server = await startOverReturningImapServer(options);
    provider = scriptedProvider(server.port, MOBILE_LIKE_LIMITS);
    return { server, provider };
  };

  it('falls back to summaries when a source batch exceeds its budget', async () => {
    const scripted = await start({
      messages: 3,
      literalBytes: 2_000_000,
      ignorePartial: false,
      sectionBytes: { '': 2_000_000, HEADER: 300 },
    });

    const items = await collect(
      scripted.provider.fetchWithinLimit(
        'INBOX',
        { kind: 'uids', uidValidity: 1, uids: [1, 2, 3] },
        LIMIT,
      ),
    );

    expect(kinds(items)).toEqual([
      [1, 'summary'],
      [2, 'summary'],
      [3, 'summary'],
    ]);
    const sourceFetches = scripted.server
      .commands()
      .filter((line) => line.includes('BODY.PEEK[]<'));
    expect(sourceFetches).toHaveLength(1);
    expect(scripted.server.connections()).toBe(2);
    expect(scripted.server.bytesSent()).toBeLessThan(4_000_000);
  });

  it('skips a message whose source and summary both fail and syncs the next', async () => {
    const scripted = await start({
      messages: 3,
      literalBytes: 200,
      ignorePartial: false,
      dropBodyFetchesOf: 2,
    });

    const items = await collect(
      scripted.provider.fetchWithinLimit(
        'INBOX',
        { kind: 'uids', uidValidity: 1, uids: [1, 2, 3] },
        LIMIT,
      ),
    );

    expect(kinds(items)).toEqual([
      [1, 'summary'],
      [2, 'failed'],
      [3, 'summary'],
    ]);
  });

  it('rejects a uids selection whose UIDVALIDITY changed before any fetch', async () => {
    const scripted = await start({
      messages: 3,
      literalBytes: 200,
      ignorePartial: false,
      uidValidity: 9,
    });

    const rejection = await collect(
      scripted.provider.fetchWithinLimit(
        'INBOX',
        { kind: 'uids', uidValidity: 1, uids: [1, 2] },
        LIMIT,
      ),
    ).then(
      () => null,
      (error: unknown) => error,
    );

    expect(rejection).toBeInstanceOf(UidValidityChangedError);
    expect(scripted.server.commands().some((line) => /FETCH/i.test(line))).toBe(false);
  });
});
