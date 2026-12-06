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
const SOURCE: OverReturningOptions = { messages: 3, literalBytes: 200, ignorePartial: false };

const kinds = (items: readonly LimitedFetch[]) =>
  items.map((item) => [fetchedUid(item), item.kind]);

describe('IMAP reads when a same-UID row carries only part of the requested data', () => {
  const cleanups: (() => Promise<void>)[] = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const startScripted = async (options: OverReturningOptions) => {
    const server = await startOverReturningImapServer(options);
    const provider = scriptedProvider(server.port, MOBILE_LIKE_LIMITS);
    cleanups.push(
      () => server.close(),
      () => provider.close(),
    );
    return provider;
  };

  const startParts = async (options: PartDownloadOptions) => {
    const server = await startPartDownloadImapServer(options);
    const provider = scriptedProvider(server.port, MOBILE_LIKE_LIMITS);
    cleanups.push(
      () => server.close(),
      () => provider.close(),
    );
    return provider;
  };

  it.each(SINGLE_READS)(
    'reads %s past a row that carries only RFC822.SIZE',
    async (_name, options, read, expected) => {
      const provider = await startScripted({ ...options, leadRow: 'size' });

      expect(await read(provider)).toEqual(expected);
    },
  );

  it.each(SINGLE_READS)(
    'reads %s past a row that carries another body section',
    async (_name, options, read, expected) => {
      const provider = await startScripted({ ...options, leadRow: 'wrongSection' });

      expect(await read(provider)).toEqual(expected);
    },
  );

  it('reads a bounded source past a row that carries only RFC822.SIZE', async () => {
    const provider = await startScripted({ ...SOURCE, messages: 1, leadRow: 'size' });

    const message = await provider.fetchMessage('INBOX', 1, { maxSourceBytes: 1_000_000 });

    expect(message?.source.byteLength).toBe(200);
  });

  it('reads sources of a batch whose rows each follow a size-only row', async () => {
    const provider = await startScripted({ ...SOURCE, leadRow: 'size' });

    const items = await collect(provider.fetchWithinLimit('INBOX', SELECTION, LIMIT));

    expect(kinds(items)).toEqual([
      [1, 'source'],
      [2, 'source'],
      [3, 'source'],
    ]);
  });

  it('does not publish a prefix when another section precedes later chunks and the end check', async () => {
    const provider = await startParts({
      sectionBytes: 2 * CHUNK + 4,
      wrongSectionFromOffset: CHUNK,
    });
    const sink = recordingSink();

    const result = await provider.readAttachmentPart('INBOX', 1, PART, sink.sink);

    expect(result).toEqual({ kind: 'read', bytes: 2 * DECODED_CHUNK + 3 });
    expect(sink.received()).toBe(2 * DECODED_CHUNK + 3);
  });
});
