import {
  fetchedUid,
  type LimitedFetch,
  type MailProvider,
  ProviderError,
  type SourceFetchLimit,
} from '@relay/engine';
import { afterEach, describe, expect, it } from 'vitest';
import { collect } from '../support/collect';
import {
  type OverReturningImapServer,
  type OverReturningOptions,
  startOverReturningImapServer,
} from '../support/over-returning-imap-server';
import { rejectionOf } from '../support/rejection';
import { MOBILE_LIKE_LIMITS } from '../support/scripted-limits';
import { scriptedProvider } from '../support/scripted-provider';

const LIMIT: SourceFetchLimit = { maxSourceBytes: 1_000_000, maxBatchBytes: 1_000_000 };
const LARGE = 2_000_000;

const kinds = (items: readonly LimitedFetch[]) =>
  items.map((item) => [fetchedUid(item), item.kind]);

describe('ImapMailProvider.fetchWithinLimit reconciles every UID its probe confirmed', () => {
  let server: OverReturningImapServer | undefined;
  let provider: MailProvider | undefined;

  afterEach(async () => {
    await provider?.close();
    await server?.close();
  });

  const read = async (options: OverReturningOptions, uids: readonly number[] = [1, 2, 3]) => {
    server = await startOverReturningImapServer(options);
    provider = scriptedProvider(server.port, MOBILE_LIKE_LIMITS);
    const selection = { kind: 'uids', uidValidity: 1, uids } as const;
    return collect(provider.fetchWithinLimit('INBOX', selection, LIMIT));
  };

  it('falls back to the summary of a UID the source fetch left out', async () => {
    const items = await read({
      messages: 3,
      literalBytes: 200,
      ignorePartial: false,
      omitRows: { source: [2] },
    });

    expect(kinds(items)).toEqual([
      [1, 'source'],
      [2, 'summary'],
      [3, 'source'],
    ]);
  });

  it('fails a UID the summary fetch left out instead of skipping it', async () => {
    const items = await read({
      messages: 3,
      literalBytes: 200,
      ignorePartial: false,
      declaredSize: LARGE,
      omitRows: { summary: [2] },
    });

    expect(kinds(items)).toEqual([
      [1, 'summary'],
      [2, 'failed'],
      [3, 'summary'],
    ]);
    expect(items[1]).toMatchObject({ scope: 'message' });
  });

  it('fails a UID the source fetch left out when its summary is also missing', async () => {
    const items = await read({
      messages: 3,
      literalBytes: 200,
      ignorePartial: false,
      omitRows: { source: [2], summary: [2] },
    });

    expect(kinds(items)).toEqual([
      [1, 'source'],
      [2, 'failed'],
      [3, 'source'],
    ]);
  });

  it('fails a UID whose summary comes back without its header', async () => {
    const items = await read(
      {
        messages: 1,
        literalBytes: 200,
        ignorePartial: false,
        declaredSize: LARGE,
        sectionBytes: { HEADER: 0 },
      },
      [1],
    );

    expect(kinds(items)).toEqual([[1, 'failed']]);
  });

  it('fails a UID whose summary comes back without its BODYSTRUCTURE', async () => {
    const items = await read({
      messages: 3,
      literalBytes: 200,
      ignorePartial: false,
      declaredSize: LARGE,
      omitBodyStructure: true,
    });

    expect(kinds(items)).toEqual([
      [1, 'failed'],
      [2, 'failed'],
      [3, 'failed'],
    ]);
    expect(items[1]).toMatchObject({ scope: 'message' });
  });

  it('yields summaries in UID order when the server returns them out of order', async () => {
    const items = await read({
      messages: 3,
      literalBytes: 200,
      ignorePartial: false,
      declaredSizes: { 1: LARGE, 3: LARGE },
      reverseRows: true,
    });

    expect(kinds(items)).toEqual([
      [1, 'summary'],
      [2, 'source'],
      [3, 'summary'],
    ]);
  });

  it('fails the whole read when authentication fails after the UIDs were selected', async () => {
    const rejection = await rejectionOf(
      read({
        messages: 3,
        literalBytes: 200,
        ignorePartial: false,
        dropBodyFetchesOf: 2,
        rejectLoginsAfter: 1,
      }),
    );

    expect(rejection).toBeInstanceOf(ProviderError);
    expect(rejection instanceof Error ? rejection.message : '').toBe('IMAP authentication failed');
  });

  it('fails a summary whose rows carry more structure than its budget', async () => {
    const items = await read(
      {
        messages: 1,
        literalBytes: 200,
        ignorePartial: false,
        declaredSize: LARGE,
        structurePadding: 50_000,
        repeatRows: 8,
      },
      [1],
    );

    expect(kinds(items)).toEqual([[1, 'failed']]);
  });

  it('fails a probe flooded with duplicate rows', async () => {
    const items = await read(
      { messages: 1, literalBytes: 200, ignorePartial: false, repeatRows: 400 },
      [1],
    );

    expect(kinds(items)).toEqual([[1, 'failed']]);
    expect(items[0]).toMatchObject({ scope: 'batch' });
  });
});
