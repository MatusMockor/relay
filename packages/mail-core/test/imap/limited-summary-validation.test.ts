import {
  fetchedUid,
  type LimitedFetch,
  type MailProvider,
  type SourceFetchLimit,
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
const SELECTION = { kind: 'uids', uidValidity: 1, uids: [1, 2] } as const;
const LARGE: OverReturningOptions = {
  messages: 2,
  literalBytes: 200,
  ignorePartial: false,
  declaredSize: 2_000_000,
};

const kinds = (items: readonly LimitedFetch[]) =>
  items.map((item) => [fetchedUid(item), item.kind]);

describe('ImapMailProvider.fetchWithinLimit validates limited summaries', () => {
  let server: OverReturningImapServer | undefined;
  let provider: MailProvider | undefined;

  afterEach(async () => {
    await provider?.close();
    await server?.close();
  });

  const read = async (options: OverReturningOptions) => {
    server = await startOverReturningImapServer(options);
    provider = scriptedProvider(server.port, MOBILE_LIKE_LIMITS);
    return collect(provider.fetchWithinLimit('INBOX', SELECTION, LIMIT));
  };

  const expectMessageFailures = (items: readonly LimitedFetch[]) => {
    expect(kinds(items)).toEqual([
      [1, 'failed'],
      [2, 'failed'],
    ]);
    items.forEach((item) => {
      expect(item).toMatchObject({ scope: 'message' });
    });
  };

  it('fails each message whose multipart BODYSTRUCTURE has no subtype', async () => {
    expectMessageFailures(await read({ ...LARGE, structure: 'subtypeless' }));
  });

  it('fails each message whose INTERNALDATE cannot be parsed', async () => {
    expectMessageFailures(await read({ ...LARGE, internalDate: 'not a date' }));
  });

  it('keeps the valid summary that follows a malformed row for the same UID', async () => {
    const items = await read({ ...LARGE, leadRow: 'badDate' });

    expect(kinds(items)).toEqual([
      [1, 'summary'],
      [2, 'summary'],
    ]);
    expect(items[0]).toMatchObject({ summary: { internalDate: '2026-01-01T00:00:00.000Z' } });
  });

  it('reads summaries of well-formed messages', async () => {
    const items = await read(LARGE);

    expect(kinds(items)).toEqual([
      [1, 'summary'],
      [2, 'summary'],
    ]);
  });
});
