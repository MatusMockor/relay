import { fetchedUid, type LimitedFetch, type SourceFetchLimit } from '@relay/engine';
import { afterEach, describe, expect, it } from 'vitest';
import { collect } from '../support/collect';
import {
  type OverReturningOptions,
  startOverReturningImapServer,
} from '../support/over-returning-imap-server';
import {
  type PartDownloadOptions,
  startPartDownloadImapServer,
} from '../support/part-download-imap-server';
import { recordingSink } from '../support/recording-sink';
import { MOBILE_LIKE_LIMITS } from '../support/scripted-limits';
import { scriptedProvider } from '../support/scripted-provider';
import { SINGLE_READS } from '../support/single-reads';

const CHUNK = 65_536;
const DECODED_CHUNK = (CHUNK / 4) * 3;
const PART = { uidValidity: 1, section: '2', maxBytes: 25_000_000 };
const LIMIT: SourceFetchLimit = { maxSourceBytes: 1_000_000, maxBatchBytes: 1_000_000 };
const SELECTION = { kind: 'uids', uidValidity: 1, uids: [1, 2, 3] } as const;

const kinds = (items: readonly LimitedFetch[]) =>
  items.map((item) => [fetchedUid(item), item.kind]);

describe('IMAP reads when a flag-only row for the requested UID precedes the answer', () => {
  const cleanups: (() => Promise<void>)[] = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const startParts = async (options: PartDownloadOptions) => {
    const server = await startPartDownloadImapServer(options);
    const provider = scriptedProvider(server.port, MOBILE_LIKE_LIMITS);
    cleanups.push(
      () => server.close(),
      () => provider.close(),
    );
    return provider;
  };

  const startScripted = async (options: OverReturningOptions) => {
    const server = await startOverReturningImapServer(options);
    const provider = scriptedProvider(server.port, MOBILE_LIKE_LIMITS);
    cleanups.push(
      () => server.close(),
      () => provider.close(),
    );
    return provider;
  };

  it('reads a whole attachment when every response starts with a flag update', async () => {
    const provider = await startParts({ sectionBytes: 2 * CHUNK + 4, flagRowFirst: true });
    const sink = recordingSink();

    const result = await provider.readAttachmentPart('INBOX', 1, PART, sink.sink);

    expect(result).toEqual({ kind: 'read', bytes: 2 * DECODED_CHUNK + 3 });
    expect(sink.received()).toBe(2 * DECODED_CHUNK + 3);
  });

  it('does not publish a prefix when later chunks and the end check start with a flag update', async () => {
    const provider = await startParts({ sectionBytes: 2 * CHUNK + 4, flagRowFromOffset: CHUNK });
    const sink = recordingSink();

    const result = await provider.readAttachmentPart('INBOX', 1, PART, sink.sink);

    expect(result).toEqual({ kind: 'read', bytes: 2 * DECODED_CHUNK + 3 });
    expect(sink.received()).toBe(2 * DECODED_CHUNK + 3);
  });

  it.each(SINGLE_READS)(
    'reads %s from the row that carries the requested data',
    async (_name, options, read, expected) => {
      const provider = await startScripted({ ...options, flagRowFirst: true });

      expect(await read(provider)).toEqual(expected);
    },
  );

  it('reads sources of a batch whose rows each follow a flag update', async () => {
    const provider = await startScripted({
      messages: 3,
      literalBytes: 200,
      ignorePartial: false,
      flagRowFirst: true,
    });

    const items = await collect(provider.fetchWithinLimit('INBOX', SELECTION, LIMIT));

    expect(kinds(items)).toEqual([
      [1, 'source'],
      [2, 'source'],
      [3, 'source'],
    ]);
  });

  it('reads summaries of a batch whose rows each follow a flag update', async () => {
    const provider = await startScripted({
      messages: 3,
      literalBytes: 200,
      ignorePartial: false,
      declaredSize: 2_000_000,
      flagRowFirst: true,
    });

    const items = await collect(provider.fetchWithinLimit('INBOX', SELECTION, LIMIT));

    expect(kinds(items)).toEqual([
      [1, 'summary'],
      [2, 'summary'],
      [3, 'summary'],
    ]);
    expect(items[0]).toMatchObject({ summary: { size: 2_000_000 } });
  });
});
